/* Permite abrir o Nuvi sem internet. Tenta a rede primeiro, para atualizações chegarem na hora. */
const CAIXA = "nuvi-3";
const BASICO = [
  "app/", "config.js", "manifest.webmanifest", "icons/icone-192.png", "icons/favicon.svg",
  "img/nuvi-corpo.webp", "img/nuvi-pata-e.webp", "img/nuvi-pata-d.webp", "img/nuvi-inteiro.webp", "img/nuvi-giro.webp",
  "assets/fonte.css", "assets/base.css", "assets/app.css",
  "assets/util.js", "assets/som.js", "assets/nuvem.js", "assets/conquistas.js", "assets/motor.js", "assets/api.js", "assets/app.js"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CAIXA).then((c) => c.addAll(BASICO)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CAIXA).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== self.location.origin) return;
  if (/\/admin\//.test(new URL(r.url).pathname)) return;
  e.respondWith(
    fetch(r)
      .then((resp) => {
        if (resp.ok) { const copia = resp.clone(); caches.open(CAIXA).then((c) => c.put(r, copia)); }
        return resp;
      })
      .catch(() => caches.match(r, { ignoreSearch: true }))
  );
});
