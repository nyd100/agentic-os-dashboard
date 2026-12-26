const CACHE_NAME = "agentic-os-v1";

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network-first pass-through for live telemetry & auth, with safe offline fallback shell
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Never cache API or auth routes
  if (url.pathname.startsWith("/api/")) return;

  event.respondWith(
    fetch(request).catch(() => caches.match(request))
  );
});
