// Menyimpan kerangka aplikasi supaya tetap terbuka saat offline. Data tidak pernah disimpan di sini.
// shortcut: file build lama menumpuk di cache; naikkan angka versi bila perlu dibersihkan.
const CACHE = 'bangkom-v1';

async function simpanKerangka() {
  const cache = await caches.open(CACHE);
  const halaman = await fetch('./', { cache: 'no-cache' });
  const html = await halaman.clone().text();
  await cache.put('./', halaman);
  // File JS/CSS hasil build namanya berubah tiap rilis, jadi dibaca dari halamannya.
  await cache.addAll([...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => m[1]));
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(simpanKerangka());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((nama) => Promise.all(nama.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  // Permintaan ke Supabase, Google, dan Apps Script tidak disentuh.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // Halaman utama: ambil yang terbaru dulu, pakai simpanan hanya saat offline.
    e.respondWith(fetch(request).catch(() => caches.match('./')));
    return;
  }
  e.respondWith(caches.match(request).then((ada) => ada || fetch(request).then((jawab) => {
    if (jawab.ok && url.pathname.includes('/assets/')) {
      const salinan = jawab.clone();
      caches.open(CACHE).then((c) => c.put(request, salinan));
    }
    return jawab;
  })));
});
