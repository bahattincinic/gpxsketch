/** [longitude, latitude, elevation in metres or null when unknown] */
export type Pt = [number, number, number | null]
export type LngLat = [number, number]

const R = 6371008.8
const rad = Math.PI / 180

export function dist(a: ArrayLike<number | null>, b: ArrayLike<number | null>): number {
  const [aLng, aLat, bLng, bLat] = [a[0]!, a[1]!, b[0]!, b[1]!]
  const h =
    Math.sin(((bLat - aLat) * rad) / 2) ** 2 +
    Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(((bLng - aLng) * rad) / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function cumulative(pts: Pt[]): number[] {
  const out = pts.length ? [0] : []
  for (let i = 1; i < pts.length; i++) out.push(out[i - 1] + dist(pts[i - 1], pts[i]))
  return out
}

export function lerpPt(a: Pt, b: Pt, t: number): Pt {
  const ele = a[2] == null || b[2] == null ? (a[2] ?? b[2]) : a[2] + (b[2] - a[2]) * t
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, ele]
}

/** Point at distance d along the line. */
export function pointAt(pts: Pt[], cum: number[], d: number): Pt {
  if (d <= 0) return pts[0]
  if (d >= cum[cum.length - 1]) return pts[pts.length - 1]
  let lo = 0
  let hi = cum.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (cum[mid] <= d) lo = mid
    else hi = mid
  }
  const span = cum[hi] - cum[lo]
  return lerpPt(pts[lo], pts[hi], span ? (d - cum[lo]) / span : 0)
}

/** Straight line with a point every `step` metres, so elevation can be sampled along it. */
export function densify(a: LngLat, b: LngLat, step = 25, max = 500): Pt[] {
  const n = Math.max(1, Math.min(max, Math.ceil(dist(a, b) / step)))
  return Array.from({ length: n + 1 }, (_, i) => lerpPt([a[0], a[1], null], [b[0], b[1], null], i / n))
}

export function nearestOnLine(pts: Pt[], p: LngLat): { index: number; t: number; pt: Pt; d: number } | null {
  if (pts.length < 2) return null
  const k = Math.cos(p[1] * rad)
  let best = { index: 0, t: 0, d2: Infinity }
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = (pts[i][0] - p[0]) * k
    const ay = pts[i][1] - p[1]
    const dx = (pts[i + 1][0] - pts[i][0]) * k
    const dy = pts[i + 1][1] - pts[i][1]
    const len = dx * dx + dy * dy
    const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0
    const d2 = (ax + dx * t) ** 2 + (ay + dy * t) ** 2
    if (d2 < best.d2) best = { index: i, t, d2 }
  }
  const pt = lerpPt(pts[best.index], pts[best.index + 1], best.t)
  return { index: best.index, t: best.t, pt, d: dist(pt, p) }
}

/**
 * Douglas-Peucker, but returning how far (m) the line would shift without each point,
 * so callers can keep "the N most important points" and corners survive.
 */
export function importance(pts: Pt[]): number[] {
  const rank = new Array<number>(pts.length).fill(0)
  if (!pts.length) return rank
  rank[0] = rank[pts.length - 1] = Infinity
  const k = Math.cos(pts[0][1] * rad)
  const m = R * rad
  const xy = pts.map((p) => [p[0] * k * m, p[1] * m])
  const stack: [number, number, number][] = [[0, pts.length - 1, Infinity]]
  while (stack.length) {
    const [a, b, cap] = stack.pop()!
    if (b - a < 2) continue
    const [ax, ay] = xy[a]
    const dx = xy[b][0] - ax
    const dy = xy[b][1] - ay
    const len = dx * dx + dy * dy
    let far = -1
    let at = a + 1
    for (let i = a + 1; i < b; i++) {
      const px = xy[i][0] - ax
      const py = xy[i][1] - ay
      const t = len ? Math.max(0, Math.min(1, (px * dx + py * dy) / len)) : 0
      const d = Math.hypot(px - dx * t, py - dy * t)
      if (d > far) [far, at] = [d, i]
    }
    rank[at] = Math.min(far, cap)
    stack.push([a, at, rank[at]], [at, b, rank[at]])
  }
  return rank
}

/** Indices to keep: at most `max` points, dropping only points that matter less than `tolerance`. */
export function simplifyIndices(pts: Pt[], max: number, tolerance = 0, keep: number[] = []): number[] {
  const rank = importance(pts)
  for (const i of keep) rank[i] = Infinity
  const order = pts.map((_, i) => i).filter((i) => rank[i] >= tolerance)
  if (order.length > max) order.sort((a, b) => rank[b] - rank[a]).splice(Math.max(2, max))
  return order.sort((a, b) => a - b)
}

export function bounds(pts: ArrayLike<number | null>[]): [number, number, number, number] {
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const p of pts) {
    w = Math.min(w, p[0]!)
    e = Math.max(e, p[0]!)
    s = Math.min(s, p[1]!)
    n = Math.max(n, p[1]!)
  }
  return [w, s, e, n]
}
