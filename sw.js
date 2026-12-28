const APP_CACHE = 'smartscan-app-v92';
const RUNTIME_CACHE = 'smartscan-runtime-v1';

const PRECACHE_URLS = [
  './',
  './index.html',
  './public/recent.js?v=1',
  './public/recent.css?v=1',
  './public/scan-filters.js?v=3',
  './public/modes.js?v=3',
  './public/neural.js?v=1',
  './public/neural-worker.js?v=1',
  './public/cv-camera.js?v=1',
  './public/cv-worker.js?v=1',
  './public/quality.js?v=1',
  './public/modes.css?v=1',
  './public/vendor/zxing-0.21.3.min.js',
  './public/vendor/pptx-browser.js',
  './public/presentation.js?v=84',
  './public/gemini.js?v=5',
  './public/page-transfer.js?v=1',
  './public/book-scan.js?v=3',
  './public/dialogs.css?v=1',
  './public/studio-edit.js?v=2',
  './public/scan-tools.js',
  './public/document-assistant.js',
  './manifest.json',
  './firebase-applet-config.json',
  './public/privacy.html',
  './public/pdf-text-editor.js?v=50',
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
  './public/vendor/pdf-lib.min.js',
  './public/vendor/fontkit.umd.min.js',
  './public/vendor/mammoth.browser.min.js',
  './public/vendor/jszip.min.js',
  './public/vendor/tesseract.min.js',
  './public/vendor/tesseract-worker.min.js',
  './public/vendor/tesseract-core-lstm.wasm.js',
  './public/vendor/tur.traineddata.gz',
  './public/vendor/firebase-sdk.js',
  './public/fonts/NotoSans-Regular.ttf',
  './public/fonts/NotoSans-Bold.ttf',
  './public/fonts/LiberationSans-Regular.ttf',
  './public/fonts/LiberationSans-Bold.ttf',
  './public/fonts/LiberationSans-Italic.ttf',
  './public/fonts/LiberationSans-BoldItalic.ttf',
  './public/fonts/LiberationSansNarrow-Regular.ttf',
  './public/fonts/LiberationSansNarrow-Bold.ttf',
  './public/fonts/LiberationSansNarrow-Italic.ttf',
  './public/fonts/LiberationSansNarrow-BoldItalic.ttf',
  './public/fonts/LiberationSerif-Regular.ttf',
  './public/fonts/LiberationSerif-Bold.ttf',
  './public/fonts/LiberationSerif-Italic.ttf',
  './public/fonts/LiberationSerif-BoldItalic.ttf',
  './public/fonts/LiberationMono-Regular.ttf',
  './public/fonts/LiberationMono-Bold.ttf',
  './public/fonts/LiberationMono-Italic.ttf',
  './public/fonts/LiberationMono-BoldItalic.ttf'
];

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then(async (cache) => {
      const freshShellUrls = ['./', './index.html', './manifest.json', './public/pdf-text-editor.js?v=50'];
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

function openShareTargetDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('smartscan-share-target-db', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('pendingShares')) {
        db.createObjectStore('pendingShares', { keyPath: 'id', autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function storePendingShareFiles(files, metaText) {
  const db = await openShareTargetDb();
  const tx = db.transaction('pendingShares', 'readwrite');
  const store = tx.objectStore('pendingShares');
  for (const file of files) {
    store.add({
      kind: 'file',
      name: file.name || `Paylasilan_${Date.now()}`,
      type: file.type || 'application/octet-stream',
      blob: file
    });
  }
  if (files.length === 0 && metaText) {
    const textBlob = new Blob([metaText], { type: 'text/plain;charset=utf-8' });
    store.add({
      kind: 'file',
      name: `Paylasilan_Metin_${Date.now()}.txt`,
      type: 'text/plain',
      blob: textBlob
    });
  }
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  if (request.method === 'POST' && url.origin === self.location.origin && url.pathname.endsWith('/share-target')) {
    event.respondWith((async () => {
      try {
        const formData = await request.formData();
        const rawFiles = formData.getAll('files').filter((f) => f && typeof f === 'object' && typeof f.arrayBuffer === 'function' && f.size > 0);
        const title = String(formData.get('title') || '').trim();
        const text = String(formData.get('text') || '').trim();
        const sharedUrl = String(formData.get('url') || '').trim();
        const combinedText = [title, text, sharedUrl].filter(Boolean).join('\n\n');
        await storePendingShareFiles(rawFiles, combinedText);
      } catch (_) {}
      return Response.redirect('./?sharedImport=1', 303);
    })());
    return;
  }

  if (request.method !== 'GET') return;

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

  // PDF Metin Düzenleyici: Önce ağ (güncel kod hemen yansısın), çevrimdışıysa önbellekten
  if (url.origin === self.location.origin && url.pathname.endsWith('/pdf-text-editor.js')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(APP_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || (await caches.match('./public/pdf-text-editor.js?v=50')) || Response.error())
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

self.addEventListener('notificationclick', event => {
  if (event.notification.data?.type !== 'inbox') return;
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const app = windows.find(client => client.url.startsWith(self.registration.scope));
    if (app) return app.focus();
    return self.clients.openWindow(self.registration.scope);
  })());
});
