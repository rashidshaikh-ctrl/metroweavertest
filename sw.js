// Network first, so updates show up straight away; the saved copy is used only when offline.
const CACHE = 'metroweaver-v14';
const FILES = ['./', 'index.html', 'css/style.css', 'data/city-data.json', 'manifest.webmanifest', 'icons/app-192-v2.png', 'icons/app-512-v2.png', 'icons/app-maskable-512-v2.png', 'icons/favicon.png', 'icons/apple-180-v2.png',
  'logos/nav-light.png', 'logos/nav-dark.png', 'logos/loading.png', 'fonts/poppins-latin-500-normal.woff2', 'fonts/poppins-latin-700-normal.woff2',
  ...['app', 'cloud', 'cloud-config', 'designer', 'graph', 'install', 'map', 'metrics', 'worker'].map(n => `js/${n}.js`)];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('metroweaver-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // online storage is never cached
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return res;
  }).catch(async () => (await caches.match(e.request, { cacheName: CACHE, ignoreSearch: true })) || Response.error()));
});
