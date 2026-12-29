import { Minus, Plus } from 'lucide-react'
import type { useT } from '../lib/i18n'
import { km } from '../lib/i18n'
import { PACE, showPace, speedAt } from '../lib/pace'
import type { Profile } from '../lib/profile'
import type { Sport } from '../lib/sports'

type T = ReturnType<typeof useT>['t']

/** Estimates are rounded to the minute: showing seconds would promise too much. */
export const duration = (s: number, t: T) => {
  const m = Math.max(1, Math.round(s / 60))
  return m < 60 ? `${m} ${t.min}` : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} ${t.hour}`
}

const Cell = ({ label, value, unit }: { label: string; value: string | number; unit?: string }) => (
  <div>
    <dt>{label}</dt>
    <dd>
      {value}
      {unit && <small>{unit}</small>}
    </dd>
  </div>
)

export function Stats({ profile, seconds, t, lang }: { profile: Profile; seconds: number; t: T; lang: 'tr' | 'en' }) {
  const [time, unit] = duration(seconds, t).split(' ')
  return (
    <dl className="stats">
      <div className="lead">
        <dt>{t.distance}</dt>
        <dd>
          {km(profile.total, lang)}
          <small>km</small>
        </dd>
      </div>
      <Cell label={t.time} value={time} unit={unit} />
      {profile.samples.length > 0 && (
        <>
          <Cell label={t.gain} value={Math.round(profile.gain)} unit="m" />
          <Cell label={t.loss} value={Math.round(profile.loss)} unit="m" />
        </>
      )}
    </dl>
  )
}

export function PaceControl(p: { sport: Sport; pace: number; onPace: (v: number) => void; t: T }) {
  const { unit, step, min, max } = PACE[p.sport]
  const slower = unit === 'kmh' ? -step : step
  const change = (by: number) => p.onPace(Math.max(min, Math.min(max, p.pace + by)))
  return (
    <div className="pace">
      <span>{unit === 'kmh' ? p.t.flatSpeed : p.sport === 'swim' ? p.t.swimPace : p.t.flatPace}</span>
      <button type="button" className="icon" aria-label={p.t.slower} onClick={() => change(slower)}>
        <Minus size={18} />
      </button>
      <output>{showPace(p.sport, speedAt(p.sport, p.pace, 0))}</output>
      <button type="button" className="icon" aria-label={p.t.faster} onClick={() => change(-slower)}>
        <Plus size={18} />
      </button>
    </div>
  )
}
