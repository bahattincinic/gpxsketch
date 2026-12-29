import { useSyncExternalStore } from 'react'
import { withElevation } from './elevation'
import { bounds, cumulative, densify, dist, type LngLat, nearestOnLine, type Pt, pointAt } from './geo'
import { type Note, placeNotes } from './notes'
import { route } from './router'
import { MAX_NOTES, NOTE_LENGTH, type Packed } from './share'
import type { Sport } from './sports'

export type Anchor = { id: string; at: LngLat }
/** How two neighbouring anchors are joined. `fixed` geometry came from a file, a link or an edit and is never re-routed. */
export type Leg = { kind: 'snap'; sport: Sport } | { kind: 'free' } | { kind: 'fixed'; id: string }
export type Doc = { name: string; sport: Sport; anchors: Anchor[]; legs: Leg[]; notes: Note[]; saved?: string }
export type State = {
  doc: Doc
  past: Doc[]
  future: Doc[]
  snap: boolean
  selected: string | null
  /** Bumped when leg geometry arrives, so views recompute. */
  tick: number
  /** Changes whenever a whole route is loaded and the map should frame it. */
  frame: number
}

const uid = () => Math.random().toString(36).slice(2, 10)
const emptyDoc = (sport: Sport = 'run'): Doc => ({ name: '', sport, anchors: [], legs: [], notes: [] })

let state: State = { doc: emptyDoc(), past: [], future: [], snap: true, selected: null, tick: 0, frame: 0 }
const subs = new Set<() => void>()
const geoms = new Map<string, Pt[]>()
const pending = new Set<string>()
const failed = new Set<string>()

export const getState = () => state
const listen = (set: Set<() => void>) => (f: () => void) => {
  set.add(f)
  return () => {
    set.delete(f)
  }
}
export const subscribe = listen(subs)
export const useStore = () => useSyncExternalStore(subscribe, getState)

function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  for (const f of subs) f()
}

const coord = (p: LngLat) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`
const legKey = (doc: Doc, i: number) => {
  const leg = doc.legs[i]
  if (leg.kind === 'fixed') return `fixed:${leg.id}`
  const mode = leg.kind === 'snap' ? leg.sport : 'free'
  return `${mode}:${coord(doc.anchors[i].at)}:${coord(doc.anchors[i + 1].at)}`
}

function ensure() {
  const { doc } = state
  doc.legs.forEach((leg, i) => {
    const key = legKey(doc, i)
    if (leg.kind === 'fixed' || geoms.has(key) || pending.has(key) || failed.has(key)) return
    const [a, b] = [doc.anchors[i].at, doc.anchors[i + 1].at]
    if (leg.kind === 'free') {
      const line = densify(a, b)
      geoms.set(key, line)
      if (doc.sport !== 'swim')
        withElevation(line).then((pts) => {
          geoms.set(key, pts)
          set({ tick: state.tick + 1 })
        })
      return
    }
    pending.add(key)
    route(leg.sport, a, b)
      .then(
        (pts) => geoms.set(key, pts),
        () => failed.add(key),
      )
      .finally(() => {
        pending.delete(key)
        set({ tick: state.tick + 1 })
      })
  })
}

function commit(doc: Doc, extra: Partial<State> = {}) {
  state = { ...state, doc, past: [...state.past.slice(-99), state.doc], future: [], selected: null, ...extra }
  ensure()
  set({})
}

const newLeg = (sport = state.doc.sport): Leg =>
  state.snap && sport !== 'swim' ? { kind: 'snap', sport } : { kind: 'free' }

function fix(pts: Pt[]): Leg {
  const id = uid()
  geoms.set(`fixed:${id}`, pts)
  return { kind: 'fixed', id }
}

const legGeom = (doc: Doc, i: number) => geoms.get(legKey(doc, i))

export type LegView = { status: 'ok' | 'pending' | 'failed'; pts: Pt[] }
export type RouteView = {
  legs: LegView[]
  pts: Pt[]
  anchors: (Anchor & { shown: LngLat })[]
  pending: number
  failed: number
}

export function view(doc: Doc): RouteView {
  const legs = doc.legs.map((_, i): LegView => {
    const pts = legGeom(doc, i)
    if (pts) return { status: 'ok', pts }
    const [a, b] = [doc.anchors[i].at, doc.anchors[i + 1].at]
    return {
      status: failed.has(legKey(doc, i)) ? 'failed' : 'pending',
      pts: [
        [...a, null],
        [...b, null],
      ],
    }
  })
  const pts: Pt[] = []
  for (const l of legs)
    for (const p of l.pts) {
      const last = pts[pts.length - 1]
      if (!last || last[0] !== p[0] || last[1] !== p[1]) pts.push(p)
    }
  // Routers start on the nearest path, so draw each pin where the line really is.
  const anchors = doc.anchors.map((a, i) => {
    const prev = legs[i - 1]
    const next = legs[i]
    const p = prev?.status === 'ok' ? prev.pts[prev.pts.length - 1] : next?.status === 'ok' ? next.pts[0] : null
    return { ...a, shown: p ? ([p[0], p[1]] as LngLat) : a.at }
  })
  return {
    legs,
    pts,
    anchors,
    pending: legs.filter((l) => l.status === 'pending').length,
    failed: legs.filter((l) => l.status === 'failed').length,
  }
}

export const actions = {
  add(at: LngLat) {
    const { doc } = state
    const legs = doc.anchors.length ? [...doc.legs, newLeg()] : doc.legs
    commit({ ...doc, anchors: [...doc.anchors, { id: uid(), at }], legs })
  },
  move(id: string, at: LngLat) {
    const { doc } = state
    const i = doc.anchors.findIndex((a) => a.id === id)
    if (i < 0) return
    const redo = (l: Leg): Leg => (l.kind === 'fixed' ? newLeg() : l)
    commit({
      ...doc,
      anchors: doc.anchors.map((a) => (a.id === id ? { ...a, at } : a)),
      legs: doc.legs.map((l, j) => (j === i || j === i - 1 ? redo(l) : l)),
    })
  },
  /** Adds a pin on the line without changing its shape. Returns the new pin's id. */
  insert(at: LngLat): string | null {
    const { doc } = state
    let best: { leg: number; hit: NonNullable<ReturnType<typeof nearestOnLine>> } | null = null
    view(doc).legs.forEach((l, leg) => {
      const hit = l.status === 'ok' ? nearestOnLine(l.pts, at) : null
      if (hit && (!best || hit.d < best.hit.d)) best = { leg, hit }
    })
    if (!best) return null
    const { leg, hit } = best as { leg: number; hit: NonNullable<ReturnType<typeof nearestOnLine>> }
    const pts = legGeom(doc, leg)!
    const id = uid()
    const anchors = [...doc.anchors]
    anchors.splice(leg + 1, 0, { id, at: [hit.pt[0], hit.pt[1]] })
    const legs = [...doc.legs]
    legs.splice(leg, 1, fix([...pts.slice(0, hit.index + 1), hit.pt]), fix([hit.pt, ...pts.slice(hit.index + 1)]))
    commit({ ...doc, anchors, legs })
    return id
  },
  remove(id: string) {
    const { doc } = state
    const i = doc.anchors.findIndex((a) => a.id === id)
    if (i < 0) return
    const legs = [...doc.legs]
    if (i === 0) legs.splice(0, 1)
    else if (i === doc.anchors.length - 1) legs.splice(i - 1, 1)
    else legs.splice(i - 1, 2, newLeg())
    commit({ ...doc, anchors: doc.anchors.filter((a) => a.id !== id), legs })
  },
  closeLoop() {
    const { doc } = state
    if (doc.anchors.length < 2) return
    commit({ ...doc, anchors: [...doc.anchors, { id: uid(), at: doc.anchors[0].at }], legs: [...doc.legs, newLeg()] })
  },
  reverse() {
    const { doc } = state
    const legs = doc.legs.map((l, i) => (legGeom(doc, i) ? fix([...legGeom(doc, i)!].reverse()) : l)).reverse()
    const { pts } = view(doc)
    const total = cumulative(pts)[pts.length - 1] ?? 0
    const notes = placeNotes(doc.notes, pts).map((n) => ({ ...n, d: total - n.d }))
    commit({ ...doc, anchors: [...doc.anchors].reverse(), legs, notes })
  },
  outAndBack() {
    const { doc } = state
    const back = doc.legs.map((l, i) => (legGeom(doc, i) ? fix([...legGeom(doc, i)!].reverse()) : l)).reverse()
    const pins = doc.anchors
      .slice(0, -1)
      .reverse()
      .map((a) => ({ id: uid(), at: a.at }))
    commit({ ...doc, anchors: [...doc.anchors, ...pins], legs: [...doc.legs, ...back] })
  },
  /** Adds an empty note where a pin sits. Returns its id. */
  addNote(pin: string): string | null {
    const { doc } = state
    const i = doc.anchors.findIndex((a) => a.id === pin)
    const v = view(doc)
    if (i < 0 || !doc.legs.length || doc.notes.length >= MAX_NOTES) return null
    const d = v.legs.slice(0, i).reduce((sum, l) => sum + (cumulative(l.pts).at(-1) ?? 0), 0)
    const id = uid()
    commit({ ...doc, notes: [...doc.notes, { id, at: v.anchors[i].shown, d, text: '' }] })
    return id
  },
  // Like the name, typing stays out of the undo history.
  setNote: (id: string, text: string) =>
    set({
      doc: {
        ...state.doc,
        notes: state.doc.notes.map((n) => (n.id === id ? { ...n, text: text.slice(0, NOTE_LENGTH) } : n)),
      },
    }),
  removeNote: (id: string) => commit({ ...state.doc, notes: state.doc.notes.filter((n) => n.id !== id) }),
  clear: () => commit(emptyDoc(state.doc.sport)),
  setSport(sport: Sport) {
    const { doc } = state
    if (sport === doc.sport) return
    const legs = doc.legs.map(
      (l): Leg => (l.kind === 'snap' ? (sport === 'swim' ? { kind: 'free' } : { kind: 'snap', sport }) : l),
    )
    commit({ ...doc, sport, legs })
  },
  // Typing a name should not fill the undo history.
  setName: (name: string) => set({ doc: { ...state.doc, name } }),
  setSnap: (snap: boolean) => set({ snap }),
  select: (selected: string | null) => state.selected !== selected && set({ selected }),
  undo() {
    const doc = state.past.at(-1)
    if (!doc) return
    state = {
      ...state,
      doc: { ...doc, name: doc.name || state.doc.name },
      past: state.past.slice(0, -1),
      future: [state.doc, ...state.future],
      selected: null,
    }
    ensure()
    set({})
  },
  redo() {
    const [doc, ...future] = state.future
    if (!doc) return
    state = { ...state, doc, past: [...state.past, state.doc], future, selected: null }
    ensure()
    set({})
  },
  retry() {
    failed.clear()
    ensure()
    set({ tick: state.tick + 1 })
  },
  straightenFailed() {
    const { doc } = state
    commit({ ...doc, legs: doc.legs.map((l, i): Leg => (failed.has(legKey(doc, i)) ? { kind: 'free' } : l)) })
  },
  /** Ties the route to its entry in the library, so saving again updates it. */
  setSaved: (saved: string) => set({ doc: { ...state.doc, saved } }),
  load(r: Packed, saved?: string) {
    const legs = r.anchors.slice(1).map((b, i) => fix(r.pts.slice(r.anchors[i], b + 1)))
    const anchors = r.anchors.map((i): Anchor => ({ id: uid(), at: [r.pts[i][0], r.pts[i][1]] }))
    const cum = cumulative(r.pts)
    const notes = (r.notes ?? []).map((n): Note => {
      const p = pointAt(r.pts, cum, n.d)
      return { id: uid(), at: [p[0], p[1]], d: n.d, text: n.text }
    })
    commit({ name: r.name, sport: r.sport, anchors, legs, notes, saved }, { frame: state.frame + 1 })
  },
  /** A recorded or downloaded track. Pins are spread along it so a drag only changes the part nearby. */
  async importTrack(name: string, raw: Pt[], notes: Packed['notes'] = []) {
    const { sport } = state.doc
    const pts = sport === 'swim' ? raw : await withElevation(raw)
    const cum = cumulative(pts)
    const total = cum[cum.length - 1]
    const pins = Math.max(1, Math.min(24, Math.round(total / 1500)))
    const anchors = [0]
    for (let k = 1; k < pins; k++) {
      const i = cum.findIndex((d) => d >= (total * k) / pins)
      if (i > anchors[anchors.length - 1] && i < pts.length - 1) anchors.push(i)
    }
    actions.load({ name, sport, pts, anchors: [...anchors, pts.length - 1], notes })
  },
}

/** Null until every leg has geometry, so a half-calculated route can never be sent. */
export function pack(doc: Doc): Packed | null {
  const v = view(doc)
  if (!v.legs.length || v.pending || v.failed) return null
  const pts: Pt[] = []
  const anchors = [0]
  for (const l of v.legs) {
    for (const p of l.pts) {
      const last = pts[pts.length - 1]
      if (!last || last[0] !== p[0] || last[1] !== p[1]) pts.push(p)
    }
    if (pts.length - 1 > anchors[anchors.length - 1]) anchors.push(pts.length - 1)
  }
  if (pts.length < 2 || dist(pts[0], pts[1]) === 0) return null
  const notes = placeNotes(doc.notes, pts)
    .filter((n) => n.text.trim())
    .map(({ d, text }) => ({ d, text }))
  return { name: doc.name, sport: doc.sport, pts, anchors, notes }
}

export const docBounds = () => bounds(view(state.doc).pts)

// The position under the finger on the profile or map, kept apart so scrubbing stays cheap.
let hoverD: number | null = null
const hoverSubs = new Set<() => void>()
export const hover = {
  get: () => hoverD,
  set(d: number | null) {
    if (d === hoverD) return
    hoverD = d
    for (const f of hoverSubs) f()
  },
  subscribe: listen(hoverSubs),
}
export const useHover = () => useSyncExternalStore(hover.subscribe, hover.get)
