import { withElevation } from './elevation'
import { cumulative, dist, type LngLat, nearestOnLine, type Pt, pointAt } from './geo'
import { via } from './router'
import type { Sport } from './sports'

export type Loop = { pts: Pt[]; metres: number }

/** True when the line from `k` to the end of `pts` only goes out and back along one straight piece. */
function doublesBack(pts: Pt[], k: number): boolean {
  const between = pts.slice(k + 1)
  const far = between.reduce((m, p) => (dist(pts[k], p) > dist(pts[k], m) ? p : m))
  return between.every((p) => nearestOnLine([pts[k], far], [p[0], p[1]])!.d < 5)
}

/**
 * Removes dead-end spurs: anywhere the line goes out and comes straight back over itself.
 * The way back may have a point more or less than the way out, so a few points are compared.
 */
export function trimSpurs(pts: Pt[]): Pt[] {
  const out: Pt[] = []
  for (const p of pts) {
    if (out.length && dist(out[out.length - 1], p) < 0.5) continue
    let back = -1
    for (let k = out.length - 2; k >= Math.max(0, out.length - 6); k--)
      if (dist(out[k], p) < 3 && doublesBack(out, k)) back = k
    if (back >= 0) out.length = back + 1
    else out.push(p)
  }
  return out
}

/** Share of the route (0 to 1) that runs over ground it already covered. */
export function overlap(pts: Pt[]): number {
  const cum = cumulative(pts)
  const total = cum[cum.length - 1]
  const n = Math.max(1, Math.round(total / 25))
  const k = Math.cos((pts[0][1] * Math.PI) / 180)
  const seen = new Map<string, number>()
  let again = 0
  for (let i = 0; i <= n; i++) {
    const d = (total * i) / n
    const p = pointAt(pts, cum, d)
    const cell = `${Math.round((p[0] * k * 111195) / 30)}:${Math.round((p[1] * 111195) / 30)}`
    const first = seen.get(cell)
    if (first == null) seen.set(cell, d)
    else if (d - first > 200) again++
  }
  return again / (n + 1)
}

const offset = (p: LngLat, metres: number, bearing: number): LngLat => {
  const b = (bearing * Math.PI) / 180
  const lat = p[1] + (metres * Math.cos(b)) / 111195
  return [p[0] + (metres * Math.sin(b)) / (111195 * Math.cos((p[1] * Math.PI) / 180)), lat]
}

/** One loop heading out in a direction, resized until the routed distance fits. */
async function loopTowards(sport: Sport, start: LngLat, metres: number, bearing: number, stopped: () => boolean) {
  let best: Loop | null = null
  // Real paths wind, so begin with a circle shorter than the target.
  let radius = (metres / (2 * Math.PI)) * 0.8
  for (let round = 0; round < 3 && !stopped(); round++) {
    const centre = offset(start, radius, bearing)
    const ring = [90, 180, 270].map((a) => offset(centre, radius, bearing + 180 + a))
    const pts = trimSpurs(await via(sport, [start, ...ring, start]))
    const got = pts.length > 2 ? cumulative(pts)[pts.length - 1] : 0
    if (got && (!best || Math.abs(got - metres) < Math.abs(best.metres - metres))) best = { pts, metres: got }
    if (Math.abs(got - metres) / metres < 0.05) break
    radius *= Math.max(0.5, Math.min(1.8, metres / Math.max(got, metres / 4)))
  }
  if (!best || Math.abs(best.metres - metres) / metres > 0.2 || overlap(best.pts) > 0.4) return null
  return best
}

/** Finds up to three loops in different directions, reporting each as soon as it is ready. */
export async function suggestLoops(
  sport: Sport,
  start: LngLat,
  metres: number,
  turn: number,
  onLoop: (l: Loop) => void,
  stopped: () => boolean = () => false,
): Promise<number> {
  let found = 0
  // Five directions are tried because the sea or a motorway can rule some of them out.
  for (let i = 0; i < 5 && found < 3 && !stopped(); i++) {
    try {
      const loop = await loopTowards(sport, start, metres, turn + i * 144, stopped)
      if (!loop || stopped()) continue
      onLoop({ ...loop, pts: await withElevation(loop.pts) })
      found++
    } catch {
      // This direction has no way through; try the next one.
    }
  }
  return found
}
