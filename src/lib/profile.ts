import { cumulative, type Pt, pointAt } from './geo'

export type Sample = { d: number; ele: number; grade: number; lng: number; lat: number }
export type Profile = {
  total: number
  /** Empty when the route has no usable elevation. */
  samples: Sample[]
  gain: number
  loss: number
  min: number
  max: number
  maxGrade: number
}

export const GRADES = [
  { upTo: -3, color: '#4fb3ff', label: '↓' },
  { upTo: 3, color: '#5fe3a1', label: '0' },
  { upTo: 6, color: '#ffd23f', label: '3%' },
  { upTo: 10, color: '#ff8a3d', label: '6%' },
  { upTo: 15, color: '#f2424f', label: '10%' },
  { upTo: Infinity, color: '#d13b9a', label: '15%+' },
]
export const gradeColor = (g: number) => GRADES.find((c) => g < c.upTo)!.color
export const WATER = '#3fd0e0'

/** Climb below this is treated as elevation noise, not effort. */
const NOISE = 3

export function buildProfile(pts: Pt[]): Profile {
  const cum = cumulative(pts)
  const total = cum[cum.length - 1] ?? 0
  const empty: Profile = { total, samples: [], gain: 0, loss: 0, min: 0, max: 0, maxGrade: 0 }
  if (pts.length < 2 || total < 1 || pts.some((p) => p[2] == null)) return empty

  const n = Math.max(2, Math.min(800, Math.ceil(total / 20)))
  const step = total / n
  const raw = Array.from({ length: n + 1 }, (_, i) => pointAt(pts, cum, i * step))
  const mean = (i: number, w: number) => {
    // Symmetric window, shrinking at the ends, so start and finish heights stay put.
    const r = Math.min(w, i, n - i)
    let s = 0
    for (let j = i - r; j <= i + r; j++) s += raw[j][2]!
    return s / (2 * r + 1)
  }
  const ele = raw.map((_, i) => mean(i, Math.round(40 / step)))
  const g = Math.max(1, Math.round(50 / step))
  const samples = raw.map((p, i): Sample => {
    const a = Math.max(0, i - g)
    const b = Math.min(n, i + g)
    return { d: i * step, ele: ele[i], grade: ((ele[b] - ele[a]) / ((b - a) * step)) * 100, lng: p[0], lat: p[1] }
  })

  let [gain, loss, ref] = [0, 0, ele[0]]
  for (const e of ele) {
    if (e - ref >= NOISE) {
      gain += e - ref
      ref = e
    } else if (ref - e >= NOISE) {
      loss += ref - e
      ref = e
    }
  }
  return {
    total,
    samples,
    gain,
    loss,
    min: Math.min(...ele),
    max: Math.max(...ele),
    maxGrade: Math.max(...samples.map((s) => s.grade)),
  }
}
