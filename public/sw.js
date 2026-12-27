// Service worker pentru aplicația de teren (înregistrat doar în build-ul de producție).
// - Fișierele aplicației au nume unic la fiecare versiune: se iau direct de pe telefon.
// - Paginile vin din rețea; dacă nu răspunde în 3 secunde sau deloc, se deschide copia de pe telefon.
// Datele (incidente, rapoarte, răspunsuri) NU trec pe aici: stau în IndexedDB și localStorage.
const CACHE = "festival-os-field-v4";
const SLOW_MS = 3000;
const LIST = "/__offline-list";
const SHELL = [
  "/field",
  "/field/tasks",
  "/field/report",
  "/field/scan",
  "/field/reports",
  "/field/map",
  "/field/profile",
  "/field/notifications",
  "/field/team",
  "/field/manager",
  "/field/incidents",
];
const ASSET = /static\/(?:chunks|media)\/[\w.~/-]+\.(?:js|css|woff2|png|svg|jpg|webp|ico)/g;
const CSS_MEDIA = /\.\.\/media\/[\w.~-]+/g;

const isAsset = (path) => path.startsWith("/_next/static/");
const findCached = (cache, path) => cache.match(path, { ignoreVary: true, ignoreSearch: isAsset(path) });

function assetsIn(text) {
  const found = [...(text.match(ASSET) ?? []), ...(text.match(CSS_MEDIA) ?? []).map((item) => item.replace("../", "static/"))];
  return found.map((item) => `/_next/${item}`);
}

// Descarcă paginile și tot ce le trebuie, inclusiv harta, care se încarcă separat.
async function prepare() {
  const cache = await caches.open(CACHE);
  const needed = new Set(SHELL);
  for (const path of needed) {
    let response = isAsset(path) ? await findCached(cache, path) : undefined;
    if (!response) {
      response = await fetch(path).catch(() => undefined);
      if (!response?.ok) continue;
      await cache.put(path, response.clone());
    }
    if (/\.(woff2|png|svg|jpg|webp|ico)$/.test(path)) continue;
    for (const asset of assetsIn(await response.text())) needed.add(asset);
  }
  await cache.put(LIST, new Response(JSON.stringify([...needed])));
  return check();
}

async function check() {
  const cache = await caches.open(CACHE);
  const list = await cache.match(LIST);
  if (!list) return { ready: false, missing: SHELL.length };
  const found = await Promise.all((await list.json()).map((path) => findCached(cache, path)));
  const missing = found.filter((item) => !item).length;
  return { ready: missing === 0, missing };
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    prepare()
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

self.addEventListener("message", (event) => {
  const [port] = event.ports;
  const work = event.data === "pregateste" ? prepare() : check();
  event.waitUntil(work.catch(() => ({ ready: false, missing: SHELL.length })).then((answer) => port?.postMessage(answer)));
});

// Atingerea notificării deschide aplicația la locul potrivit.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const href = event.notification.data?.href ?? "/field/notifications";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((item) => new URL(item.url).pathname.startsWith("/field"));
      return open ? open.focus().then((item) => item.navigate(href)) : self.clients.openWindow(href);
    }),
  );
});

const noAnswer = () => new Response("Offline", { status: 503 });
const afterSlow = () => new Promise((resolve) => setTimeout(resolve, SLOW_MS));

/** Rețeaua, dar după 3 secunde copia, dacă există. Răspunsul întârziat tot se salvează pentru data viitoare. */
async function networkOrCopy(event, path) {
  const cache = await caches.open(CACHE);
  const network = fetch(event.request).then(
    (response) => {
      if (response.ok && !response.redirected) event.waitUntil(cache.put(path, response.clone()));
      return response;
    },
    () => null,
  );
  event.waitUntil(network);
  const copy = await findCached(cache, path);
  const first = copy ? await Promise.race([network, afterSlow()]) : await network;
  return first ?? copy ?? null;
}

async function page(event, path) {
  const response = await networkOrCopy(event, path);
  if (response) return response;
  if (!path.startsWith("/field")) return noAnswer();
  // Un incident se vede întreg și în lista de sarcini, care e mereu pe telefon.
  return Response.redirect(path.startsWith("/field/incident/") ? "/field/tasks" : "/field", 302);
}

// Trecerea între pagini în aplicație. Fără răspuns, Next deschide pagina întreagă, iar ea vine din copie.
async function transition(event, path) {
  const network = fetch(event.request).catch(() => null);
  const copy = await findCached(await caches.open(CACHE), path);
  return (copy ? await Promise.race([network, afterSlow()]) : await network) ?? noAnswer();
}

async function asset(event, path) {
  const cache = await caches.open(CACHE);
  const copy = await findCached(cache, path);
  if (copy) return copy;
  const response = await fetch(event.request);
  if (response.ok) event.waitUntil(cache.put(path, response.clone()));
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  const path = url.pathname;

  if (isAsset(path)) event.respondWith(asset(event, path));
  else if (request.mode === "navigate") event.respondWith(page(event, path));
  else if (request.headers.has("rsc")) event.respondWith(transition(event, path));
  else event.respondWith(networkOrCopy(event, path).then((response) => response ?? noAnswer()));
});
