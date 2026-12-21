/**
 * Offline entries: an IndexedDB queue of milestones and reports made without
 * a connection, synced in order when the device is back online. The server
 * judges each one by when it was captured.
 */
import { useSyncExternalStore } from "react";
import { rules } from "@shared/config";
import { call, client, rpc, ApiError } from "./api";

export type QueuedKind = "milestone" | "report";
export interface QueuedItem {
  clientId: string;
  userId: string;
  teamId: string;
  kind: QueuedKind;
  capturedAt: number;
  data: Record<string, unknown>;
  status: "pending" | "rejected";
  code?: string;
  reason?: string;
}

const DB_NAME = "trackerr-offline";
const STORE = "queue";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "clientId" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(r ? (r as IDBRequest<T>).result : undefined);
    t.onerror = () => reject(t.error);
  });
}

// ── In-memory mirror for React ───────────────────────────────────────
let items: QueuedItem[] = [];
let syncing = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let snapshot = { items, syncing };
const refreshSnapshot = () => {
  snapshot = { items, syncing };
  emit();
};

async function reload() {
  try {
    items = ((await tx<QueuedItem[]>("readonly", (s) => s.getAll())) ?? []).sort((a, b) => a.capturedAt - b.capturedAt);
  } catch {
    items = [];
  }
  refreshSnapshot();
}

export function useOfflineQueue(userId?: string, teamId?: string) {
  const snap = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snapshot,
  );
  const mine = snap.items.filter((i) => (!userId || i.userId === userId) && (!teamId || i.teamId === teamId));
  return { items: mine, syncing: snap.syncing };
}

export function newClientId(): string {
  return crypto.randomUUID();
}

export async function enqueue(item: Omit<QueuedItem, "status">) {
  await tx("readwrite", (s) => s.put({ ...item, status: "pending" }));
  await reload();
}

export async function dismiss(clientId: string) {
  await tx("readwrite", (s) => s.delete(clientId));
  await reload();
}

export async function clearQueue(userId: string) {
  for (const i of items.filter((x) => x.userId === userId)) await tx("readwrite", (s) => s.delete(i.clientId));
  await reload();
}

// ── Online status ────────────────────────────────────────────────────
export function isOnline() {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}
export function useOnline() {
  return useSyncExternalStore(
    (l) => {
      window.addEventListener("online", l);
      window.addEventListener("offline", l);
      return () => {
        window.removeEventListener("online", l);
        window.removeEventListener("offline", l);
      };
    },
    () => navigator.onLine,
  );
}
/** A failed request that never reached the server. */
export function isNetworkError(e: unknown) {
  return e instanceof ApiError && e.code === "network";
}

// ── Sync ─────────────────────────────────────────────────────────────
type SyncResult = { clientId: string; status: "synced"; id: string } | { clientId: string; status: "rejected"; code: string; reason: string };

/** Send pending items for this user, team by team, oldest first. Returns how many synced. */
export async function syncNow(userId: string, onSynced?: (teamIds: string[]) => void): Promise<number> {
  if (syncing || !isOnline()) return 0;
  const pending = items.filter((i) => i.userId === userId && i.status === "pending");
  if (!pending.length) return 0;
  syncing = true;
  refreshSnapshot();
  let synced = 0;
  const touched = new Set<string>();
  try {
    const byTeam = new Map<string, QueuedItem[]>();
    for (const i of pending) byTeam.set(i.teamId, [...(byTeam.get(i.teamId) ?? []), i]);
    for (const [teamId, list] of byTeam) {
      const maxAge = rules.offlineMaxHours * 3_600_000;
      const fresh = [];
      for (const i of list) {
        if (Date.now() - i.capturedAt > maxAge) {
          await tx("readwrite", (s) => s.put({ ...i, status: "rejected", code: "too_old", reason: `Offline entries have to sync within ${rules.offlineMaxHours} hours.` }));
        } else fresh.push(i);
      }
      if (!fresh.length) continue;
      let results: SyncResult[];
      try {
        const res = await call(
          client.teams[":teamId"].sync.$post(
            rpc({ param: { teamId }, json: { items: fresh.map(({ clientId, kind, capturedAt, data }) => ({ clientId, kind, capturedAt, data })) } }),
          ),
        );
        results = res.results as SyncResult[];
      } catch (e) {
        if (isNetworkError(e)) break; // still offline; try again later
        // The whole batch was refused (e.g. removed from the team): mark it so the person sees why.
        for (const i of fresh) {
          await tx("readwrite", (s) => s.put({ ...i, status: "rejected", code: e instanceof ApiError ? e.code : "error", reason: e instanceof Error ? e.message : "Couldn't sync." }));
        }
        continue;
      }
      for (const r of results) {
        const it = fresh.find((x) => x.clientId === r.clientId);
        if (!it) continue;
        if (r.status === "synced") {
          await tx("readwrite", (s) => s.delete(r.clientId));
          synced++;
          touched.add(teamId);
        } else {
          await tx("readwrite", (s) => s.put({ ...it, status: "rejected", code: r.code, reason: r.reason }));
        }
      }
    }
  } finally {
    syncing = false;
    await reload();
  }
  if (touched.size) onSynced?.([...touched]);
  return synced;
}

/** Tell the service worker to drop cached data (on logout). */
export function clearOfflineCache() {
  navigator.serviceWorker?.controller?.postMessage("clear-data");
}

export function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* offline support is a bonus; the app works without it */
    });
  });
}

void reload();
