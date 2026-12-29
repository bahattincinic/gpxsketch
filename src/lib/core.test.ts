// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { cumulative, dist, nearestOnLine, type Pt, simplifyIndices } from './geo'
import { fileName, parseGpx, toGpx } from './gpx'
import { buildProfile } from './profile'
import { decodePolyline6 } from './router'
import { decodeRoute, encodeRoute } from './share'

const M = 1 / 111195 // one metre of latitude in degrees
const line = (n: number, step: number, ele: (d: number) => number | null): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => [30, i * step * M, ele(i * step)])

describe('geo', () => {
  it('measures a degree of latitude', () => expect(dist([0, 0], [0, 1])).toBeCloseTo(111195, -1))
  it('keeps corners when cutting points', () => {
    const pts: Pt[] = [...line(100, 10, () => 0)]
    for (let i = 1; i <= 100; i++) pts.push([30 + i * 10 * M, 1000 * M, 0])
    const kept = simplifyIndices(pts, 3)
    expect(kept).toEqual([0, 100, 200])
  })
  it('respects max and keeps ends', () => {
    const pts = Array.from({ length: 3000 }, (_, i): Pt => [30 + i * 1e-4, 40 + Math.sin(i / 7) * 1e-3, 0])
    const kept = simplifyIndices(pts, 500)
    expect(kept).toHaveLength(500)
    expect([kept[0], kept[499]]).toEqual([0, 2999])
  })
  it('finds the nearest point on a line', () => {
    const hit = nearestOnLine(
      line(10, 100, () => 0),
      [30.001, 450 * M],
    )!
    expect(hit.index).toBe(4)
    expect(hit.t).toBeCloseTo(0.5)
  })
})

describe('profile', () => {
  it('counts a steady 5% climb', () => {
    const p = buildProfile(line(200, 10, (d) => 100 + d * 0.05))
    expect(p.total).toBeCloseTo(2000, 0)
    expect(p.gain).toBeGreaterThan(96)
    expect(p.gain).toBeLessThanOrEqual(100.1)
    expect(p.loss).toBe(0)
    expect(p.samples[50].grade).toBeCloseTo(5, 1)
  })
  it('ignores jitter', () => {
    const p = buildProfile(line(500, 10, (d) => 100 + Math.sin(d) * 1.5))
    expect(p.gain).toBeLessThan(5)
  })
  it('has no samples without elevation', () => expect(buildProfile(line(5, 10, () => null)).samples).toEqual([]))
})

describe('gpx', () => {
  it('round-trips, including awkward names', () => {
    const pts = line(5, 100, (d) => 10 + d / 10)
    const back = parseGpx(toGpx('Tepe <3 & "şelale"', pts))
    expect(back.name).toBe('Tepe <3 & "şelale"')
    expect(back.pts).toHaveLength(6)
    expect(back.pts[5][2]).toBe(60)
  })
  it('caps points for watches', () => {
    const pts = Array.from({ length: 2000 }, (_, i): Pt => [30 + i * 1e-4, 40 + Math.sin(i) * 1e-3, 5])
    expect(parseGpx(toGpx('x', pts, 500)).pts).toHaveLength(500)
  })
  it('reads routes without a track', () => {
    const r = parseGpx('<gpx><rte><name>A</name><rtept lat="1" lon="2"/><rtept lat="1.1" lon="2"/></rte></gpx>')
    expect(r).toEqual({
      name: 'A',
      notes: [],
      pts: [
        [2, 1, null],
        [2, 1.1, null],
      ],
    })
  })
  it('rejects junk', () => {
    expect(() => parseGpx('hello')).toThrow()
    expect(() => parseGpx('<gpx></gpx>')).toThrow('empty-gpx')
  })
  it('makes safe file names', () => {
    expect(fileName('Pazar / uzun: koşu')).toBe('Pazar-uzun-koşu.gpx')
    expect(fileName(' .. ')).toBe('gpxsketch.gpx')
  })
})

describe('share link', () => {
  const pts = Array.from(
    { length: 4000 },
    (_, i): Pt => [-70 + i * 1e-4, -33 + Math.sin(i / 40) * 5e-3, 500 + Math.sin(i / 90) * 200],
  )
  it('round-trips shape, anchors and stats', async () => {
    const code = await encodeRoute({ name: 'Uzun koşu ⛰', sport: 'trail', pts, anchors: [0, 1777, 3999] })
    expect(code).toMatch(/^[\w-]+$/)
    expect(code.length).toBeLessThan(8000)
    const r = await decodeRoute(code)
    expect(r.name).toBe('Uzun koşu ⛰')
    expect(r.anchors).toHaveLength(3)
    expect(dist(r.pts[r.anchors[1]], pts[1777])).toBeLessThan(2)
    const [a, b] = [cumulative(pts).at(-1)!, cumulative(r.pts).at(-1)!]
    expect(Math.abs(a - b) / a).toBeLessThan(0.01)
  })
  it('rejects broken links', async () => {
    await expect(decodeRoute('AAAA')).rejects.toThrow()
    await expect(decodeRoute('%%%')).rejects.toThrow()
  })
})

it('decodes valhalla shapes', () => {
  // 38.5,-120.2 at 1e6 precision
  const pts = decodePolyline6('_izlhA~rlgdF_{geC~ywl@')
  expect(pts[0][1]).toBeCloseTo(38.5)
  expect(pts[0][0]).toBeCloseTo(-120.2)
  expect(pts[1][1]).toBeCloseTo(40.7)
})
