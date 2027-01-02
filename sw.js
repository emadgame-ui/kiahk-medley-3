const CACHE_NAME = 'kiahk-alhan-v17';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './data/hymns_data.js',
  './data/khoulagy_data.js',
  './data/lame.min.js',
  './images/logo-church.jpg',
  './images/logo-choir.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

async function serveRangeFromCache(req) {
  const cached = await caches.match(req.url, { ignoreVary: true }) || await caches.match(encodeURI(decodeURI(req.url)), { ignoreVary: true });
  if (!cached) {
    return fetch(req);
  }
  const rangeHeader = req.headers.get('range') || '';
  const m = /bytes=(\d+)-(\d*)/i.exec(rangeHeader);
  if (!m) return cached;

  const buf = await cached.arrayBuffer();
  const total = buf.byteLength;
  const start = Math.min(total - 1, Math.max(0, parseInt(m[1], 10)));
  const end = m[2] ? Math.min(total - 1, parseInt(m[2], 10)) : total - 1;
  const sliced = buf.slice(start, end + 1);

  return new Response(sliced, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': cached.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(sliced.byteLength)
    }
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (req.headers.has('range')) {
    event.respondWith(serveRangeFromCache(req));
    return;
  }

  const isAppShell = req.mode === 'navigate' || /\.(html|js|webmanifest)(\?.*)?$/i.test(url.pathname) || url.pathname.endsWith('/');
  if (isAppShell) {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).then((resp) => {
        if (resp && resp.status === 200) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return resp;
      }).catch(() => caches.match(req, { ignoreVary: true }))
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreVary: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((resp) => {
        if (resp && resp.status === 200) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return resp;
      }).catch(() => caches.match(req.url, { ignoreVary: true }));
    })
  );
});
