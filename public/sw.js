/*
 * ConstructEase Pro — service worker (Web Push W8 + installable app shell, Sprint 18).
 *
 * Caching rules (the web stays online-first; private data is never stored on the device):
 *  - precache, per version: the offline pages (fr, en), the icons and the CSS / fonts those
 *    offline pages link to;
 *  - runtime cache-first only for build assets under /_next/static/ (content-hashed, public);
 *  - pages (navigations): network first, never cached; when the network fails, the offline page
 *    of the visitor's language is shown;
 *  - /api/* (BFF, session, route handlers) and every other request: not handled at all, so the
 *    browser goes to the network as if there were no service worker;
 *  - a response is stored only when it is a 200, same-origin, and not marked private/no-store.
 * A new version waits until the page asks it to take over ("update available" prompt); its
 * activation deletes the caches of every older version.
 *
 * Push: the payload is the one the API sends ({id, type, title, body, url}). A click opens
 * `url` only when it is on this site; any other address (or none) opens the home page.
 */
const VERSION = "ce-2026-12-18.1";
const CACHE = `ce-static-${VERSION}`;
const LOCALES = ["fr", "en"];
const OFFLINE = (locale) => `/${locale}/offline`;
const PRECACHE = [
  ...LOCALES.map(OFFLINE),
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-192.png",
  "/icons/maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/favicon-32.png",
];

const sameOrigin = (url) => url.origin === self.location.origin;
const isStaticAsset = (url) => sameOrigin(url) && url.pathname.startsWith("/_next/static/");
const isPrivateResponse = (res) => /no-store|private/i.test(res.headers.get("cache-control") || "");
const cacheable = (res) => res && res.ok && res.status === 200 && res.type === "basic" && !isPrivateResponse(res);

/** CSS and fonts referenced by an offline page, so it renders styled without the network. */
function assetsOf(html) {
  const found = new Set();
  for (const m of html.matchAll(/(?:href|src)="(\/_next\/static\/[^"]+\.(?:css|woff2?))"/g)) found.add(m[1]);
  return [...found];
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      for (const path of PRECACHE) {
        // Offline pages are rendered per request (CSP nonce); they carry "no-store" for the
        // browser cache but are the one HTML document this worker keeps, on purpose.
        const res = await fetch(new Request(path, { cache: "reload", credentials: "omit" }));
        if (!res.ok) throw new Error(`precache failed: ${path} ${res.status}`);
        if (path.endsWith("/offline")) {
          const html = await res.clone().text();
          await cache.put(path, res);
          const assets = assetsOf(html);
          await Promise.all(assets.map((a) => cache.add(a).catch(() => undefined)));
        } else {
          await cache.put(path, res);
        }
      }
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith("ce-") && n !== CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

function offlineLocale(url) {
  const first = url.pathname.split("/")[1];
  return LOCALES.includes(first) ? first : "fr";
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (!sameOrigin(url)) return;
  // API, BFF and session handlers are never touched (no caching of private data).
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match(OFFLINE(offlineLocale(url)), { cacheName: CACHE });
        return cached || new Response("Offline", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
      }),
    );
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const hit = await cache.match(request);
        if (hit) return hit;
        const res = await fetch(request);
        if (cacheable(res)) await cache.put(request, res.clone());
        return res;
      })(),
    );
    return;
  }

  if (PRECACHE.includes(url.pathname) && url.pathname.startsWith("/icons/")) {
    event.respondWith(caches.match(url.pathname, { cacheName: CACHE }).then((hit) => hit || fetch(request)));
  }
});

function safeUrl(raw) {
  try {
    const url = new URL(typeof raw === "string" && raw ? raw : "/", self.location.origin);
    return url.origin === self.location.origin ? url.href : new URL("/", self.location.origin).href;
  } catch {
    return new URL("/", self.location.origin).href;
  }
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = typeof data.title === "string" && data.title ? data.title : "ConstructEase Pro";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof data.body === "string" ? data.body : "",
      icon: "/icons/icon-192.png",
      tag: typeof data.id === "string" ? data.id : undefined,
      data: { url: safeUrl(data.url) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = safeUrl(event.notification.data && event.notification.data.url);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const w of windows) {
        if (w.url === target && "focus" in w) return w.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});
