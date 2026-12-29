import { cumulative, type Pt, simplifyIndices } from './geo'
import { SPORTS, type Sport } from './sports'

/** A self-contained route: geometry plus which points are draggable anchors. */
export type Packed = {
  name: string
  sport: Sport
  pts: Pt[]
  anchors: number[]
  /** Coach notes, by distance (m) from the start. */
  notes?: { d: number; text: string }[]
}

export const MAX_NOTES = 50
export const NOTE_LENGTH = 160

function encodeNums(nums: number[]): string {
  let out = ''
  for (const n of nums) {
    let v = n < 0 ? -2 * n - 1 : 2 * n
    while (v >= 32) {
      out += String.fromCharCode((v % 32) + 32 + 63)
      v = Math.floor(v / 32)
    }
    out += String.fromCharCode(v + 63)
  }
  return out
}

function decodeNums(s: string): number[] {
  const out: number[] = []
  let [v, mul] = [0, 1]
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i) - 63
    v += (c % 32) * mul
    if (c >= 32) mul *= 32
    else {
      out.push(v % 2 ? -(v + 1) / 2 : v / 2)
      ;[v, mul] = [0, 1]
    }
  }
  return out
}

const pipe = async (data: Uint8Array<ArrayBuffer>, t: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Response(data).body!.pipeThrough(t)).arrayBuffer())

export async function encodeRoute(r: Packed, maxPoints = 1200, tolerance = 2): Promise<string> {
  const idx = simplifyIndices(r.pts, maxPoints, tolerance, r.anchors)
  const pts = idx.map((i) => r.pts[i])
  const hasEle = pts.every((p) => p[2] != null)
  const nums: number[] = []
  let prev = [0, 0, 0]
  for (const p of pts) {
    const q = [Math.round(p[1] * 1e5), Math.round(p[0] * 1e5), Math.round((p[2] ?? 0) * 2)]
    nums.push(q[0] - prev[0], q[1] - prev[1])
    if (hasEle) nums.push(q[2] - prev[2])
    prev = q
  }
  const at = new Map(idx.map((v, i) => [v, i]))
  const body: unknown[] = [1, r.name, r.sport, hasEle ? 1 : 0, r.anchors.map((a) => at.get(a)), encodeNums(nums)]
  // Notes travel as a share of the distance, because simplifying shortens the line a little.
  const total = cumulative(r.pts)[r.pts.length - 1]
  if (r.notes?.length) body.push(r.notes.map((n) => [Math.round((n.d / total) * 1e5), n.text]))
  const json = JSON.stringify(body)
  const bytes = await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw'))
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Links come from other people, so everything is checked before it reaches the map. */
export async function decodeRoute(code: string): Promise<Packed> {
  const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  const json = new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw')))
  const [v, name, sport, hasEle, anchors, geom, rawNotes] = JSON.parse(json)
  if (v !== 1 || typeof name !== 'string' || typeof geom !== 'string' || !Array.isArray(anchors))
    throw new Error('bad-link')
  if (!SPORTS.some((s) => s.id === sport)) throw new Error('bad-link')
  const nums = decodeNums(geom)
  const w = hasEle ? 3 : 2
  const pts: Pt[] = []
  let [lat, lng, ele] = [0, 0, 0]
  for (let i = 0; i + w <= nums.length; i += w) {
    lat += nums[i]
    lng += nums[i + 1]
    if (hasEle) ele += nums[i + 2]
    pts.push([lng / 1e5, lat / 1e5, hasEle ? ele / 2 : null])
  }
  const okPts = pts.length >= 2 && pts.every((p) => Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90)
  const okAnchors =
    anchors.length >= 2 &&
    anchors[0] === 0 &&
    anchors[anchors.length - 1] === pts.length - 1 &&
    anchors.every((a, i) => Number.isInteger(a) && (i === 0 || a > anchors[i - 1]))
  if (!okPts || !okAnchors) throw new Error('bad-link')
  const total = cumulative(pts)[pts.length - 1]
  const notes = (Array.isArray(rawNotes) ? rawNotes.slice(0, MAX_NOTES) : [])
    .filter((n) => Array.isArray(n) && Number.isFinite(n[0]) && typeof n[1] === 'string')
    .map(([share, text]) => ({
      d: (Math.max(0, Math.min(1e5, share)) / 1e5) * total,
      text: text.slice(0, NOTE_LENGTH),
    }))
  return { name: name.slice(0, 120), sport, pts, anchors, notes }
}
