// Без интернета сайт должен открываться, а не показывать ошибку браузера.
// Кешируются только файлы самого сайта. Ответы API хранит src/api/cache.js.
const CACHE = 'trip-shell-v1'

async function saveShell() {
  const cache = await caches.open(CACHE)
  const res = await fetch('/', { cache: 'no-cache' })
  const html = await res.clone().text()
  await cache.put('/', res)
  const files = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1])
  await cache.addAll(files)
  const keep = new Set(['/', ...files])
  for (const req of await cache.keys()) if (!keep.has(new URL(req.url).pathname)) await cache.delete(req)
}

self.addEventListener('install', (e) => e.waitUntil(saveShell().then(() => self.skipWaiting())))
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  if (e.request.mode === 'navigate') {
    // сначала сеть (свежая версия сайта), без сети — сохранённая страница
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          e.waitUntil(saveShell().catch(() => {}))
          return res
        })
        .catch(() => caches.match('/', { ignoreVary: true })),
    )
  } else {
    // ignoreVary: скрипты запрашиваются с заголовком Origin, а сохранены без него — иначе при «Vary: Origin» не найдутся
    e.respondWith(caches.match(e.request, { ignoreVary: true }).then((hit) => hit ?? fetch(e.request)))
  }
})
