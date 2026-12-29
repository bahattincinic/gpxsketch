// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { findClimbs } from './climbs'
import { cumulative, dist, type LngLat, type Pt } from './geo'
import { parseGpx, toGpx } from './gpx'
import { overlap, suggestLoops, trimSpurs } from './loops'
import { placeNotes } from './notes'
import { bikeSpeed, clock, runFactor, showPace, timeline } from './pace'
import { buildProfile } from './profile'
import { decodeRoute, encodeRoute } from './share'

const net = vi.hoisted(() => ({ via: vi.fn() }))
vi.mock('./router', () => ({ via: net.via }))
vi.mock('./elevation', () => ({ withElevation: async (p: Pt[]) => p }))

const M = 1 / 111195
const hill = (n: number, ele: (d: number) => number): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => [30, i * 10 * M, ele(i * 10)])

describe('pace', () => {
  it('keeps flat pace on the flat', () => {
    expect(runFactor(0)).toBe(1)
    expect(bikeSpeed('road', 30, 0) * 3.6).toBeCloseTo(30, 1)
    expect(timeline(buildProfile(hill(500, () => 100)), 'run', 300).total).toBeCloseTo(1500, 0)
  })
  it('slows uphill and speeds up only modestly downhill', () => {
    expect(runFactor(10)).toBeGreaterThan(1.5)
    expect(runFactor(10)).toBeLessThan(1.8)
    expect(runFactor(-10)).toBe(0.88)
    expect(runFactor(-40)).toBeGreaterThan(1)
  })
  it('gives believable cycling speeds', () => {
    expect(bikeSpeed('road', 30, 8) * 3.6).toBeGreaterThan(7)
    expect(bikeSpeed('road', 30, 8) * 3.6).toBeLessThan(13)
    expect(bikeSpeed('road', 30, -8) * 3.6).toBeLessThanOrEqual(55)
  })
  it('works without elevation and for swimming', () => {
    const flat = buildProfile([
      [30, 0, null],
      [30, 1500 * M, null],
    ])
    expect(timeline(flat, 'swim', 120).total).toBeCloseTo(1800, 0)
  })
  it('formats like a watch', () => {
    expect(clock(3725)).toBe('1:02:05')
    expect(clock(359.7)).toBe('6:00')
    expect(showPace('run', 1000 / 330)).toBe('5:30 /km')
    expect(showPace('road', 30 / 3.6)).toBe('30 km/h')
  })
})

describe('climbs', () => {
  const climbs = (n: number, ele: (d: number) => number, bike = false) =>
    findClimbs(buildProfile(hill(n, ele)).samples, bike)
  it('finds one climb and skips the flat before it', () => {
    const [c, ...rest] = climbs(400, (d) => 100 + Math.max(0, Math.min(2000, d - 1000)) * 0.06)
    expect(rest).toHaveLength(0)
    expect(c.from).toBeGreaterThan(750)
    expect(c.from).toBeLessThan(1100)
    expect(c.gain).toBeGreaterThan(110)
  })
  it('separates two hills with a valley between', () => {
    expect(climbs(400, (d) => 100 + 40 * (1 - Math.cos((d / 2000) * 2 * Math.PI)))).toHaveLength(2)
  })
  it('ignores bumps and flat routes', () => {
    expect(climbs(400, (d) => 100 + Math.sin(d / 100) * 4)).toEqual([])
    expect(climbs(400, () => 5)).toEqual([])
  })
  it('gives cycling categories', () => {
    expect(climbs(500, (d) => d * 0.07, true)[0].category).toBe('2')
    expect(climbs(500, (d) => d * 0.07)[0].category).toBeNull()
  })
})

describe('notes', () => {
  const out = hill(100, () => 0)
  const both = [...out, ...[...out].reverse().slice(1)]
  it('stays on the right pass of an out and back', () => {
    const at: LngLat = [30, 300 * M]
    const placed = placeNotes(
      [
        { id: 'back', at, d: 1700, text: '' },
        { id: 'out', at, d: 300, text: '' },
      ],
      both,
    )
    expect(placed.map((n) => [n.id, Math.round(n.d)])).toEqual([
      ['out', 300],
      ['back', 1700],
    ])
  })
  it('travels in links and GPX files', async () => {
    const notes = [{ d: 400, text: 'Jel al & su iç' }]
    const link = await decodeRoute(await encodeRoute({ name: 'x', sport: 'run', pts: out, anchors: [0, 100], notes }))
    expect(link.notes?.[0].text).toBe('Jel al & su iç')
    expect(link.notes?.[0].d).toBeCloseTo(400, 0)
    const gpx = parseGpx(toGpx('x', out, Infinity, notes))
    expect(gpx.notes[0].text).toBe('Jel al & su iç')
    expect(gpx.notes[0].d).toBeCloseTo(400, 0)
  })
})

describe('loops', () => {
  it('cuts dead ends', () => {
    const a = hill(10, () => 0)
    const spur: Pt[] = [
      [30.001, 50 * M, 0],
      [30.002, 50 * M, 0],
      [30.001, 50 * M, 0],
    ]
    expect(trimSpurs([...a.slice(0, 6), ...spur, a[5], ...a.slice(6)])).toEqual(a)
  })
  it('cuts dead ends whose way back has other points', () => {
    const at = (x: number, y: number): Pt => [30 + x * M, y * M, 0]
    const line = [at(0, 0), at(0, 100), at(40, 100), at(100, 100), at(200, 100), at(70, 100), at(0, 100), at(0, 200)]
    expect(trimSpurs(line)).toEqual([at(0, 0), at(0, 100), at(0, 200)])
  })
  it('keeps real corners and small blocks', () => {
    const at = (x: number, y: number): Pt => [30 + x * M, y * M, 0]
    const block = [at(0, 0), at(0, 100), at(100, 100), at(100, 0), at(0, 0)]
    expect(trimSpurs(block)).toEqual(block)
  })
  it('measures repeated ground', () => {
    const out = hill(100, () => 0)
    expect(overlap(out)).toBe(0)
    expect(overlap([...out, ...[...out].reverse()])).toBeGreaterThan(0.35)
  })

  beforeEach(() => {
    net.via.mockReset()
  })
  // Roads that wind: every straight line comes out 60% longer.
  const winding = async (_s: string, through: LngLat[]): Promise<Pt[]> => {
    const pts: Pt[] = []
    for (let i = 1; i < through.length; i++)
      for (let k = 0; k < 20; k++) {
        const f = k / 20
        const [a, b] = [through[i - 1], through[i]]
        const side = k % 2 ? 0.31 * dist(a, b) * 0.1 * M * 2 : 0
        pts.push([a[0] + (b[0] - a[0]) * f + side, a[1] + (b[1] - a[1]) * f + side, 0])
      }
    return [...pts, [...through[0], 0]]
  }
  it('resizes until the distance fits', async () => {
    net.via.mockImplementation(winding)
    const loops: number[] = []
    const n = await suggestLoops('run', [29, 41], 10000, 20, (l) => loops.push(cumulative(l.pts).at(-1)!))
    expect(n).toBe(3)
    for (const m of loops) expect(Math.abs(m - 10000)).toBeLessThan(600)
  })
  it('skips directions without a way', async () => {
    let calls = 0
    net.via.mockImplementation(async (s: string, t: LngLat[]) => {
      if (++calls === 1) throw new Error('sea')
      return winding(s, t)
    })
    expect(await suggestLoops('run', [29, 41], 5000, 0, () => {})).toBe(3)
  })
  it('reports none when nothing works', async () => {
    net.via.mockRejectedValue(new Error('down'))
    expect(await suggestLoops('run', [29, 41], 5000, 0, () => {})).toBe(0)
  })
})
