import { describe, expect, it } from 'vitest'
import type { Pt } from './geo'
import { MAX_TILES, tilesFor } from './offline'

const M = 1 / 111195
const line = (km: number): Pt[] => Array.from({ length: km * 10 + 1 }, (_, i) => [29 + i * 100 * M * 1.33, 41, 0])

describe('offline tiles', () => {
  it('covers every zoom around the route', () => {
    const tiles = tilesFor(line(10))
    for (let z = 0; z <= 14; z++) expect(tiles.some((t) => t.kind === 'map' && t.z === z)).toBe(true)
    expect(tiles.length).toBeLessThan(300)
  })
  it('includes the tile a known point falls in', () => {
    // Sultanahmet, zoom 14
    const tiles = tilesFor([
      [28.9768, 41.0054, 0],
      [28.98, 41.0054, 0],
    ])
    expect(tiles).toContainEqual({ kind: 'map', z: 14, x: 9510, y: 6142 })
  })
  it('surrounds elevation tiles with their neighbours, which contour lines need', () => {
    const dem = tilesFor([
      [28.9768, 41.0054, 0],
      [28.98, 41.0054, 0],
    ]).filter((t) => t.kind === 'dem' && t.z === 13)
    for (const dx of [-1, 0, 1])
      for (const dy of [-1, 0, 1]) expect(dem).toContainEqual({ kind: 'dem', z: 13, x: 4755 + dx, y: 3071 + dy })
  })
  it('keeps a long ride inside the OpenFreeMap allowance', () => {
    expect(tilesFor(line(200)).length).toBeLessThan(MAX_TILES)
  })
})
