import { cumulative, type Pt, pointAt } from './geo'

const CACHE = 'gpxsketch-map'
const OFM = 'https://tiles.openfreemap.org'
const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium'
// OpenFreeMap's terms for offline use: 3,000 tiles, 50 MB, 4 requests at a time.
export const MAX_TILES = 3000
const MAX_BYTES = 50 * 1024 * 1024
const PARALLEL = 4

export type Tile = { kind: 'map' | 'dem'; z: number; x: number; y: number }

const tileAt = (lng: number, lat: number, z: number): [number, number] => {
  const n = 2 ** z
  const s = Math.sin((lat * Math.PI) / 180)
  return [Math.floor(((lng + 180) / 360) * n), Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n)]
}

/** Every tile within about a kilometre of the route, at all zooms the map uses. */
export function tilesFor(pts: Pt[], reach = 1000): Tile[] {
  const cum = cumulative(pts)
  const total = cum[cum.length - 1]
  const n = Math.max(1, Math.ceil(total / 400))
  const found = new Map<string, Tile>()
  for (let i = 0; i <= n; i++) {
    const [lng, lat] = pointAt(pts, cum, (total * i) / n)
    const dy = reach / 111195
    const dx = dy / Math.cos((lat * Math.PI) / 180)
    for (let z = 0; z <= 14; z++) {
      const [x0, y0] = tileAt(lng - dx, lat + dy, z)
      const [x1, y1] = tileAt(lng + dx, lat - dy, z)
      for (let x = x0; x <= x1; x++)
        for (let y = y0; y <= y1; y++) {
          found.set(`m${z}/${x}/${y}`, { kind: 'map', z, x, y })
          if (z >= 7 && z <= 13) found.set(`d${z}/${x}/${y}`, { kind: 'dem', z, x, y })
        }
    }
  }
  // A contour tile is only drawn when all eight elevation tiles around it are there too.
  for (const { kind, z, x, y } of [...found.values()]) {
    if (kind !== 'dem' || z < 9) continue
    for (let nx = x - 1; nx <= x + 1; nx++)
      for (let ny = y - 1; ny <= y + 1; ny++) found.set(`d${z}/${nx}/${ny}`, { kind, z, x: nx, y: ny })
  }
  return [...found.values()].sort((a, b) => a.z - b.z)
}

/** Saved without the weekly data version, so tiles of routes saved months apart still fit. Keep in step with sw.js. */
const key = (t: Tile) =>
  t.kind === 'map' ? `${OFM}/planet/${t.z}/${t.x}/${t.y}.pbf` : `${DEM}/${t.z}/${t.x}/${t.y}.png`

const FONTS = ['Noto Sans Regular', 'Noto Sans Bold', 'Noto Sans Italic']
const RANGES = ['0-255', '256-511', '8192-8447', '9472-9727']

export class TooBig extends Error {}

/** Downloads the map around a route. Returns its size in bytes. */
export async function saveMap(pts: Pt[], onProgress: (share: number) => void, signal: AbortSignal): Promise<number> {
  const tiles = tilesFor(pts)
  if (tiles.length > MAX_TILES) throw new TooBig()
  const cache = await caches.open(CACHE)
  const info = await fetch(`${OFM}/planet`, { signal })
  if (!info.ok) throw new Error('map info')
  await cache.put(`${OFM}/planet`, info.clone())
  const template = ((await info.json()) as { tiles: string[] }).tiles[0]

  const jobs = [
    ...FONTS.flatMap((f) => RANGES.map((r) => `${OFM}/fonts/${encodeURIComponent(f)}/${r}.pbf`)).map((u) => [u, u]),
    ...tiles.map((t) => [
      t.kind === 'dem'
        ? key(t)
        : template.replace('{z}', String(t.z)).replace('{x}', String(t.x)).replace('{y}', String(t.y)),
      key(t),
    ]),
  ]
  let next = 0
  let done = 0
  let bytes = 0
  const work = async () => {
    while (next < jobs.length) {
      const [url, store] = jobs[next++]
      const old = await cache.match(store)
      let body = old && (await old.blob())
      if (!body) {
        const res = await fetch(url, { signal })
        // Empty sea has no tile; that is an answer, not a failure.
        if (!res.ok && res.status !== 404) throw new Error(`tile ${res.status}`)
        body = res.ok ? await res.blob() : new Blob([])
        if (res.ok) await cache.put(store, new Response(body, { headers: { 'content-type': body.type } }))
      }
      bytes += body.size
      if (bytes > MAX_BYTES) throw new TooBig()
      onProgress(++done / jobs.length)
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, work))
  return bytes
}

/** Removes a route's map, keeping tiles that other saved routes still need. */
export async function dropMap(pts: Pt[], others: Pt[][]): Promise<void> {
  const keep = new Set(others.flatMap((o) => tilesFor(o).map(key)))
  const cache = await caches.open(CACHE)
  await Promise.all(
    tilesFor(pts)
      .map(key)
      .filter((k) => !keep.has(k))
      .map((k) => cache.delete(k)),
  )
}
