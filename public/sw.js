/* eslint-disable no-restricted-globals */
const CACHE_NAME = "crimson-arena-shell-v2";
const OFFLINE_URL = "/offline.html";

const PRECACHE_URLS = [
  "/manifest.json",
  "/offline.html",
  "/pwa-icon.svg",
  "/pwa-icon-maskable.svg",
  "/logo192.png",
  "/assets/bgmi-logo.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Only handle same-origin http/https requests; never cache APIs, Supabase, or webpack dev/HMR
  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    url.pathname === "/static/js/bundle.js" ||
    url.pathname.includes("hot-update") ||
    url.pathname.includes("sockjs-node") ||
    url.pathname === "/ws" ||
    url.hostname.includes("supabase") ||
    url.hostname.includes("onrender.com")
  ) {
    return;
  }

  // Navigation requests: network first with offline fallback
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match(OFFLINE_URL);
        return cached || Response.error();
      })
    );
    return;
  }

  // Static production assets: stale-while-revalidate with guaranteed Response fallback
  if (
    url.pathname.startsWith("/static/") ||
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/avatars/") ||
    url.pathname.endsWith(".svg") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".webp") ||
    url.pathname.endsWith(".json")
  ) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.status === 200 && response.type === "basic") {
              const copy = response.clone();
              caches
                .open(CACHE_NAME)
                .then((cache) => cache.put(request, copy))
                .catch(() => {});
            }
            return response;
          })
          .catch(() => cachedResponse || Response.error());

        return cachedResponse || networkFetch;
      })
    );
  }
});
