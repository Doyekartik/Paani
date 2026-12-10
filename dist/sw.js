const CACHE = "paani-shell-4fd08d95dea2";
const SHELL = [
  "/today.html",
  "/paani.css",
  "/paani.mjs",
  "/model.mjs",
  "/backup.mjs",
  "/icons.mjs",
  "/manifest.webmanifest",
  "/art/jug.png",
  "/art/icon-180.png",
  "/art/icon-192.png",
  "/art/icon-512.png",
];
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("paani-shell-") && k !== CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  const appPage =
    e.request.mode === "navigate" &&
    ["/", "/today", "/today.html"].includes(u.pathname);
  if (
    e.request.method !== "GET" ||
    u.origin !== location.origin ||
    (!appPage && !SHELL.includes(u.pathname))
  )
    return;
  const key = appPage ? "/today.html" : u.pathname;
  e.respondWith(
    fetch(e.request)
      .then(async (r) => {
        if (r.ok && !r.redirected) {
          const c = await caches.open(CACHE);
          await c.put(key, r.clone());
        }
        return r;
      })
      .catch(async () => {
        const cached = await caches.match(key);
        if (!cached) return Response.error();
        return new Response(cached.body, {
          headers: cached.headers,
          status: cached.status,
        });
      }),
  );
});
self.addEventListener("push", (e) => {
  const m = e.data?.json() || {};
  e.waitUntil(
    self.registration.showNotification(m.title || "Paani", {
      body: m.body || "Time for a water break?",
      tag: m.tag || "drink",
      icon: "/art/icon-192.png",
      data: { url: m.url || "/today.html" },
    }),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const u = new URL(e.notification.data?.url || "/today.html", location.origin);
  if (u.origin !== location.origin) return;
  e.waitUntil(
    (async () => {
      const tabs = await clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const tab of tabs) {
        if (new URL(tab.url).origin === u.origin) {
          await tab.navigate(u.href);
          return tab.focus();
        }
      }
      return clients.openWindow(u.href);
    })(),
  );
});
