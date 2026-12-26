// Registration is scoped to /offline/. Neither a request nor a response
// containing account data, checkout state or project data enters this cache.
const prefix = 'studio-offline-shell-'
const version = prefix + '__STUDIO_VERSION__'
const assets = new Set(__STUDIO_ASSETS__)
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version)
      await cache.addAll(
        [...assets].map(
          (path) => new Request(path, { cache: 'reload', credentials: 'omit', redirect: 'error' }),
        ),
      )
    })(),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== version) await caches.delete(key)
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.search ||
    !assets.has(url.pathname)
  )
    return
  event.respondWith(
    (async () => {
      const cache = await caches.open(version)
      return (await cache.match(url.pathname)) || fetch(request)
    })(),
  )
})
