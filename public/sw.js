/* CAMPUS · Service worker
 * - Precarga la página sin conexión (/offline) Y los archivos que necesita
 *   para funcionar (JavaScript y CSS de Next), para que abra sin internet.
 * - Recursos estáticos de Next (/_next/static): cache-first (tienen hash).
 * - Navegación: siempre red primero; si no hay red, muestra /offline, que
 *   lee del teléfono la última copia del horario.
 * - Nunca guarda en caché datos de Supabase ni páginas con datos personales
 *   (el horario sin conexión vive en el almacenamiento del propio teléfono).
 */
const VERSION = "campus-v3";
const STATIC_CACHE = `${VERSION}-static`;
const ICONS = ["/icons/icon-192.png", "/icons/icon-512.png", "/icons/icon.svg"];
const REFRESH_EVERY_MS = 6 * 60 * 60 * 1000; // vuelve a guardar /offline cada 6 h como máximo
let lastOfflineRefresh = 0;

/** Descarga /offline y todos sus /_next/static, y sólo entonces los guarda juntos. */
async function cacheOfflinePage() {
  const res = await fetch("/offline", { cache: "no-store", credentials: "omit" });
  if (!res.ok) throw new Error(`offline ${res.status}`);
  const html = await res.clone().text();
  const assets = [...new Set([...html.matchAll(/\/_next\/static\/[^"'\s)<>\\]+/g)].map((m) => m[0]))];
  const cache = await caches.open(STATIC_CACHE);
  const missing = [];
  for (const url of assets) if (!(await cache.match(url))) missing.push(url);
  await cache.addAll(missing);
  await cache.put("/offline", res);
  lastOfflineRefresh = Date.now();
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((c) => c.addAll(ICONS))
      // Si algo falla al guardar los archivos, al menos guarda la página sola.
      .then(() => cacheOfflinePage().catch(() => caches.open(STATIC_CACHE).then((c) => c.add("/offline"))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC_CACHE).then((c) => c.put(request, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          // Con internet: de vez en cuando actualiza la copia de /offline (p. ej. tras publicar cambios).
          if (Date.now() - lastOfflineRefresh > REFRESH_EVERY_MS) {
            event.waitUntil(cacheOfflinePage().catch(() => {}));
          }
          return res;
        })
        .catch(async () => (await caches.match("/offline")) || Response.error()),
    );
  }
});

// Notificaciones push (avisos de clase, amistades y mensajes).
self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { title: "CAMPUS", body: event.data.text() };
  }
  event.waitUntil(
    self.registration.showNotification(payload.title || "CAMPUS", {
      body: payload.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: payload.tag || undefined,
      renotify: Boolean(payload.tag),
      data: { url: payload.url || "/inicio" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/inicio";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          client.navigate(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
