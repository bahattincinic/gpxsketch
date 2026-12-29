import { cumulative, dist, type LngLat, lerpPt, nearestOnLine, type Pt } from './geo'

/** Pinned to a place, plus the distance it was set at, which tells passes apart when a route repeats itself. */
export type Note = { id: string; at: LngLat; d: number; text: string }

/** Where each note falls on the route as it is now, in riding order. */
export function placeNotes(notes: Note[], pts: Pt[]): Note[] {
  if (pts.length < 2) return []
  const cum = cumulative(pts)
  return notes
    .map((n) => {
      const nearest = nearestOnLine(pts, n.at)!.d
      let d = n.d
      let gap = Infinity
      for (let i = 0; i < pts.length - 1; i++) {
        const hit = nearestOnLine([pts[i], pts[i + 1]], n.at)!
        if (hit.d > nearest + 15) continue
        const here = cum[i] + dist(pts[i], lerpPt(pts[i], pts[i + 1], hit.t))
        if (Math.abs(here - n.d) < gap) [gap, d] = [Math.abs(here - n.d), here]
      }
      return { ...n, d }
    })
    .sort((a, b) => a.d - b.d)
}
