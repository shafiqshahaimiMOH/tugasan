const CACHE_NAME = "xray-daerah-pwa-v1";
const APP_SHELL_URLS = [
  "./",
  "./index.html",
  "./manifest.json"
];

// Pasang Service Worker & cache fail teras tanpa gagal jika icon.png belum wujud
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(APP_SHELL_URLS);
      try {
        await cache.add("./icon.png");
      } catch (e) {
        // Abaikan jika icon.png belum dimuat naik
      }
    }).then(() => self.skipWaiting())
  );
});

// Bersihkan cache versi lama semasa pengaktifan
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

// Strategi Fetch: Jangan pintas panggilan POST / Google Apps Script API
self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Wajib lepaskan terus semua panggilan POST & API Google Apps Script
  if (
    req.method !== "GET" ||
    url.hostname.includes("script.google.com") ||
    url.hostname.includes("script.googleusercontent.com")
  ) {
    return;
  }

  // Untuk halaman HTML: Network-first supaya kemaskini kod sentiasa diterima
  if (req.mode === "navigate" || url.pathname.endsWith(".html") || url.pathname === "/") {
    event.respondWith(
      fetch(req)
        .then((networkRes) => {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          return networkRes;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match("./index.html")))
    );
    return;
  }

  // Untuk aset statik & CDN: Cache-first dengan kemaskini latar belakang
  event.respondWith(
    caches.match(req).then((cachedRes) => {
      const networkFetch = fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const clone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return networkRes;
        })
        .catch(() => cachedRes);

      return cachedRes || networkFetch;
    })
  );
});