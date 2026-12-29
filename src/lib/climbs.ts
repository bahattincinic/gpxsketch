import type { Sample } from './profile'

export type Climb = { from: number; to: number; length: number; gain: number; grade: number; category: string | null }

/** Length (m) times average grade (%), the usual rule for cycling climb categories. */
const CATEGORIES: [number, string][] = [
  [80000, 'HC'],
  [64000, '1'],
  [32000, '2'],
  [16000, '3'],
  [8000, '4'],
]

export function findClimbs(samples: Sample[], bike: boolean): Climb[] {
  const rule = bike ? { gain: 25, length: 400, flat: 1000 } : { gain: 15, length: 200, flat: 500 }
  const out: Climb[] = []
  const close = (a: number, b: number) => {
    // Cut the gentle run-in, so the climb starts where the work starts.
    while (a < b) {
      let k = a
      while (k < b && samples[k].d - samples[a].d < 200) k++
      const run = samples[k].d - samples[a].d
      if (run > 0 && ((samples[k].ele - samples[a].ele) / run) * 100 >= 2) break
      a++
    }
    const length = samples[b].d - samples[a].d
    const gain = samples[b].ele - samples[a].ele
    const grade = length ? (gain / length) * 100 : 0
    if (gain < rule.gain || length < rule.length || grade < 3) return
    const category = bike ? (CATEGORIES.find(([min]) => length * grade >= min)?.[1] ?? null) : null
    out.push({ from: samples[a].d, to: samples[b].d, length, gain, grade, category })
  }
  let low = 0
  let high = 0
  for (let i = 1; i < samples.length; i++) {
    const { ele, d } = samples[i]
    if (ele > samples[high].ele) {
      high = i
      continue
    }
    const gained = samples[high].ele - samples[low].ele
    const over = samples[high].ele - ele > Math.max(10, gained * 0.2) || d - samples[high].d > rule.flat
    if (ele <= samples[low].ele || over) {
      if (high > low) close(low, high)
      low = high = i
    }
  }
  if (high > low) close(low, high)
  return out
}
