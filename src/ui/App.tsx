import {
  Bike,
  Box,
  ChevronUp,
  FlipHorizontal2,
  FolderOpen,
  Footprints,
  Info,
  Link,
  LocateFixed,
  Magnet,
  Mountain,
  PencilLine,
  Redo2,
  Repeat,
  Route,
  SunMoon,
  Trash2,
  Undo2,
  Watch,
  Waves,
  X,
} from 'lucide-react'
import type { Map as MlMap } from 'maplibre-gl'
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { parseGpx } from '../lib/gpx'
import { km, setLang, useT } from '../lib/i18n'
import { buildProfile } from '../lib/profile'
import { decodeRoute, encodeRoute } from '../lib/share'
import { SPORTS, type Sport } from '../lib/sports'
import { actions, getState, pack, useStore, view } from '../lib/store'
import { Credits } from './Credits'
import { framePadding, MapView } from './MapView'
import type { Theme } from './mapStyle'
import { ProfileChart } from './ProfileChart'
import { Search } from './Search'
import { SendDialog } from './SendDialog'

const DRAFT = 'gpxsketch.draft'
const SPORT_ICON: Record<Sport, ReactNode> = {
  run: <Footprints size={18} />,
  trail: <Mountain size={18} />,
  road: <Bike size={18} />,
  gravel: <Bike size={18} />,
  mtb: <Bike size={18} />,
  swim: <Waves size={18} />,
}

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

  // Keyed on legs and pins, not on `doc`, so typing a name does not redraw the map.
  const route = useMemo(() => view(doc), [doc.anchors, doc.legs, s.tick])
  const profile = useMemo(() => buildProfile(route.pts), [route])
  const packed = useMemo(() => pack(doc), [doc, s.tick])
  const swim = doc.sport === 'swim'
  const hasRoute = doc.legs.length > 0

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(id)
  }, [toast])

  // Restore the draft first, then a shared link on top, so undo brings the draft back.
  const booted = useRef(false)
  useEffect(() => {
    const openHash = async () => {
      const code = location.hash.match(/^#r=(.+)$/)?.[1]
      if (!code) return
      try {
        actions.load(await decodeRoute(code))
      } catch {
        setToast(t.badLink)
      }
      history.replaceState(null, '', location.pathname + location.search)
    }
    const boot = async () => {
      if (booted.current) return
      booted.current = true
      const draft = localStorage.getItem(DRAFT)
      if (draft) await decodeRoute(draft).then(actions.load, () => localStorage.removeItem(DRAFT))
      await openHash()
    }
    boot()
    addEventListener('hashchange', openHash)
    return () => removeEventListener('hashchange', openHash)
  }, [])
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
      const { name, pts } = parseGpx(await f.text())
      await actions.importTrack(name || f.name.replace(/\.gpx$/i, ''), pts)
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
      (p) =>
        map.current?.flyTo({ center: [p.coords.longitude, p.coords.latitude], zoom: 14.5, padding: framePadding() }),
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
  const Stats = (
    <dl className="stats">
      <div className="lead">
        <dt>{t.distance}</dt>
        <dd>
          {km(profile.total, lang)}
          <small>km</small>
        </dd>
      </div>
      {swim ? (
        <div>
          <dt>{t.points}</dt>
          <dd>{doc.anchors.length}</dd>
        </div>
      ) : profile.samples.length ? (
        <>
          <div>
            <dt>{t.gain}</dt>
            <dd>
              {Math.round(profile.gain)}
              <small>m</small>
            </dd>
          </div>
          <div>
            <dt>{t.loss}</dt>
            <dd>
              {Math.round(profile.loss)}
              <small>m</small>
            </dd>
          </div>
          <div>
            <dt>{t.steepest}</dt>
            <dd>
              {Math.max(0, Math.round(profile.maxGrade))}
              <small>%</small>
            </dd>
          </div>
        </>
      ) : null}
    </dl>
  )
  const Edit = (
    <div className="edit">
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
    </div>
  )
  const Empty = (
    <div className="empty">
      <h1>{t.emptyTitle}</h1>
      <p>{swim ? t.emptySwim : t.emptyBody}</p>
      <button type="button" className="btn" onClick={() => fileInput.current!.click()}>
        <FolderOpen size={18} />
        {t.open}
      </button>
    </div>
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
      <ProfileChart profile={profile} height={h} />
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
          : map.current?.flyTo({ center: h.at, zoom: 14 })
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
            {hasRoute ? (
              <>
                {Name}
                {Stats}
                {Trouble}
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
          {hasRoute && !swim && <section className="dock">{chart(150)}</section>}
        </>
      ) : (
        <>
          <div className="top">
            {SearchBox}
            {Sports}
          </div>
          <section className={open ? 'sheet open' : 'sheet'}>
            {hasRoute && (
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
            {hasRoute ? (
              <>
                {Stats}
                {Trouble}
                {chart(96)}
                {open && (
                  <>
                    {Name}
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
            {(open || !hasRoute) && (
              <div className="row foot">
                {Brand}
                {Lang}
              </div>
            )}
          </section>
        </>
      )}

      {sending && packed && <SendDialog route={packed} onClose={() => setSending(false)} onCopy={copyLink} />}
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
