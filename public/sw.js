// Minimal service worker: installable PWA plus an offline fallback page.
//
// - Navigations are network-first. The cache is used only when the network
//   fails (offline), so a deploy is visible on the next load.
// - The only thing ever cached is the public landing page "/" as the offline
//   fallback. API calls, authenticated pages and every other request are not
//   intercepted at all.
// - Bump CACHE_VERSION when this caching logic changes; old caches (including
//   the legacy "financas-cache-v1") are deleted on activate.
const CACHE_VERSION = "v2";
const CACHE_NAME = `financas-offline-${CACHE_VERSION}`;
const OFFLINE_URL = "/";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      // cache: "reload" bypasses the HTTP cache so we store a fresh copy.
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Refresh the offline copy only from a clean, same-origin 200 for "/" itself
// (not a redirect to /dashboard or a login page).
function isCacheableLanding(request, response) {
  const url = new URL(request.url);
  return (
    url.pathname === OFFLINE_URL &&
    url.search === "" &&
    response.ok &&
    response.status === 200 &&
    response.type === "basic" &&
    !response.redirected
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Only top-level page navigations are handled. Everything else (API calls,
  // RSC payloads, static assets) goes straight to the network.
  if (request.mode !== "navigate" || request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (isCacheableLanding(request, response)) {
          const copy = response.clone();
          event.waitUntil(
            caches.open(CACHE_NAME).then((cache) => cache.put(OFFLINE_URL, copy)),
          );
        }
        return response;
      })
      .catch(() =>
        caches
          .match(OFFLINE_URL, { cacheName: CACHE_NAME })
          .then((cached) => cached || Response.error()),
      ),
  );
});
