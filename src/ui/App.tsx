import {
  Bike,
  Bookmark,
  Box,
  ChevronUp,
  FlipHorizontal2,
  FolderOpen,
  Footprints,
  Info,
  Library,
  Link,
  LocateFixed,
  Magnet,
  Mountain,
  PencilLine,
  Redo2,
  Repeat,
  Route,
  Sparkles,
  SunMoon,
  Trash2,
  Undo2,
  Watch,
  Waves,
  X,
} from 'lucide-react'
import type { Map as MlMap } from 'maplibre-gl'
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type Climb, findClimbs } from '../lib/climbs'
import { bounds, cumulative, type LngLat, pointAt } from '../lib/geo'
import { parseGpx } from '../lib/gpx'
import { setLang, useT } from '../lib/i18n'
import { library, type Saved, useLibrary } from '../lib/library'
import type { Loop } from '../lib/loops'
import { placeNotes } from '../lib/notes'
import { PACE, timeline } from '../lib/pace'
import { buildProfile } from '../lib/profile'
import { applyUpdate, dismissUpdate, usePwa } from '../lib/pwa'
import { decodeRoute, encodeRoute } from '../lib/share'
import { SPORTS, type Sport } from '../lib/sports'
import { actions, getState, pack, useStore, view } from '../lib/store'
import { findWater } from '../lib/water'
import { Credits } from './Credits'
import { Insights, type Tab, type WaterState } from './Insights'
import { LibraryDialog } from './LibraryDialog'
import { LoopPlanner } from './LoopPlanner'
import { framePadding, MapView, openCentre } from './MapView'
import type { Theme } from './mapStyle'
import { ProfileChart } from './ProfileChart'
import { Search } from './Search'
import { SendDialog } from './SendDialog'
import { PaceControl, Stats } from './Stats'

const DRAFT = 'gpxsketch.draft'
const DRAFT_SAVED = 'gpxsketch.draft.saved'
const SPORT_ICON: Record<Sport, ReactNode> = {
  run: <Footprints size={18} />,
  trail: <Mountain size={18} />,
  road: <Bike size={18} />,
  gravel: <Bike size={18} />,
  mtb: <Bike size={18} />,
  swim: <Waves size={18} />,
}

const PACE_KEY = 'gpxsketch.pace'
/** Kept on this device only: a shared route shows each athlete their own time. */
function usePace(sport: Sport): [number, (v: number) => void] {
  const [all, setAll] = useState<Partial<Record<Sport, number>>>(() => {
    try {
      return JSON.parse(localStorage.getItem(PACE_KEY) ?? '{}')
    } catch {
      return {}
    }
  })
  const { start, min, max } = PACE[sport]
  const saved = all[sport]
  const change = (v: number) => {
    const next = { ...all, [sport]: v }
    localStorage.setItem(PACE_KEY, JSON.stringify(next))
    setAll(next)
  }
  return [typeof saved === 'number' && saved >= min && saved <= max ? saved : start, change]
}

/** Shifts a target into the uncovered part of the map. Unlike padding, it does not stick to the map. */
const openOffset = (): [number, number] => {
  const [x, y] = openCentre()
  return [x - window.innerWidth / 2, y - window.innerHeight / 2]
}

const NO_WATER: never[] = []

type LaunchParams = { files?: { getFile: () => Promise<File> }[]; targetURL?: string }

function useWide() {
  const q = useMemo(() => matchMedia('(min-width: 900px)'), [])
  const [wide, setWide] = useState(q.matches)
  useEffect(() => {
    const f = () => setWide(q.matches)
    q.addEventListener('change', f)
    return () => q.removeEventListener('change', f)
  }, [q])
  return wide
}

// Popovers sit above the open dialog. Older Safari has none and shows a plain toast.
const showOnTop = (el: HTMLElement | null) => el?.showPopover?.()

export function App() {
  const s = useStore()
  const { t, lang } = useT()
  const { doc } = s
  const wide = useWide()
  const map = useRef<MlMap | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('gpxsketch.theme') === 'day' ? 'day' : 'night'))
  const [terrain, setTerrain] = useState(false)
  const [open, setOpen] = useState(false)
  const [credits, setCredits] = useState(false)
  const [sending, setSending] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [browsing, setBrowsing] = useState(false)
  const pwa = usePwa()
  const savedRoutes = useLibrary()

  // Keyed on legs and pins, not on `doc`, so typing a name does not redraw the map.
  const route = useMemo(() => view(doc), [doc.anchors, doc.legs, s.tick])
  const profile = useMemo(() => buildProfile(route.pts), [route])
  const packed = useMemo(() => pack(doc), [doc, s.tick])
  const swim = doc.sport === 'swim'
  const hasRoute = doc.legs.length > 0
  const bike = doc.sport === 'road' || doc.sport === 'gravel' || doc.sport === 'mtb'

  const [pace, setPace] = usePace(doc.sport)
  const time = useMemo(() => timeline(profile, doc.sport, pace), [profile, doc.sport, pace])
  const climbs = useMemo(() => (swim ? [] : findClimbs(profile.samples, bike)), [profile, swim, bike])
  const notes = useMemo(() => placeNotes(doc.notes, route.pts), [doc.notes, route])
  const secondsAt = (d: number) => {
    const i = Math.round((d / profile.total) * (time.at.length - 1))
    return time.at[i] ?? (d / profile.total) * time.total
  }

  const [tab, setTab] = useState<Tab>('climbs')
  const [editing, setEditing] = useState<string | null>(null)
  const openNotes = () => {
    setTab('notes')
    setOpen(true)
  }
  const addNote = (pin: string) => {
    const id = actions.addNote(pin)
    if (!id) return
    setEditing(id)
    openNotes()
  }

  // Results belong to one line; a changed route needs a new search.
  const [waterFor, setWaterFor] = useState<{ route: unknown; result: WaterState }>({ route: null, result: null })
  const water = waterFor.route === route ? waterFor.result : null
  const searchWater = async () => {
    setWaterFor({ route, result: 'loading' })
    const result = await findWater(route.pts).catch((): WaterState => 'fail')
    setWaterFor((w) => (w.route === route ? { route, result } : w))
  }

  const [planning, setPlanning] = useState(false)
  const [loops, setLoops] = useState<Loop[]>([])
  const [activeLoop, setActiveLoop] = useState(0)
  const fromPin = doc.anchors.length > 0
  const plan = useMemo(
    () => (planning ? { loops, active: activeLoop, fromPin } : null),
    [planning, loops, activeLoop, fromPin],
  )
  const startPlanning = () => {
    actions.select(null)
    setLoops([])
    setOpen(false)
    setPlanning(true)
  }
  const loopStart = (): LngLat => {
    if (route.anchors[0]) return route.anchors[0].shown
    const c = map.current!.unproject(openCentre())
    return [c.lng, c.lat]
  }
  const useLoop = (l: Loop) => {
    setPlanning(false)
    actions.importTrack('', l.pts)
  }
  // Open water has no paths to loop on.
  useEffect(() => {
    if (swim) setPlanning(false)
  }, [swim])
  const showClimb = (c: Climb) => {
    const cum = cumulative(route.pts)
    const part = Array.from({ length: 20 }, (_, i) => pointAt(route.pts, cum, c.from + (c.length * i) / 19))
    const [w, so, e, n] = bounds(part)
    map.current?.fitBounds([w, so, e, n], { padding: framePadding(), maxZoom: 15.5, duration: 800 })
  }
  const goTo = (at: LngLat) =>
    map.current?.easeTo({ center: at, zoom: Math.max(15, map.current.getZoom()), offset: openOffset() })

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(id)
  }, [toast])

  const openCode = async (code: string, saved?: string) => {
    try {
      const shared = await decodeRoute(code)
      setPlanning(false)
      actions.load(shared, saved)
      // The coach's instructions should not hide behind a closed sheet.
      if (shared.notes?.length) openNotes()
    } catch {
      setToast(t.badLink)
    }
  }
  const save = async () => {
    if (!packed) return
    try {
      actions.setSaved(await library.save(packed, profile.gain, doc.saved))
      setToast(t.saved)
    } catch {
      setToast(t.saveFull)
    }
  }
  useEffect(() => {
    const warn = () => setToast(t.offline)
    addEventListener('offline', warn)
    return () => removeEventListener('offline', warn)
  }, [t])

  // Restore the draft first, then a shared link on top, so undo brings the draft back.
  const booted = useRef(false)
  useEffect(() => {
    const openHash = async () => {
      const code = location.hash.match(/^#r=(.+)$/)?.[1]
      if (!code) return
      await openCode(code)
      history.replaceState(null, '', location.pathname + location.search)
    }
    const boot = async () => {
      if (booted.current) return
      booted.current = true
      const draft = localStorage.getItem(DRAFT)
      if (draft) {
        const saved = localStorage.getItem(DRAFT_SAVED) ?? undefined
        await decodeRoute(draft).then(
          (d) => actions.load(d, library.has(saved) ? saved : undefined),
          () => localStorage.removeItem(DRAFT),
        )
      }
      await openHash()
      // A GPX double-clicked on a computer where the app is installed arrives here.
      const { launchQueue } = window as { launchQueue?: { setConsumer: (f: (p: LaunchParams) => void) => void } }
      launchQueue?.setConsumer(async ({ files, targetURL }) => {
        if (files?.length) openFile(await files[0].getFile())
        else if (targetURL?.includes('#r=')) location.hash = new URL(targetURL).hash
      })
    }
    boot()
    addEventListener('hashchange', openHash)
    return () => removeEventListener('hashchange', openHash)
  }, [])
  useEffect(() => {
    if (!booted.current) return
    if (doc.saved) localStorage.setItem(DRAFT_SAVED, doc.saved)
    else localStorage.removeItem(DRAFT_SAVED)
  }, [doc.saved])
  useEffect(() => {
    if (!booted.current) return
    const id = setTimeout(async () => {
      if (packed) localStorage.setItem(DRAFT, await encodeRoute(packed, 20000, 0))
      else if (!getState().doc.anchors.length && getState().past.length) localStorage.removeItem(DRAFT)
    }, 500)
    return () => clearTimeout(id)
  }, [packed, doc.anchors.length])

  const openFile = async (f?: File) => {
    if (!f) return
    try {
      const { name, pts, notes } = parseGpx(await f.text())
      await actions.importTrack(name || f.name.replace(/\.gpx$/i, ''), pts, notes)
    } catch {
      setToast(t.badFile)
    }
  }

  const copyLink = useCallback(async () => {
    const p = pack(getState().doc)
    if (!p) return
    const url = encodeRoute(p).then((c) => `${location.origin}${location.pathname}#r=${c}`)
    try {
      // Safari only allows clipboard writes that start inside the tap, hence the promise.
      await navigator.clipboard.write([
        new ClipboardItem({ 'text/plain': url.then((u) => new Blob([u], { type: 'text/plain' })) }),
      ])
      setToast(t.copied)
    } catch {
      prompt(t.copy, await url)
    }
  }, [t])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, dialog')) return
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (mod && (k === 'z' || k === 'y')) {
        e.preventDefault()
        if (k === 'y' || e.shiftKey) actions.redo()
        else actions.undo()
      }
      if (k === 'delete' || k === 'backspace') getState().selected && actions.remove(getState().selected!)
      else if (k === 'escape') actions.select(null)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  const toggleTheme = () => {
    const next = theme === 'night' ? 'day' : 'night'
    localStorage.setItem('gpxsketch.theme', next)
    setTheme(next)
  }
  const toggleTerrain = () => {
    setTerrain(!terrain)
    map.current?.easeTo({ pitch: terrain ? 0 : 60, bearing: terrain ? 0 : map.current.getBearing(), duration: 900 })
  }
  const locate = () =>
    navigator.geolocation.getCurrentPosition(
      (p) => map.current?.flyTo({ center: [p.coords.longitude, p.coords.latitude], zoom: 14.5, offset: openOffset() }),
      () => setToast(t.noLocation),
      { enableHighAccuracy: true, timeout: 10000 },
    )

  const swipe = useRef(0)
  const Sports = (
    <div className="sports" role="group">
      {SPORTS.map(({ id }) => (
        <button type="button" key={id} aria-pressed={doc.sport === id} onClick={() => actions.setSport(id)}>
          {SPORT_ICON[id]}
          {t[id]}
        </button>
      ))}
    </div>
  )
  const Tools = (
    <div className="tools">
      <button
        type="button"
        className="icon"
        aria-label={t.undo}
        title={`${t.undo} (Ctrl+Z)`}
        disabled={!s.past.length}
        onClick={actions.undo}
      >
        <Undo2 size={20} />
      </button>
      <button
        type="button"
        className="icon"
        aria-label={t.redo}
        title={`${t.redo} (Ctrl+Y)`}
        disabled={!s.future.length}
        onClick={actions.redo}
      >
        <Redo2 size={20} />
      </button>
      {/* On the phone the full list of actions is hidden until the sheet is opened. */}
      {!wide && !(open && hasRoute) && doc.anchors.length > 0 && (
        <button type="button" className="icon" aria-label={t.clear} title={t.clear} onClick={actions.clear}>
          <Trash2 size={20} />
        </button>
      )}
      {!swim && (
        <button type="button" className="snap" aria-pressed={s.snap} onClick={() => actions.setSnap(!s.snap)}>
          {s.snap ? <Magnet size={18} /> : <PencilLine size={18} />}
          {s.snap ? t.snap : t.free}
        </button>
      )}
    </div>
  )
  const Name = (
    <input
      className="name"
      value={doc.name}
      onChange={(e) => actions.setName(e.target.value)}
      placeholder={t.namePh}
      aria-label={t.namePh}
      maxLength={120}
    />
  )
  const Edit = (
    <div className="edit">
      <button type="button" disabled={!packed} onClick={save}>
        <Bookmark size={18} fill={doc.saved ? 'currentColor' : 'none'} />
        {t.save}
      </button>
      <button type="button" onClick={() => setBrowsing(true)}>
        <Library size={18} />
        {t.myRoutes}
      </button>
      <button type="button" onClick={actions.closeLoop}>
        <Repeat size={18} />
        {t.loop}
      </button>
      <button type="button" disabled={!packed} onClick={actions.outAndBack}>
        <Route size={18} />
        {t.back}
      </button>
      <button type="button" disabled={!packed} onClick={actions.reverse}>
        <FlipHorizontal2 size={18} />
        {t.reverse}
      </button>
      <button type="button" onClick={() => fileInput.current!.click()}>
        <FolderOpen size={18} />
        {t.open}
      </button>
      <button type="button" onClick={actions.clear}>
        <Trash2 size={18} />
        {t.clear}
      </button>
      {!swim && (
        <button type="button" onClick={startPlanning}>
          <Sparkles size={18} />
          {t.suggest}
        </button>
      )}
    </div>
  )
  const Empty = (
    <div className="empty">
      <h1>{t.emptyTitle}</h1>
      <p>{swim ? t.emptySwim : t.emptyBody}</p>
      <div className="cta">
        {!swim && (
          <button type="button" className="btn primary" onClick={startPlanning}>
            <Sparkles size={18} />
            {t.suggest}
          </button>
        )}
        <button type="button" className="btn" onClick={() => fileInput.current!.click()}>
          <FolderOpen size={18} />
          {t.open}
        </button>
      </div>
      <button type="button" className="mine" onClick={() => setBrowsing(true)}>
        <Library size={18} />
        {t.myRoutes}
        {savedRoutes.length > 0 && <small>{savedRoutes.length}</small>}
      </button>
    </div>
  )
  const Numbers = <Stats profile={profile} seconds={time.total} t={t} lang={lang} />
  const Pace = <PaceControl sport={doc.sport} pace={pace} onPace={setPace} t={t} />
  const Details = (
    <Insights
      tab={tab}
      onTab={setTab}
      climbs={climbs}
      notes={notes}
      water={water}
      swim={swim}
      editing={editing}
      secondsAt={secondsAt}
      onClimb={showClimb}
      onPlace={goTo}
      onWater={searchWater}
    />
  )
  const Planner = planning && (
    <LoopPlanner
      sport={doc.sport}
      pace={pace}
      fromPin={fromPin}
      start={loopStart}
      loops={loops}
      active={activeLoop}
      onLoops={setLoops}
      onActive={setActiveLoop}
      onUse={useLoop}
      onClose={() => setPlanning(false)}
    />
  )
  const Trouble = route.failed ? (
    <div className="trouble" role="alert">
      <p>{t.failed}</p>
      <button type="button" className="btn" onClick={actions.retry}>
        {t.retry}
      </button>
      <button type="button" className="btn" onClick={actions.straightenFailed}>
        {t.straight}
      </button>
    </div>
  ) : null
  const Cta = (
    <div className="cta">
      <button type="button" className="btn primary" disabled={!packed} onClick={() => setSending(true)}>
        <Watch size={18} />
        {route.pending ? t.routing : t.send}
      </button>
      <button type="button" className="btn" disabled={!packed} aria-label={t.copy} title={t.copy} onClick={copyLink}>
        <Link size={18} />
        {wide && t.copy}
      </button>
    </div>
  )
  const chart = (h: number) =>
    swim || !hasRoute ? null : profile.samples.length ? (
      <ProfileChart
        profile={profile}
        height={h}
        sport={doc.sport}
        pace={pace}
        at={time.at}
        climbs={climbs}
        notes={notes}
      />
    ) : route.pending || route.failed ? (
      <div className="profile idle" style={{ height: h }} />
    ) : (
      <p className="hint">{t.noProfile}</p>
    )
  const Brand = (
    <div className="brand">
      <svg viewBox="8 10 50 40" width="30" height="24" aria-hidden="true">
        <g fill="none" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 46 20 40" stroke="#5fe3a1" />
          <path d="M20 40 27 27" stroke="#ffd23f" />
          <path d="M27 27 36 14" stroke="#f2424f" />
          <path d="M36 14 43 32 54 46" stroke="#4fb3ff" />
        </g>
      </svg>
      <span>gpxsketch</span>
    </div>
  )
  const Lang = (
    <button
      type="button"
      className="lang"
      lang={lang === 'tr' ? 'en' : 'tr'}
      onClick={() => setLang(lang === 'tr' ? 'en' : 'tr')}
    >
      {lang === 'tr' ? 'English' : 'Türkçe'}
    </button>
  )
  const SearchBox = (
    <Search
      center={() =>
        map.current && {
          ...map.current.getCenter(),
          lng: map.current.getCenter().lng,
          lat: map.current.getCenter().lat,
          zoom: map.current.getZoom(),
        }
      }
      onPick={(h) =>
        h.extent
          ? map.current?.fitBounds(h.extent, { padding: framePadding(), maxZoom: 15 })
          : map.current?.flyTo({ center: h.at, zoom: 14, offset: openOffset() })
      }
    />
  )

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: file drop target; the "Open GPX" button does the same by keyboard
    <div
      className={wide ? 'app wide' : 'app'}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(e) => e.relatedTarget === null && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        openFile(e.dataTransfer.files[0])
      }}
    >
      <MapView
        theme={theme}
        terrain={terrain}
        route={route}
        profile={profile}
        swim={swim}
        frame={s.frame}
        selected={s.selected}
        notes={notes}
        water={Array.isArray(water) ? water : NO_WATER}
        planning={plan}
        onNote={addNote}
        onNoteOpen={openNotes}
        onOption={setActiveLoop}
        onReady={(m) => {
          map.current = m
        }}
      />

      <div className="map-tools">
        <button type="button" className="icon" aria-label={t.locate} title={t.locate} onClick={locate}>
          <LocateFixed size={20} />
        </button>
        <button
          type="button"
          className="icon"
          aria-label={t.terrain}
          title={t.terrain}
          aria-pressed={terrain}
          onClick={toggleTerrain}
        >
          <Box size={20} />
        </button>
        <button type="button" className="icon" aria-label={t.layers} title={t.layers} onClick={toggleTheme}>
          <SunMoon size={20} />
        </button>
        {!wide && (
          <button
            type="button"
            className="icon info"
            aria-label={t.credits}
            aria-expanded={credits}
            onClick={() => setCredits(!credits)}
          >
            <Info size={16} />
          </button>
        )}
      </div>
      {(wide || credits) && <Credits />}

      {wide ? (
        <>
          <aside className="panel">
            <div className="row">
              {Brand}
              {Lang}
            </div>
            {SearchBox}
            {Sports}
            {Planner ? (
              Planner
            ) : hasRoute ? (
              <>
                {Name}
                {Numbers}
                {Trouble}
                {Pace}
                {Tools}
                {Edit}
                {Cta}
              </>
            ) : (
              <>
                {Empty}
                {Tools}
              </>
            )}
          </aside>
          {hasRoute && !planning && (
            <section className={swim ? 'dock only' : 'dock'}>
              {!swim && <div>{chart(172)}</div>}
              {Details}
            </section>
          )}
        </>
      ) : (
        <>
          <div className="top">
            {SearchBox}
            {Sports}
          </div>
          <section className={open ? 'sheet open' : 'sheet'}>
            {hasRoute && !planning && (
              <button
                type="button"
                className="handle"
                aria-expanded={open}
                aria-label={t.more}
                onClick={() => setOpen(!open)}
                onTouchStart={(e) => {
                  swipe.current = e.touches[0].clientY
                }}
                onTouchEnd={(e) => {
                  const dy = e.changedTouches[0].clientY - swipe.current
                  if (Math.abs(dy) < 25) return
                  e.preventDefault()
                  setOpen(dy < 0)
                }}
              >
                <ChevronUp size={20} />
              </button>
            )}
            {Planner ? (
              Planner
            ) : hasRoute ? (
              <>
                {Numbers}
                {Trouble}
                {chart(96)}
                {open && (
                  <>
                    {Name}
                    {Pace}
                    {Details}
                    {Edit}
                  </>
                )}
                {Tools}
                {Cta}
              </>
            ) : (
              <>
                {Empty}
                {Tools}
              </>
            )}
            {(open || !hasRoute) && !planning && (
              <div className="row foot">
                {Brand}
                {Lang}
              </div>
            )}
          </section>
        </>
      )}

      {sending && packed && <SendDialog route={packed} onClose={() => setSending(false)} onCopy={copyLink} />}
      {browsing && (
        <LibraryDialog
          current={doc.saved}
          onOpen={(r: Saved) => openCode(r.code, r.id)}
          onLink={(code) => openCode(code)}
          onClose={() => setBrowsing(false)}
        />
      )}
      {pwa.update && (
        <div className="update" role="status">
          {t.newVersion}
          <button type="button" onClick={applyUpdate}>
            {t.reload}
          </button>
          <button type="button" className="later" aria-label={t.close} onClick={dismissUpdate}>
            <X size={18} />
          </button>
        </div>
      )}
      {dragging && <div className="drop">{t.drop}</div>}
      {toast && (
        <div className="toast" role="status" popover="manual" ref={showOnTop}>
          {toast}
          <button type="button" className="icon" aria-label={t.close} onClick={() => setToast(null)}>
            <X size={16} />
          </button>
        </div>
      )}
      <input
        ref={fileInput}
        type="file"
        accept=".gpx,application/gpx+xml,application/xml,text/xml"
        hidden
        onChange={(e) => {
          openFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />
    </div>
  )
}
