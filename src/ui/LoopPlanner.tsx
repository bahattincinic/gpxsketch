import { Minus, Plus, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { LngLat } from '../lib/geo'
import { km, useT } from '../lib/i18n'
import { type Loop, suggestLoops } from '../lib/loops'
import { timeline } from '../lib/pace'
import { buildProfile } from '../lib/profile'
import type { Sport } from '../lib/sports'
import { duration } from './Stats'

const PRESETS: Record<Sport, number[]> = {
  run: [5, 10, 15, 21],
  trail: [5, 10, 20, 30],
  road: [30, 50, 80, 120],
  gravel: [20, 40, 60, 100],
  mtb: [10, 20, 30, 50],
  swim: [],
}

type Props = {
  sport: Sport
  pace: number
  fromPin: boolean
  start: () => LngLat
  loops: Loop[]
  active: number
  onLoops: (l: Loop[]) => void
  onActive: (i: number) => void
  onUse: (l: Loop) => void
  onClose: () => void
}

export function LoopPlanner(p: Props) {
  const { t, lang } = useT()
  const [target, setTarget] = useState(() => PRESETS[p.sport][1])
  const [state, setState] = useState<'idle' | 'busy' | 'none'>('idle')
  const run = useRef(0)
  // Each new search turns the compass, so asking again gives new roads.
  const turn = useRef(20)

  const stop = () => {
    run.current++
  }
  useEffect(() => stop, [])
  // Loops for another sport use other roads: start over.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    stop()
    setTarget(PRESETS[p.sport][1])
    setState('idle')
    p.onLoops([])
  }, [p.sport])

  const search = async () => {
    const id = ++run.current
    const found: Loop[] = []
    setState('busy')
    p.onLoops([])
    p.onActive(0)
    const n = await suggestLoops(
      p.sport,
      p.start(),
      target * 1000,
      turn.current,
      (l) => {
        if (id !== run.current) return
        found.push(l)
        p.onLoops([...found])
      },
      () => id !== run.current,
    )
    if (id !== run.current) return
    turn.current += 47
    setState(n ? 'idle' : 'none')
  }
  const step = target >= 60 ? 5 : 1
  const change = (v: number) => setTarget(Math.max(1, Math.min(200, v)))

  return (
    <div className="planner">
      <div className="row">
        <h2>{t.loopTitle}</h2>
        <button type="button" className="icon" aria-label={t.close} onClick={p.onClose}>
          <X size={20} />
        </button>
      </div>
      <div className="target">
        <button type="button" className="icon" aria-label={t.shorter} onClick={() => change(target - step)}>
          <Minus size={20} />
        </button>
        <output>
          {target}
          <small>km</small>
        </output>
        <button type="button" className="icon" aria-label={t.longer} onClick={() => change(target + step)}>
          <Plus size={20} />
        </button>
      </div>
      <div className="chips">
        {PRESETS[p.sport].map((v) => (
          <button type="button" key={v} aria-pressed={v === target} onClick={() => setTarget(v)}>
            {v} km
          </button>
        ))}
      </div>
      {p.loops.length > 0 && (
        <div className="options">
          {p.loops.map((l, i) => {
            const profile = buildProfile(l.pts)
            return (
              <button type="button" key={l.metres} aria-pressed={p.active === i} onClick={() => p.onActive(i)}>
                <b>
                  {km(l.metres, lang)}
                  <small>km</small>
                </b>
                <span>↑ {Math.round(profile.gain)} m</span>
                <span>{duration(timeline(profile, p.sport, p.pace).total, t)}</span>
              </button>
            )
          })}
        </div>
      )}
      <p className="hint" role="status">
        {state === 'busy'
          ? t.loopBusy
          : state === 'none'
            ? t.loopNone
            : p.loops.length
              ? t.loopPick
              : p.fromPin
                ? t.loopFromPin
                : t.loopFromCentre}
      </p>
      <div className="cta">
        {p.loops.length > 0 && (
          <button type="button" className="btn primary" onClick={() => p.onUse(p.loops[p.active])}>
            {t.useLoop}
          </button>
        )}
        <button
          type="button"
          className={p.loops.length ? 'btn' : 'btn primary'}
          disabled={state === 'busy'}
          onClick={search}
        >
          <Sparkles size={18} />
          {p.loops.length ? t.loopAgain : t.loopGo}
        </button>
      </div>
    </div>
  )
}
