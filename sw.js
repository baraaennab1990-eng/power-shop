/* الخروبة — Service Worker: يعمل بدون إنترنت بعد أول تحميل */
const CACHE_NAME = 'kharouba-v18';
// يشمل النسختين: index.html (نشر ويب) و power.html (نسخة اليو إس بي) — المفقود لا يُفشل التثبيت
const APP_SHELL = ['./', './index.html', './power.html', './manifest.webmanifest', './sw.js'];

// المكتبات المحلية (كلها داخل مجلد lib — لا حاجة للإنترنت بعد التنزيل)
const CDN_ASSETS = [
  './lib/tailwind.js',
  './lib/fontawesome/css/all.min.css',
  './lib/fonts/google-fonts.css',
  './lib/html5-qrcode.min.js',
  './lib/chart.umd.min.js',
  './lib/JsBarcode.all.min.js',
  './lib/xlsx.full.min.js',
  './lib/firebase/firebase-app-compat.js',
  './lib/firebase/firebase-auth-compat.js',
  './lib/firebase/firebase-firestore-compat.js',
  './lib/icon.png',
  './lib/fontawesome/webfonts/fa-solid-900.woff2',
  './lib/fontawesome/webfonts/fa-regular-400.woff2',
  './lib/fontawesome/webfonts/fa-brands-400.woff2'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.allSettled(APP_SHELL.map(u => cache.add(u))))
      .then(() => Promise.allSettled(CDN_ASSETS.map(url =>
        caches.open(CACHE_NAME).then(c => c.add(new Request(url, { mode: 'no-cors' })))
      )))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('message', event => {
  // زر «تحديث الآن» من التطبيق: يطلب تنفيذ التحديث فورًا
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  const cacheFirst = () => caches.match(req).then(cached => {
    if (cached) {
      // Stale-while-revalidate: serve cache now, refresh in background
      fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
        }
      }).catch(() => {});
      return cached;
    }
    return fetch(req).then(res => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
        return res;
      }
      // Server answered with an error (4xx/5xx/502) and nothing is cached
      return res;
    }).catch(() => new Response('', { status: 504, statusText: 'Offline' }));
  });

  // Navigations: network first, fall back to cached app shell
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (!res || !res.ok) throw new Error('bad navigation response: ' + (res && res.status));
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put('./power.html', copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('./index.html')
          .then(r => r || caches.match('./power.html'))
          .then(r => r || caches.match('./')))
    );
    return;
  }

  // Everything else (CDN + local): cache first, refresh in background
  event.respondWith(cacheFirst());
});
