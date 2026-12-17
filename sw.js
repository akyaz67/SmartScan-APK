const APP_CACHE = 'smartscan-app-v34';
const RUNTIME_CACHE = 'smartscan-runtime-v1';

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  './firebase-applet-config.json',
  './public/privacy.html',
  './public/icon.svg',
  './public/pwa-192x192.png',
  './public/pwa-512x512.png',
  './public/pwa-maskable-512x512.png',
  './public/apple-touch-icon.png',
  './public/vendor/tailwind.js',
  './public/vendor/lucide.min.js',
  './public/vendor/jsQR.min.js',
  './public/vendor/jspdf.umd.min.js',
  './public/vendor/pdf.min.js',
  './public/vendor/pdf.worker.min.js',
  './public/vendor/mammoth.browser.min.js',
  './public/vendor/jszip.min.js',
  './public/vendor/tesseract.min.js',
  './public/vendor/tesseract-worker.min.js',
  './public/vendor/firebase-sdk.js'
];

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then(async (cache) => {
      const freshShellUrls = ['./', './index.html', './manifest.json'];
      const assetUrls = PRECACHE_URLS.filter((u) => !freshShellUrls.includes(u));
      await cache.addAll(assetUrls);
      await Promise.all(
        freshShellUrls.map((u) => cache.add(new Request(u, { cache: 'reload' })))
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== APP_CACHE && key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  if (url.origin === self.location.origin && url.pathname.startsWith('/.well-known/')) {
    return;
  }

  if (
    request.mode === 'navigate' &&
    url.origin === self.location.origin &&
    (url.pathname === '/privacy' || url.pathname === '/privacy.html' || url.pathname === '/gizlilik-politikasi')
  ) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(APP_CACHE).then((cache) => cache.put('./public/privacy.html', copy));
          }
          return response;
        })
        .catch(async () => (await caches.match('./public/privacy.html')) || Response.error())
    );
    return;
  }

  // HTML sayfa gezinmeleri: Önce ağ, sunucu uyanıyorsa veya çevrimdışıysa önbellekten './' veya './index.html'
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          const isRunApp = url.hostname.endsWith('.run.app');
          const isRealApp = response && response.ok && (!isRunApp || response.headers.get('X-SmartScan-App') === '1');
          if (isRealApp) {
            const copy = response.clone();
            caches.open(APP_CACHE).then((cache) => cache.put('./index.html', copy));
            return response;
          }
          const cached = (await caches.match('./index.html')) || (await caches.match('./'));
          return cached || response;
        })
        .catch(async () => {
          const cached = (await caches.match(request)) || (await caches.match('./index.html')) || (await caches.match('./'));
          return cached || Response.error();
        })
    );
    return;
  }

  // Aynı kaynaklı uygulama varlıkları & yerel kütüphaneler: CacheFirst (sw.js hariç)
  if (url.origin === self.location.origin && !url.pathname.endsWith('/sw.js')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(APP_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
    return;
  }

  // Google Fonts ve OCR dil paketleri (tessdata / jsdelivr): CacheFirst ile çevrimdışı koruma
  if (
    url.hostname.includes('fonts.googleapis.com') ||
    url.hostname.includes('fonts.gstatic.com') ||
    url.hostname.includes('cdn.jsdelivr.net') ||
    url.hostname.includes('tessdata.projectnaptha.com')
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (response && (response.ok || response.type === 'opaque')) {
              const copy = response.clone();
              caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => caches.match(request));
      })
    );
  }
});
