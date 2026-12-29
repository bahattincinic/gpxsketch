import { cumulative, type LngLat, nearestOnLine, type Pt, simplifyIndices } from './geo'

export type Water = { id: number; at: LngLat; d: number; off: number; name: string }
const REACH = 150

/** Drinking water within a short detour of the route, from OpenStreetMap. */
export async function findWater(pts: Pt[]): Promise<Water[]> {
  const line = simplifyIndices(pts, 80, 20)
    .map((i) => `${pts[i][1].toFixed(5)},${pts[i][0].toFixed(5)}`)
    .join(',')
  const near = `node(around:${REACH},${line})`
  const query = `[out:json][timeout:25];(${near}[amenity=drinking_water];${near}[drinking_water=yes];${near}[man_made=water_tap][drinking_water!=no];);out;`
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.timeout(30000),
  })
  if (!res.ok) throw new Error(`overpass ${res.status}`)
  const { elements } = (await res.json()) as {
    elements: { id: number; lat: number; lon: number; tags?: Record<string, string> }[]
  }
  const cum = cumulative(pts)
  return elements
    .map((e): Water => {
      const hit = nearestOnLine(pts, [e.lon, e.lat])!
      const d = cum[hit.index] + (cum[hit.index + 1] - cum[hit.index]) * hit.t
      return { id: e.id, at: [e.lon, e.lat], d, off: hit.d, name: e.tags?.name ?? '' }
    })
    .filter((w) => w.off <= REACH * 1.3)
    .sort((a, b) => a.d - b.d)
}
