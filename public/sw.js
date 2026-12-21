/*
 * Trackerr service worker: keeps the app usable offline.
 *  - App shell and built assets are cached, so Trackerr opens without a connection.
 *  - GET /api/* responses are network-first with a cached fallback, so the
 *    last-seen dashboard and milestones are available offline.
 *  - Writes are never cached; offline entries go through the app's sync queue.
 */
const SHELL = "trackerr-shell-v1";
const ASSETS = "trackerr-assets-v1";
const API = "trackerr-api-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(["/", "/favicon.svg"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  const keep = [SHELL, ASSETS, API];
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !keep.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  // Sent on logout so the next person on this device can't read cached data.
  if (event.data === "clear-data") event.waitUntil(caches.delete(API));
});

async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(fallbackUrl || request, res.clone());
    return res;
  } catch {
    const hit = await cache.match(fallbackUrl || request);
    if (hit) return hit;
    throw new Error("offline");
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/api/")) {
    if (url.pathname.startsWith("/api/invites/")) return;
    event.respondWith(networkFirst(req, API));
    return;
  }
  if (req.mode === "navigate") {
    event.respondWith(networkFirst(req, SHELL, "/"));
    return;
  }
  if (url.pathname.startsWith("/assets/") || url.pathname.endsWith(".woff2") || url.pathname === "/favicon.svg") {
    event.respondWith(cacheFirst(req));
  }
});
