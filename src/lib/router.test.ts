import { afterEach, describe, expect, it, vi } from 'vitest'
import { route } from './router'

const geojson = {
  features: [
    {
      geometry: {
        coordinates: [
          [30, 40, 100],
          [30.01, 40, 120],
        ],
      },
    },
  ],
}
const ok = (body: unknown) => new Response(JSON.stringify(body))
const busy = () => new Response('operation killed by thread-priority-watchdog', { status: 400 })

afterEach(() => vi.unstubAllGlobals())

describe('route', () => {
  it('asks BRouter for the profile that matches the sport', async () => {
    const fetch = vi.fn(async (_url: string) => ok(geojson))
    vi.stubGlobal('fetch', fetch)
    const pts = await route('trail', [30, 40], [30.01, 40])
    expect(pts).toHaveLength(2)
    expect(fetch.mock.calls[0][0]).toContain('profile=hiking-mountain')
  })

  it('retries once when the server is busy', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(busy()).mockResolvedValueOnce(ok(geojson))
    vi.stubGlobal('fetch', fetch)
    await expect(route('mtb', [30, 40], [30.01, 40])).resolves.toHaveLength(2)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('switches to the other router when the first keeps failing', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      urls.push(url)
      if (url.includes('brouter')) return busy()
      if (url.includes('valhalla')) return ok({ trip: { legs: [{ shape: '_izlhA~rlgdF_{geC~ywl@' }] } })
      throw new Error('no elevation')
    })
    const pts = await route('road', [30, 40], [30.01, 40])
    expect(pts).toHaveLength(2)
    expect(urls.filter((u) => u.includes('brouter'))).toHaveLength(2)
    expect(pts[0][2]).toBeNull()
  })

  it('rejects when every router fails', async () => {
    vi.stubGlobal('fetch', async () => busy())
    await expect(route('gravel', [30, 40], [30.01, 40])).rejects.toThrow('watchdog')
  })
})
