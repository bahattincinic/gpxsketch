import { useSyncExternalStore } from 'react'
import { cumulative } from './geo'
import { dropMap, saveMap } from './offline'
import { decodeRoute, encodeRoute, type Packed } from './share'
import type { Sport } from './sports'

export type Saved = {
  id: string
  name: string
  sport: Sport
  metres: number
  gain: number
  /** Changes when the line changes, which makes a downloaded map stale. */
  shape: string
  code: string
  at: number
  /** Size of the downloaded map, or null when there is none. */
  offline: number | null
}

const KEY = 'gpxsketch.library'
const read = (): Saved[] => {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}
let list = read()
const subs = new Set<() => void>()
function write(next: Saved[]) {
  // Throws when storage is full, before anything on screen changes.
  localStorage.setItem(KEY, JSON.stringify(next))
  list = next
  for (const f of subs) f()
}
// Another tab may have saved something meanwhile.
addEventListener('storage', (e) => {
  if (e.key !== KEY) return
  list = read()
  for (const f of subs) f()
})
const subscribe = (f: () => void) => {
  subs.add(f)
  return () => {
    subs.delete(f)
  }
}
export const useLibrary = () => useSyncExternalStore(subscribe, () => list)

export const library = {
  get: () => list,
  has: (id?: string) => list.some((s) => s.id === id),
  async save(route: Packed, gain: number, id?: string): Promise<string> {
    const code = await encodeRoute(route, 4000, 1)
    const metres = cumulative(route.pts)[route.pts.length - 1]
    const ends = [route.pts[0], route.pts[route.pts.length - 1]].map((p) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`)
    const shape = `${Math.round(metres)}:${Math.round(gain)}:${ends.join(':')}`
    const old = list.find((s) => s.id === id)
    const entry: Saved = {
      id: old?.id ?? Math.random().toString(36).slice(2, 10),
      name: route.name,
      sport: route.sport,
      metres,
      gain,
      shape,
      code,
      at: Date.now(),
      offline: old?.shape === shape ? old.offline : null,
    }
    write([entry, ...list.filter((s) => s.id !== entry.id)])
    // Ask the browser not to clear our storage when space runs low.
    navigator.storage?.persist?.().catch(() => {})
    return entry.id
  },
  async download(id: string, onProgress: (share: number) => void, signal: AbortSignal) {
    const entry = list.find((s) => s.id === id)
    if (!entry) return
    const { pts } = await decodeRoute(entry.code)
    const size = await saveMap(pts, onProgress, signal)
    write(list.map((s) => (s.id === id && s.shape === entry.shape ? { ...s, offline: size } : s)))
  },
  async remove(id: string) {
    const entry = list.find((s) => s.id === id)
    if (!entry) return
    write(list.filter((s) => s.id !== id))
    const others = await Promise.all(list.filter((s) => s.offline != null).map((s) => decodeRoute(s.code)))
    await dropMap(
      (await decodeRoute(entry.code)).pts,
      others.map((o) => o.pts),
    ).catch(() => {})
  },
}
