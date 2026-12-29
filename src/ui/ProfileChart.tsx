import { useEffect, useMemo, useRef, useState } from 'react'
import type { Climb } from '../lib/climbs'
import { km, useT } from '../lib/i18n'
import type { Note } from '../lib/notes'
import { clock, showPace, speedAt } from '../lib/pace'
import { gradeColor, type Profile } from '../lib/profile'
import type { Sport } from '../lib/sports'
import { hover, useHover } from '../lib/store'

type Props = {
  profile: Profile
  height: number
  sport: Sport
  pace: number
  /** Seconds from the start at each sample. */
  at: number[]
  climbs: Climb[]
  notes: Note[]
}

export function ProfileChart({ profile, height, sport, pace, at, climbs, notes }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const { lang } = useT()
  const d = useHover()
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    ro.observe(box.current!)
    return () => ro.disconnect()
  }, [])

  const { samples, total, min, max } = profile
  const TOP = 26
  const BASE = height - 16
  // Never stretch a flat route into fake mountains: at least 60 m of vertical range.
  const range = Math.max(60, max - min)
  const x = (m: number) => (m / total) * width
  const y = (e: number) => BASE - 6 - ((e - min) / range) * (BASE - 6 - TOP)

  const shape = useMemo(() => {
    if (!width || !samples.length) return null
    const areas: { color: string; path: string }[] = []
    let from = 0
    for (let i = 1; i < samples.length; i++) {
      const color = gradeColor(samples[from].grade)
      const end = i === samples.length - 1
      if (!end && gradeColor(samples[i].grade) === color) continue
      const run = samples.slice(from, i + 1)
      areas.push({
        color,
        path:
          `M${x(run[0].d)},${BASE}` +
          run.map((s) => `L${x(s.d)},${y(s.ele)}`).join('') +
          `L${x(run[run.length - 1].d)},${BASE}Z`,
      })
      from = i
    }
    return { areas, ridge: `M${samples.map((s) => `${x(s.d)},${y(s.ele)}`).join('L')}` }
  }, [profile, width, height])

  const steps = [1, 2, 5, 10, 20, 50, 100, 200].map((k) => k * 1000)
  const tick = steps.find((s) => total / s <= Math.max(3, width / 70)) ?? 500000
  const ticks = Array.from({ length: Math.floor(total / tick) }, (_, i) => (i + 1) * tick).filter(
    (v) => x(v) < width - 14,
  )

  const index = (m: number) => Math.max(0, Math.min(samples.length - 1, Math.round((m / total) * (samples.length - 1))))
  const cur = d != null && samples.length ? samples[index(d)] : null
  const scrub = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    hover.set(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * total)
  }

  return (
    <div
      ref={box}
      className="profile"
      style={{ height }}
      onPointerDown={scrub}
      onPointerMove={scrub}
      onPointerLeave={() => hover.set(null)}
      onPointerUp={(e) => e.pointerType !== 'mouse' && hover.set(null)}
      onPointerCancel={() => hover.set(null)}
    >
      {shape && (
        <svg width={width} height={height} aria-hidden="true">
          {shape.areas.map((a) => (
            <path key={a.path} d={a.path} fill={a.color} opacity={0.82} />
          ))}
          <path d={shape.ridge} fill="none" stroke="var(--text)" strokeWidth={1.75} strokeLinejoin="round" />
          {ticks.map((v) => (
            <text key={v} x={x(v)} y={height - 2} textAnchor="middle" className="tick">
              {v / 1000}
            </text>
          ))}
          {!cur &&
            climbs.map((c, i) => (
              <text
                key={c.from}
                x={Math.min(width - 5, x(c.to))}
                y={y(samples[index(c.to)].ele) - 7}
                textAnchor="middle"
                className="peak"
              >
                {i + 1}
              </text>
            ))}
          {notes.map((n) => (
            <path key={n.id} d={`M${x(n.d)},${BASE - 9}l5,9h-10z`} className="flag" />
          ))}
          {cur ? (
            <>
              <line x1={x(cur.d)} x2={x(cur.d)} y1={TOP - 4} y2={BASE} stroke="var(--text)" strokeWidth={1.5} />
              <circle cx={x(cur.d)} cy={y(cur.ele)} r={5} fill="var(--text)" stroke="var(--ink)" strokeWidth={3} />
            </>
          ) : (
            <text x={0} y={13} className="tick">
              {Math.round(max)} m
            </text>
          )}
        </svg>
      )}
      {cur && (
        <div className="readout">
          <b>{km(cur.d, lang)} km</b>
          <b>{Math.round(cur.ele)} m</b>
          <b>
            <i style={{ background: gradeColor(cur.grade) }} />
            {Math.round(cur.grade) || 0}%
          </b>
          <b>{showPace(sport, speedAt(sport, pace, cur.grade))}</b>
          <b>{clock(at[index(cur.d)] ?? 0)}</b>
        </div>
      )}
    </div>
  )
}
