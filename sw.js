// Offline-Cache: Die App funktioniert nach dem ersten Öffnen auch ohne Internet.
const VERSION = 'v3';
const DATEIEN = [
  './', 'index.html', 'style.css', 'app.js', 'parser.js', 'speicher.js', 'etikett.js', 'blobs.js', 'marken.js',
  'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'vendor/pdf-lib.min.js', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(DATEIEN)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});

// Erst Netz (damit Updates ankommen), sonst Cache
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== location.origin) return;
  // Am Browser-Cache vorbei, damit nach einem Update nie alte und neue Dateien gemischt werden
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then(r => {
        const kopie = r.clone();
        caches.open(VERSION).then(c => c.put(e.request, kopie));
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
