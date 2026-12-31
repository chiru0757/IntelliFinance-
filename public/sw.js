// Offline shell. Never cache account API calls or uploaded customer files.
const nameIF = "if-portal-" + self.registration.scope + "-2.0.1";
const paths = [
  "./",
  "index.html",
  "app.webmanifest",
  "mark.svg",
  "illustration.svg",
  "aura.svg",
  "if192.png",
  "if512.png",
  "lib/manrope-latin-wght-normal.woff2",
  "lib/inter-latin-wght-normal.woff2",
  "lib/lucide.min.js",
  "lib/india.js",
  "lib/xlsx.full.min.js",
  "lib/jspdf.umd.min.js",
  ...[
    "style",
    "glass",
    "portfolio",
    "enterprise",
    "advanced",
    "studio",
    "next",
  ].map((k) => k + ".css"),
  ...[
    "model",
    "app",
    "actions",
    "studio",
    "enterprise",
    "advanced",
    "portfolio",
    "glass",
    "next",
  ].map((k) => k + ".js"),
].map((p) => new URL(p, self.registration.scope).href);
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(nameIF)
      .then((c) => c.addAll(paths))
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
            .filter(
              (k) =>
                k.startsWith("if-portal-" + self.registration.scope + "-") &&
                k !== nameIF,
            )
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET" || !paths.includes(r.url)) return;
  e.respondWith(
    fetch(r)
      .then((x) => {
        if (!x.ok) return caches.match(r).then((y) => y || x);
        return x;
      })
      .catch(() => caches.match(r)),
  );
});
