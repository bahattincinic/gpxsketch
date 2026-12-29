import { beforeEach, describe, expect, it, vi } from 'vitest'
import { dist, type LngLat, type Pt } from './geo'

const routed = vi.hoisted(() => ({ fail: false, calls: 0 }))
vi.mock('./router', () => ({
  // Every "road" is offset a little from the click, as real routers do.
  route: async (_s: string, a: LngLat, b: LngLat): Promise<Pt[]> => {
    routed.calls++
    if (routed.fail) throw new Error('down')
    return [
      [a[0], a[1] + 1e-4, 10],
      [(a[0] + b[0]) / 2, a[1] + 2e-3, 20],
      [b[0], b[1] + 1e-4, 10],
    ]
  },
}))
vi.mock('./elevation', () => ({ withElevation: async (p: Pt[]) => p.map((q) => [q[0], q[1], q[2] ?? 0]) }))

const A: LngLat = [30, 40]
const B: LngLat = [30.02, 40]
const C: LngLat = [30.04, 40]
const settle = () => new Promise((r) => setTimeout(r, 5))

let store: typeof import('./store')
beforeEach(async () => {
  vi.resetModules()
  routed.fail = false
  routed.calls = 0
  store = await import('./store')
})
const now = () => store.view(store.getState().doc)
async function draw(...pts: LngLat[]) {
  for (const p of pts) store.actions.add(p)
  await settle()
}

describe('drawing', () => {
  it('cannot be sent until every leg is routed', async () => {
    store.actions.add(A)
    store.actions.add(B)
    expect(now().pending).toBe(1)
    expect(store.pack(store.getState().doc)).toBeNull()
    await settle()
    expect(store.pack(store.getState().doc)?.anchors).toEqual([0, 2])
  })

  it('shows pins on the routed line, not where the finger landed', async () => {
    await draw(A, B)
    expect(now().anchors[0].shown).toEqual([30, 40 + 1e-4])
  })

  it('undoes and redoes without asking the router again', async () => {
    await draw(A, B, C)
    const calls = routed.calls
    store.actions.undo()
    expect(now().legs).toHaveLength(1)
    store.actions.redo()
    expect(now().legs).toHaveLength(2)
    expect(now().pending).toBe(0)
    expect(routed.calls).toBe(calls)
  })

  it('draws straight lines for swimming', async () => {
    store.actions.setSport('swim')
    await draw(A, B)
    expect(routed.calls).toBe(0)
    expect(now().legs[0].status).toBe('ok')
  })
})

describe('editing', () => {
  it('inserting a pin does not change the shape', async () => {
    await draw(A, B)
    const before = now().pts
    const id = store.actions.insert([30.005, 40.001])
    expect(id).toBeTruthy()
    expect(now().legs).toHaveLength(2)
    expect(now().pts.filter((p) => before.some((q) => q[0] === p[0] && q[1] === p[1]))).toHaveLength(before.length)
  })

  it('removing a middle pin joins its neighbours', async () => {
    await draw(A, B, C)
    store.actions.remove(store.getState().doc.anchors[1].id)
    await settle()
    expect(now().anchors).toHaveLength(2)
    expect(now().legs).toHaveLength(1)
  })

  it('removing the last pin of two leaves a single start', async () => {
    await draw(A, B)
    store.actions.remove(store.getState().doc.anchors[1].id)
    expect(now().legs).toHaveLength(0)
    expect(now().anchors).toHaveLength(1)
  })

  it('out and back returns to the start on the same line', async () => {
    await draw(A, B, C)
    store.actions.outAndBack()
    const { pts, legs } = now()
    expect(legs).toHaveLength(4)
    expect(dist(pts[0], pts[pts.length - 1])).toBe(0)
  })

  it('reverse swaps the ends', async () => {
    await draw(A, B)
    const { pts } = now()
    store.actions.reverse()
    expect(now().pts).toEqual([...pts].reverse())
  })
})

describe('failures', () => {
  it('blocks sending, then recovers on retry', async () => {
    routed.fail = true
    await draw(A, B)
    expect(now().failed).toBe(1)
    expect(store.pack(store.getState().doc)).toBeNull()
    routed.fail = false
    store.actions.retry()
    await settle()
    expect(now().failed).toBe(0)
    expect(store.pack(store.getState().doc)).not.toBeNull()
  })

  it('can fall back to a straight line', async () => {
    routed.fail = true
    await draw(A, B)
    store.actions.straightenFailed()
    await settle()
    expect(now().legs[0].status).toBe('ok')
  })
})

describe('importing', () => {
  it('spreads pins along a track and keeps its shape', async () => {
    const track = Array.from({ length: 1000 }, (_, i): Pt => [30 + i * 1e-4, 40, 5])
    await store.actions.importTrack('Uzun', track)
    expect(now().pts).toHaveLength(1000)
    expect(now().anchors.length).toBeGreaterThan(3)
    expect(store.getState().doc.name).toBe('Uzun')
  })

  it('keeps the previous route one undo away', async () => {
    await draw(A, B)
    const { pts } = now()
    await store.actions.importTrack('x', [
      [29, 41, 1],
      [29.1, 41, 1],
    ])
    store.actions.undo()
    expect(now().pts).toEqual(pts)
  })
})
