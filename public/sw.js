// Pesanin service worker: Web Push (notifikasi pesanan baru) + PWA (cache tampilan & halaman offline).
const CACHE = "pesanin-v1";
const PRECACHE = ["/offline.html", "/icons/icon-192.png", "/pesanin-logo.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => k.startsWith("pesanin-") && k !== CACHE).map((k) => caches.delete(k)));
  await self.clients.claim();
})()));

// Hanya file tampilan yang di-cache. Data (API) selalu dari server supaya pesanan & saldo tidak basi.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Halaman: ambil dari jaringan; kalau offline tampilkan halaman offline.
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(async () => (await caches.match("/offline.html")) || Response.error()));
    return;
  }

  // File build Next (nama berisi hash, tidak berubah), ikon & font: cache dulu, jaringan bila belum ada.
  const isStatic = url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/fonts/") || /\.(?:png|jpg|jpeg|webp|svg|woff2?)$/.test(url.pathname);
  if (!isStatic) return;
  event.respondWith((async () => {
    const hit = await caches.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && res.type === "basic") {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
    }
    return res;
  })());
});

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: "Pesanin", body: event.data?.text() }; }
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // The open app already shows its own toast; tell it to refresh instead of doubling up.
    tabs.forEach((c) => c.postMessage({ type: "pesanin:notification", data }));
    if (tabs.some((c) => c.visibilityState === "visible" && c.focused)) return;
    await self.registration.showNotification(data.title || "Pesanin", {
      body: data.body || "", tag: data.tag || undefined, renotify: true,
      icon: "/pesanin-logo.png", data: { url: data.url || "/orders" },
    });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/orders", self.location.origin).href;
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const tab = tabs.find((c) => c.url.startsWith(self.location.origin));
    if (tab) { await tab.focus(); return tab.navigate(url); }
    return self.clients.openWindow(url);
  })());
});
