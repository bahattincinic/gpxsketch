// Service worker. vite.config.ts fills in the two placeholders at build time.
const VERSION = '__VERSION__'
const FILES = __FILES__
const APP = `gpxsketch-app-${VERSION}`
const MAP = 'gpxsketch-map' // filled by src/lib/offline.ts; survives app updates

const root = new URL('./', self.location.href).href

self.addEventListener('install', (e) => {
  // A new version waits until the user agrees to reload, so nobody loses a page mid-drawing.
  e.waitUntil(caches.open(APP).then((c) => c.addAll(FILES.map((f) => new Request(root + f, { cache: 'reload' })))))
})

self.addEventListener('activate', (e) => {
  // The origin is shared with the owner's other GitHub Pages sites: only touch our own caches.
  const stale = (k) => k.startsWith('gpxsketch-app-') && k !== APP
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter(stale).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (e) => {
  if (e.data === 'update') self.skipWaiting()
})

/** Tile addresses carry a weekly data version; saved tiles are filed without it. Keep in step with offline.ts. */
const tileKey = (url) => url.replace(/\/planet\/[^/]+\/(\d+\/\d+\/\d+\.pbf)$/, '/planet/$1')

const saved = async (key) => (await caches.open(MAP)).match(key, { ignoreVary: true })

async function savedFirst(request) {
  return (await saved(tileKey(request.url))) ?? fetch(request)
}

async function fontFirst(request) {
  const hit = await saved(request.url)
  if (hit) return hit
  const res = await fetch(request)
  if (res.ok) {
    const copy = res.clone()
    caches.open(MAP).then((c) => c.put(request.url, copy))
  }
  return res
}

async function freshFirst(request) {
  try {
    const res = await fetch(request, { signal: AbortSignal.timeout(5000) })
    if (res.ok) return res
  } catch {
    // Offline or too slow: use the saved copy.
  }
  return (await saved(request.url)) ?? fetch(request)
}

self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (request.mode === 'navigate' && request.url.startsWith(root)) {
    e.respondWith(
      caches.match(`${root}index.html`, { cacheName: APP, ignoreVary: true }).then((r) => r ?? fetch(request)),
    )
  } else if (request.url.startsWith(root)) {
    e.respondWith(
      caches.match(request, { cacheName: APP, ignoreSearch: true, ignoreVary: true }).then((r) => r ?? fetch(request)),
    )
  } else if (url.host === 'tiles.openfreemap.org') {
    if (url.pathname === '/planet') e.respondWith(freshFirst(request))
    else if (url.pathname.startsWith('/planet/')) e.respondWith(savedFirst(request))
    else if (url.pathname.startsWith('/fonts/')) e.respondWith(fontFirst(request))
  } else if (url.pathname.startsWith('/elevation-tiles-prod/terrarium/')) {
    e.respondWith(savedFirst(request))
  }
})
