/* Uqdah offline support. Files are cached only when the user presses "Prepare for offline use"
   (or after they have been cached once). Nothing is sent anywhere. */
const CACHE = "uqdah-offline-v1", FONTS = "uqdah-fonts-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (req.mode === "navigate") {
      // Network first so a new version shows when online; cached page when offline.
      e.respondWith((async () => {
        const c = await caches.open(CACHE);
        try {
          const res = await fetch(req);
          if (res.ok && await c.match(new URL("./", location.href).href)) {
            const copy = res.clone();
            c.put(new URL("./", location.href).href, copy.clone());
            c.put(new URL("./index.html", location.href).href, copy);
          }
          return res;
        } catch (err) {
          return (await c.match(new URL("./", location.href).href)) || (await c.match(new URL("./index.html", location.href).href)) || Response.error();
        }
      })());
      return;
    }
    e.respondWith((async () => {
      const hit = await caches.match(req, { ignoreSearch: true });
      return hit || fetch(req);
    })());
    return;
  }
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith((async () => {
      const c = await caches.open(FONTS);
      const hit = await c.match(req);
      if (hit) return hit;
      try { const res = await fetch(req); if (res.ok || res.type === "opaque") c.put(req, res.clone()); return res; }
      catch (err) { return Response.error(); }
    })());
  }
});
