// Cache só do app (HTML/CSS/JS/ícones). Dados de /api nunca ficam em cache.
const CACHE = 'rec-shell-v177';
const SHELL = ['/', '/index.html', '/app.css', '/app.js', '/charts.js', '/trends.js', '/body.js', '/train.js', '/race.js', '/review.js', '/ui.js', '/share.js', '/activity.js', '/zones.js', '/fit.js', '/legfit.js', '/experiments.js', '/analyze.js', '/fitmetrics.js', '/evo_run.js', '/views.js', '/season.js', '/nutrition.js', '/coachnote.js', '/gym.js', '/fonts/manrope.woff2', '/manifest.webmanifest', '/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    // no-cache: sempre confere com o servidor se o arquivo mudou (evita JS antigo depois de um deploy)
    // 18/12: só guarda resposta boa; sem rede (ou erro no deploy) usa a cópia do MESMO arquivo. index.html só no lugar
    // da página — nunca no lugar de CSS/JS (era o que deixava o app sem estilo em 14/12).
    fetch(new Request(e.request, { cache: 'no-cache' })).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }
      return caches.match(e.request).then((c) => c || r);
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || (e.request.mode === 'navigate' ? caches.match('/index.html') : Response.error()))),
  );
});
