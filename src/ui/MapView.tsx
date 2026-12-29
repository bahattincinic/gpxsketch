import { MessageSquarePlus, Trash2 } from 'lucide-react'
import contour from 'maplibre-contour'
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect, useRef, useState } from 'react'
import { bounds, cumulative, type LngLat, nearestOnLine, pointAt } from '../lib/geo'
import { useT } from '../lib/i18n'
import type { Loop } from '../lib/loops'
import type { Note } from '../lib/notes'
import { gradeColor, type Profile, WATER } from '../lib/profile'
import { actions, docBounds, getState, hover, type RouteView } from '../lib/store'
import type { Water } from '../lib/water'
import { buildStyle, type Theme } from './mapStyle'

maplibregl.setWorkerUrl(workerUrl)
const demSource = new contour.DemSource({
  url: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
  encoding: 'terrarium',
  maxzoom: 13,
  worker: true,
})
demSource.setupMaplibre(maplibregl)
const DEM = {
  shared: demSource.sharedDemProtocolUrl,
  contours: demSource.contourProtocolUrl({
    thresholds: { 10: [100, 500], 12: [50, 200], 13: [20, 100], 14: [10, 50] },
    elevationKey: 'ele',
    levelKey: 'level',
    contourLayer: 'contours',
  }),
}

type Props = {
  theme: Theme
  terrain: boolean
  route: RouteView
  profile: Profile
  swim: boolean
  frame: number
  selected: string | null
  notes: Note[]
  water: Water[]
  /** Set while choosing a suggested loop; drawing is off meanwhile. */
  planning: { loops: Loop[]; active: number; fromPin: boolean } | null
  onNote: (pin: string) => void
  onNoteOpen: () => void
  onOption: (i: number) => void
  onReady: (map: maplibregl.Map) => void
}

const VIEW_KEY = 'gpxsketch.view'
const line = (coordinates: number[][], properties = {}) =>
  ({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates } }) as const
const point = (coordinates: number[], properties = {}) =>
  ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates } }) as const

export function framePadding(tall = false) {
  const wide = window.innerWidth >= 900
  return wide
    ? { left: 430, right: 90, top: 60, bottom: 260 }
    : { left: 40, right: 60, top: 130, bottom: tall ? 440 : 350 }
}

/** Centre of the part of the map that no panel covers. */
export function openCentre(): [number, number] {
  const p = framePadding()
  return [(p.left + window.innerWidth - p.right) / 2, (p.top + window.innerHeight - p.bottom) / 2]
}

export function MapView(props: Props) {
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const latest = useRef(props)
  latest.current = props
  const [styleTick, setStyleTick] = useState(0)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const { t } = useT()

  const put = (id: string, features: unknown[]) =>
    (mapRef.current?.getSource(id) as maplibregl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features,
    } as never)

  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem(VIEW_KEY) ?? 'null')
    const map = new maplibregl.Map({
      container: box.current!,
      style: buildStyle(latest.current.theme, DEM),
      center: saved?.center ?? [29.0, 41.12],
      zoom: saved?.zoom ?? 10.5,
      // Shown by our own Credits component.
      attributionControl: false,
      doubleClickZoom: false,
      maxPitch: 75,
    })
    mapRef.current = map
    map.on('style.load', () => setStyleTick((n) => n + 1))
    map.on('moveend', () =>
      localStorage.setItem(VIEW_KEY, JSON.stringify({ center: map.getCenter().toArray(), zoom: map.getZoom() })),
    )
    props.onReady(map)

    type E = maplibregl.MapMouseEvent | maplibregl.MapTouchEvent
    const hit = (e: E, layer: string) =>
      map.getLayer(layer) ? map.queryRenderedFeatures(e.point, { layers: [layer] })[0] : undefined
    const at = (e: E): LngLat => [e.lngLat.lng, e.lngLat.lat]
    // Touch presses are finished in touchend; ignore the click the browser may still send after them.
    let quietUntil = 0

    const grab = (e: E, touch: boolean) => {
      if (latest.current.planning) return
      if (touch && (e as maplibregl.MapTouchEvent).points.length > 1) return
      const pin = hit(e, 'anchors-hit')
      const onLine = !pin && !touch && hit(e, 'route-hit')
      if (!pin && !onLine) return
      e.preventDefault()
      const start = e.point
      let moved = false
      let id = pin?.properties.id as string | undefined
      let last = at(e)
      let around: LngLat[] = []
      const move = (m: E) => {
        if (!moved && start.dist(m.point) < 5) return
        if (!moved) {
          moved = true
          id ??= actions.insert(last) ?? undefined
          const pins = latest.current.route.anchors
          const all = getState().doc.anchors
          const i = all.findIndex((a) => a.id === id)
          const shown = (j: number) => pins.find((p) => p.id === all[j]?.id)?.shown
          around = [shown(i - 1), shown(i + 1)].filter((p): p is LngLat => !!p)
          map.getCanvas().style.cursor = 'grabbing'
        }
        last = at(m)
        put(
          'preview',
          around.map((p) => line([p, last])),
        )
        put('cursor', [point(last)])
      }
      const up = () => {
        map.off(touch ? 'touchmove' : 'mousemove', move)
        map.off(touch ? 'touchend' : 'mouseup', up)
        put('preview', [])
        put('cursor', [])
        map.getCanvas().style.cursor = ''
        if (touch) quietUntil = Date.now() + 500
        if (moved && id) actions.move(id, last)
        else if (touch && id) actions.select(id)
      }
      map.on(touch ? 'touchmove' : 'mousemove', move)
      map.on(touch ? 'touchend' : 'mouseup', up)
    }
    map.on('mousedown', (e) => e.originalEvent.button === 0 && grab(e, false))
    map.on('touchstart', (e) => grab(e, true))

    map.on('click', (e) => {
      if (Date.now() < quietUntil) return
      if (latest.current.planning) {
        const option = hit(e, 'options')
        if (option) latest.current.onOption(option.properties.index)
        return
      }
      if (hit(e, 'notes')) return latest.current.onNoteOpen()
      const pin = hit(e, 'anchors-hit')
      if (pin) return actions.select(pin.properties.id)
      if (getState().selected) return actions.select(null)
      if (hit(e, 'route-hit') && latest.current.route.pts.length > 1) {
        const id = actions.insert(at(e))
        if (id) return actions.select(id)
      }
      actions.add(at(e))
    })
    map.on('mousemove', (e) => {
      if (e.originalEvent.buttons) return
      if (latest.current.planning) {
        map.getCanvas().style.cursor = hit(e, 'options') ? 'pointer' : 'grab'
        return
      }
      const pin = hit(e, 'anchors-hit')
      const onLine = !pin && hit(e, 'route-hit')
      map.getCanvas().style.cursor = pin || onLine ? 'grab' : 'crosshair'
      if (!onLine) return hover.set(null)
      const { pts } = latest.current.route
      const near = nearestOnLine(pts, at(e))
      if (!near) return
      const cum = cumulative(pts)
      hover.set(cum[near.index] + (cum[near.index + 1] - cum[near.index]) * near.t)
    })
    map.on('mouseout', () => hover.set(null))
    return () => map.remove()
  }, [])

  const firstTheme = useRef(true)
  useEffect(() => {
    if (firstTheme.current) firstTheme.current = false
    else mapRef.current?.setStyle(buildStyle(props.theme, DEM), { diff: false })
  }, [props.theme])

  useEffect(() => {
    if (!styleTick) return
    mapRef.current?.setTerrain(props.terrain ? { source: 'terrain', exaggeration: 1.4 } : null)
  }, [props.terrain, styleTick])

  const { route, profile, swim, selected } = props
  useEffect(() => {
    if (!styleTick) return
    const ok = route.legs.filter((l) => l.status === 'ok')
    put(
      'waiting',
      route.legs
        .filter((l) => l.status !== 'ok')
        .map((l) =>
          line(
            l.pts.map((p) => [p[0], p[1]]),
            { status: l.status },
          ),
        ),
    )
    put(
      'routeLine',
      ok.map((l) => line(l.pts.map((p) => [p[0], p[1]]))),
    )

    if (profile.samples.length && !swim && ok.length === route.legs.length) {
      // One feature per run of equal colour, following the exact line rather than the profile samples.
      const cum = cumulative(route.pts)
      const { samples, total } = profile
      const colorAt = (d: number) =>
        gradeColor(samples[Math.min(samples.length - 1, Math.round((d / total) * (samples.length - 1)))].grade)
      const runs: { color: string; coords: number[][] }[] = []
      for (let i = 0; i < route.pts.length - 1; i++) {
        const span = cum[i + 1] - cum[i]
        const cuts = Math.max(1, Math.ceil(span / 50))
        for (let k = 0; k < cuts; k++) {
          const color = colorAt(cum[i] + (span * (k + 0.5)) / cuts)
          const a = pointAt(route.pts, cum, cum[i] + (span * k) / cuts)
          const b = pointAt(route.pts, cum, cum[i] + (span * (k + 1)) / cuts)
          const run = runs[runs.length - 1]
          if (run?.color === color) run.coords.push([b[0], b[1]])
          else
            runs.push({
              color,
              coords: [
                [a[0], a[1]],
                [b[0], b[1]],
              ],
            })
        }
      }
      put(
        'route',
        runs.map((r) => line(r.coords, { color: r.color })),
      )
    } else {
      put(
        'route',
        ok.map((l) =>
          line(
            l.pts.map((p) => [p[0], p[1]]),
            { color: swim ? WATER : '#5fe3a1' },
          ),
        ),
      )
    }

    const total = profile.total
    const every = total > 100000 ? 10000 : total > 30000 ? 5000 : swim ? 500 : 1000
    const cum = cumulative(route.pts)
    const marks = []
    for (let d = every; d < total - every * 0.15; d += every) {
      const p = pointAt(route.pts, cum, d)
      marks.push(point([p[0], p[1]], { km: String(d / 1000) }))
    }
    put('km', marks)
  }, [route, profile, swim, styleTick])

  useEffect(() => {
    if (!styleTick) return
    const n = route.anchors.length
    put(
      'anchors',
      route.anchors
        .map((a, i) =>
          point(a.shown, {
            id: a.id,
            selected: a.id === selected,
            role: i === 0 ? 'start' : i === n - 1 ? 'end' : 'mid',
          }),
        )
        .reverse(),
    )
  }, [route, selected, styleTick])

  useEffect(() => {
    const draw = () => {
      const d = hover.get()
      const { pts } = latest.current.route
      if (d == null || pts.length < 2) return put('cursor', [])
      const p = pointAt(pts, cumulative(pts), d)
      put('cursor', [point([p[0], p[1]])])
    }
    return hover.subscribe(draw)
  }, [])

  useEffect(() => {
    if (!props.frame) return
    const [w, s, e, n] = docBounds()
    if (Number.isFinite(w))
      mapRef.current?.fitBounds(
        [
          [w, s],
          [e, n],
        ],
        { padding: framePadding(), maxZoom: 16, duration: 900 },
      )
  }, [props.frame])

  const { notes, water, planning } = props
  useEffect(() => {
    if (!styleTick) return
    const cum = cumulative(route.pts)
    put(
      'notes',
      notes.map((n, i) => {
        const p = pointAt(route.pts, cum, n.d)
        return point([p[0], p[1]], { n: String(i + 1) })
      }),
    )
  }, [notes, route, styleTick])
  useEffect(() => {
    if (!styleTick) return
    put(
      'water',
      water.map((w) => point(w.at)),
    )
  }, [water, styleTick])
  useEffect(() => {
    if (!styleTick) return
    put(
      'options',
      (planning?.loops ?? []).map((l, i) =>
        line(
          l.pts.map((p) => [p[0], p[1]]),
          { index: i, active: i === planning?.active, order: i === planning?.active ? 1 : 0 },
        ),
      ),
    )
  }, [planning?.loops, planning?.active, styleTick])
  useEffect(() => {
    if (!planning?.loops.length) return
    const [w, s, e, n] = bounds(planning.loops.flatMap((l) => l.pts))
    mapRef.current?.fitBounds(
      [
        [w, s],
        [e, n],
      ],
      { padding: framePadding(true), duration: 700 },
    )
  }, [planning?.loops])
  const [cx, cy] = openCentre()

  const pin = route.anchors.find((a) => a.id === selected)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !pin) return setMenu(null)
    const place = () => {
      const p = map.project(pin.shown)
      setMenu({ x: p.x, y: p.y })
    }
    place()
    map.on('move', place)
    return () => void map.off('move', place)
  }, [pin?.id, pin?.shown[0], pin?.shown[1]])

  return (
    <div className="map">
      <div ref={box} className="map-canvas" />
      {menu && pin && (
        <div className="pin-menu" style={{ left: menu.x, top: menu.y }}>
          {route.legs.length > 0 && (
            <button type="button" onClick={() => props.onNote(pin.id)}>
              <MessageSquarePlus size={16} /> {t.addNote}
            </button>
          )}
          <button type="button" onClick={() => actions.remove(pin.id)}>
            <Trash2 size={16} /> {t.del}
          </button>
        </div>
      )}
      {planning && !planning.fromPin && !planning.loops.length && (
        <div className="start-mark" style={{ left: cx, top: cy }} aria-hidden="true" />
      )}
    </div>
  )
}
