import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Autosaved form drafts, kept in this browser's localStorage so a reload or
 * an accidental close doesn't lose what someone typed.
 *
 * - Keys are scoped to the signed-in user, so people sharing a browser don't see each other's drafts.
 * - Drafts expire after a week and are wiped on logout.
 * - Never use this for passwords.
 */
const PREFIX = "trackerr-draft:";
const TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SAVE_DELAY_MS = 400;

interface Stored<T> {
  v: T;
  t: number;
}

export function readDraft<T>(key: string): Stored<T> | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Stored<T>;
    if (!parsed || typeof parsed.t !== "number" || Date.now() - parsed.t > TTL_MS) {
      localStorage.removeItem(PREFIX + key);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeDraft<T>(key: string, value: T) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ v: value, t: Date.now() } satisfies Stored<T>));
  } catch {
    /* storage full or blocked — autosave is best-effort */
  }
}

export function removeDraft(key: string) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {}
}

/** Remove every draft (on logout), and expired ones on startup. */
export function clearDrafts(onlyExpired = false) {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (!k?.startsWith(PREFIX)) continue;
      if (!onlyExpired) localStorage.removeItem(k);
      else readDraft(k.slice(PREFIX.length)); // removes it if expired
    }
  } catch {}
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export type DraftStatus = "idle" | "saving" | "saved";

/**
 * Like useState, but the value is saved as a draft while the user types.
 * `key` null means "nothing to save right now" (e.g. a closed modal).
 * A value equal to `initial` isn't stored, so untouched forms leave no drafts.
 */
export function useDraft<T>(key: string | null, initial: T) {
  const initialRef = useRef(initial);
  initialRef.current = initial;
  const initialJson = JSON.stringify(initial);

  const load = () => {
    if (!key) return { value: initial, restored: false, savedAt: null as number | null };
    const d = readDraft<T>(key);
    if (d && !same(d.v, initial)) return { value: d.v, restored: true, savedAt: d.t };
    return { value: initial, restored: false, savedAt: null };
  };

  const [state, setState] = useState(load);
  const [status, setStatus] = useState<DraftStatus>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<{ key: string; value: T } | null>(null);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pending.current;
    pending.current = null;
    if (!p) return;
    if (same(p.value, initialRef.current)) removeDraft(p.key);
    else writeDraft(p.key, p.value);
    setStatus("saved");
  }, []);

  // Reload when the key or the starting value changes (e.g. a different report is opened).
  useEffect(() => {
    flush();
    setState(load());
    setStatus("idle");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, initialJson]);

  // Save immediately if the tab is closed or hidden mid-typing.
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    const onVis = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      flush();
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [flush]);

  const valueRef = useRef(state.value);
  valueRef.current = state.value;

  const setValue = useCallback(
    (next: T | ((prev: T) => T)) => {
      const value = typeof next === "function" ? (next as (p: T) => T)(valueRef.current) : next;
      valueRef.current = value;
      setState((s) => ({ ...s, value }));
      if (!key) return;
      pending.current = { key, value };
      setStatus("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [key, flush],
  );

  /** Forget the draft, e.g. after a successful submit. */
  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    pending.current = null;
    if (key) removeDraft(key);
    setStatus("idle");
    setState((s) => ({ ...s, restored: false, savedAt: null }));
  }, [key]);

  /** Throw the draft away and go back to the starting value. */
  const discard = useCallback(() => {
    clear();
    setState({ value: initialRef.current, restored: false, savedAt: null });
  }, [clear]);

  return { value: state.value, setValue, clear, discard, restored: state.restored, status };
}

/** Convenience for one field of an object draft. */
export function field<T extends object, K extends keyof T>(draft: { value: T; setValue: (fn: (p: T) => T) => void }, k: K) {
  return {
    value: draft.value[k],
    set: (v: T[K]) => draft.setValue((p) => ({ ...p, [k]: v })),
  };
}

/** Draft keys, all scoped to the signed-in user. */
export const draftKeys = {
  report: (userId: string, teamId: string, date: string, milestoneId: string | null) => `${userId}:report:${teamId}:${date}:${milestoneId ?? "free"}`,
  milestone: (userId: string, teamId: string) => `${userId}:milestone-new:${teamId}`,
  question: (userId: string, reportId: string, parentId: string | null) => `${userId}:comment:${reportId}:${parentId ?? "q"}`,
  flag: (userId: string, reportId: string) => `${userId}:flag:${reportId}`,
  team: (userId: string) => `${userId}:team-new`,
  inviteSignup: (token: string) => `anon:invite:${token}`,
  signup: () => `anon:signup`,
};

export function hasDraft(key: string): boolean {
  return readDraft(key) !== null;
}
