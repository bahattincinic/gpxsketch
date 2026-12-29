import { withElevation } from './elevation'
import type { LngLat, Pt } from './geo'
import { SPORTS, type Sport } from './sports'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Both routers are free community servers: never send more than two requests at once.
let active = 0
const queue: (() => void)[] = []
async function slot<T>(job: () => Promise<T>): Promise<T> {
  if (active >= 2) await new Promise<void>((r) => queue.push(r))
  active++
  try {
    return await job()
  } finally {
    active--
    queue.shift()?.()
  }
}

async function brouter(profile: string, a: LngLat, b: LngLat): Promise<Pt[]> {
  const ll = [a, b].map((p) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`).join('|')
  const url = `https://brouter.de/brouter?lonlats=${ll}&profile=${profile}&alternativeidx=0&format=geojson`
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(await res.text())
  const line = (await res.json()).features[0].geometry.coordinates as number[][]
  return line.map((c): Pt => [c[0], c[1], c[2] ?? null])
}

export function decodePolyline6(s: string): Pt[] {
  const out: Pt[] = []
  let [i, lat, lng] = [0, 0, 0]
  const next = () => {
    let [v, shift, c] = [0, 0, 0]
    do {
      c = s.charCodeAt(i++) - 63
      v |= (c & 31) << shift
      shift += 5
    } while (c >= 32)
    return v & 1 ? ~(v >> 1) : v >> 1
  }
  while (i < s.length) {
    lat += next()
    lng += next()
    out.push([lng / 1e6, lat / 1e6, null])
  }
  return out
}

async function valhalla(costing: string, a: LngLat, b: LngLat): Promise<Pt[]> {
  const json = JSON.stringify({
    locations: [a, b].map(([lon, lat]) => ({ lon, lat })),
    costing,
    directions_type: 'none',
  })
  const res = await fetch(`https://valhalla1.openstreetmap.de/route?json=${encodeURIComponent(json)}`, {
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) throw new Error(await res.text())
  return decodePolyline6((await res.json()).trip.legs[0].shape)
}

export function route(sport: Sport, a: LngLat, b: LngLat): Promise<Pt[]> {
  const def = SPORTS.find((s) => s.id === sport)!
  const br = () => brouter(def.brouter!, a, b)
  const va = () => valhalla(def.valhalla!, a, b)
  // The main router gets a second chance (BRouter drops requests when busy) before we switch.
  const tries = def.first === 'brouter' ? [br, br, va] : [va, va, br]
  return slot(async () => {
    let last: unknown
    for (const [i, attempt] of tries.entries()) {
      try {
        const pts = await attempt()
        if (pts.length >= 2) return await withElevation(pts)
        last = new Error('empty route')
      } catch (e) {
        last = e
      }
      if (i === 0) await wait(900)
    }
    throw last
  })
}
