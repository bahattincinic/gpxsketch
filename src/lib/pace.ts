import type { Profile } from './profile'
import type { Sport } from './sports'

/** Flat-ground effort: seconds per km (run, trail), km/h (bikes) or seconds per 100 m (swim). */
export const PACE: Record<
  Sport,
  { unit: 'km' | 'kmh' | '100m'; start: number; step: number; min: number; max: number }
> = {
  run: { unit: 'km', start: 345, step: 5, min: 150, max: 900 },
  trail: { unit: 'km', start: 405, step: 5, min: 180, max: 1200 },
  road: { unit: 'kmh', start: 27, step: 1, min: 10, max: 55 },
  gravel: { unit: 'kmh', start: 22, step: 1, min: 8, max: 45 },
  mtb: { unit: 'kmh', start: 17, step: 1, min: 6, max: 40 },
  swim: { unit: '100m', start: 125, step: 5, min: 55, max: 300 },
}

/**
 * How much slower a runner goes for the same effort. Energy cost of running on a slope is from
 * Minetti et al. (2002); the gain downhill is capped because nobody runs as fast as that curve promises.
 */
export function runFactor(gradePercent: number): number {
  const i = Math.max(-0.45, Math.min(0.45, gradePercent / 100))
  const cost = 155.4 * i ** 5 - 30.4 * i ** 4 - 43.3 * i ** 3 + 46.3 * i ** 2 + 19.5 * i + 3.6
  return Math.max(0.88, cost / 3.6)
}

const BIKE = {
  road: { crr: 0.005, cda: 0.34, top: 55 },
  gravel: { crr: 0.01, cda: 0.4, top: 42 },
  mtb: { crr: 0.016, cda: 0.45, top: 32 },
}
const MASS = 83 // rider, bike and kit

/** Speed (m/s) on a slope at the power that gives `flat` km/h on level ground. */
export function bikeSpeed(sport: 'road' | 'gravel' | 'mtb', flat: number, gradePercent: number): number {
  const { crr, cda, top } = BIKE[sport]
  const slope = gradePercent / 100
  const power = (v: number, g: number) => (MASS * 9.81 * (crr + g) + 0.6 * cda * v * v) * v
  const target = power(flat / 3.6, 0)
  let lo = 1.1 // below this you are walking the bike
  let hi = Math.max(top, flat) / 3.6
  if (power(lo, slope) >= target) return lo
  if (power(hi, slope) <= target) return hi
  for (let k = 0; k < 30; k++) {
    const mid = (lo + hi) / 2
    if (power(mid, slope) > target) hi = mid
    else lo = mid
  }
  return lo
}

/** Speed in m/s at a given slope. */
export function speedAt(sport: Sport, pace: number, grade: number): number {
  if (sport === 'swim') return 100 / pace
  if (sport === 'run' || sport === 'trail') return 1000 / (pace * runFactor(grade))
  return bikeSpeed(sport, pace, grade)
}

/** Seconds from the start at each profile sample, or a single total when there is no elevation. */
export function timeline(profile: Profile, sport: Sport, pace: number): { at: number[]; total: number } {
  const { samples } = profile
  if (sport === 'swim' || samples.length < 2) return { at: [], total: profile.total / speedAt(sport, pace, 0) }
  const at = [0]
  for (let i = 1; i < samples.length; i++) {
    const grade = (samples[i - 1].grade + samples[i].grade) / 2
    at.push(at[i - 1] + (samples[i].d - samples[i - 1].d) / speedAt(sport, pace, grade))
  }
  return { at, total: at[at.length - 1] }
}

export const clock = (s: number) => {
  const v = Math.round(s)
  const [h, m, sec] = [Math.floor(v / 3600), Math.floor(v / 60) % 60, v % 60]
  const two = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`
}

/** A speed shown the way athletes of that sport read it. */
export const showPace = (sport: Sport, metresPerSecond: number) => {
  const { unit } = PACE[sport]
  if (unit === 'kmh') return `${Math.round(metresPerSecond * 3.6)} km/h`
  return unit === 'km' ? `${clock(1000 / metresPerSecond)} /km` : `${clock(100 / metresPerSecond)} /100m`
}
