// Service worker pentru aplicația de teren (înregistrat doar în build-ul de producție).
// Strategie: rețea întâi, cache ca rezervă. Așa aplicația se deschide și fără internet
// după ce a fost încărcată o dată. Rapoartele offline NU trec pe aici: stau în IndexedDB.
const CACHE = "festival-os-field-v1";
const SHELL = ["/field", "/field/tasks", "/field/report", "/field/scan", "/field/reports", "/field/map", "/field/profile"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches
          .match(request)
          .then((cached) => cached || (request.mode === "navigate" ? caches.match("/field") : undefined))
          .then((response) => response || new Response("Offline", { status: 503 })),
      ),
  );
});
