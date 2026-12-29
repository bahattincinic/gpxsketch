import { Droplets, MessageSquare, Trash2, TrendingUp } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { Climb } from '../lib/climbs'
import { km, useT } from '../lib/i18n'
import type { Note } from '../lib/notes'
import { clock } from '../lib/pace'
import { NOTE_LENGTH } from '../lib/share'
import { actions, hover } from '../lib/store'
import type { Water } from '../lib/water'

export type Tab = 'climbs' | 'notes' | 'water'
export type WaterState = Water[] | 'loading' | 'fail' | null

type Props = {
  tab: Tab
  onTab: (t: Tab) => void
  climbs: Climb[]
  notes: Note[]
  water: WaterState
  swim: boolean
  /** The note that was just added and should take the keyboard. */
  editing: string | null
  secondsAt: (d: number) => number
  onClimb: (c: Climb) => void
  onPlace: (at: [number, number]) => void
  onWater: () => void
}

function NoteRow({
  note,
  focus,
  time,
  onPlace,
}: {
  note: Note
  focus: boolean
  time: string
  onPlace: Props['onPlace']
}) {
  const { t, lang } = useT()
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (focus) input.current?.focus()
  }, [focus])
  return (
    <li className="note-row">
      <button type="button" className="where" onClick={() => onPlace(note.at)}>
        <b>{km(note.d, lang)}</b>
        <span>{time}</span>
      </button>
      <div>
        <input
          ref={input}
          value={note.text}
          maxLength={NOTE_LENGTH}
          placeholder={t.notePh}
          aria-label={`${t.note} ${km(note.d, lang)} km`}
          onChange={(e) => actions.setNote(note.id, e.target.value)}
        />
        {!note.text && (
          <div className="chips">
            {t.notePresets.map((p) => (
              <button type="button" key={p} onClick={() => actions.setNote(note.id, p)}>
                {p}
              </button>
            ))}
          </div>
        )}
      </div>
      <button type="button" className="icon" aria-label={t.delNote} onClick={() => actions.removeNote(note.id)}>
        <Trash2 size={16} />
      </button>
    </li>
  )
}

export function Insights(p: Props) {
  const { t, lang } = useT()
  const tabs: [Tab, string, number | null, typeof Droplets][] = [
    ['climbs', t.climbs, p.climbs.length, TrendingUp],
    ['notes', t.notes, p.notes.length, MessageSquare],
    ['water', t.water, Array.isArray(p.water) ? p.water.length : null, Droplets],
  ]
  const shown = p.swim ? tabs.filter(([id]) => id === 'notes') : tabs
  const tab = p.swim ? 'notes' : p.tab
  return (
    <div className="insights">
      <div className="tabs" role="tablist">
        {shown.map(([id, label, count, Icon]) => (
          <button type="button" key={id} role="tab" aria-selected={tab === id} onClick={() => p.onTab(id)}>
            <Icon size={16} />
            {label}
            {count ? <small>{count}</small> : null}
          </button>
        ))}
      </div>
      <div className="list" role="tabpanel">
        {tab === 'climbs' &&
          (p.climbs.length ? (
            <ol>
              {p.climbs.map((c, i) => (
                <li key={c.from}>
                  <button
                    type="button"
                    className="climb"
                    onClick={() => p.onClimb(c)}
                    onPointerEnter={(e) => e.pointerType === 'mouse' && hover.set(c.from)}
                    onPointerLeave={() => hover.set(null)}
                  >
                    <b>{i + 1}</b>
                    <span>
                      {km(c.from, lang)} – {km(c.to, lang)} km
                    </span>
                    <strong>
                      {Math.round(c.gain)} m <i>{c.grade.toFixed(1).replace('.', lang === 'tr' ? ',' : '.')}%</i>
                    </strong>
                    {c.category && <em>{c.category === 'HC' ? 'HC' : `Cat ${c.category}`}</em>}
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="hint">{t.noClimbs}</p>
          ))}
        {tab === 'notes' && (
          <>
            <ul>
              {p.notes.map((n) => (
                <NoteRow
                  key={n.id}
                  note={n}
                  focus={p.editing === n.id}
                  time={clock(p.secondsAt(n.d))}
                  onPlace={p.onPlace}
                />
              ))}
            </ul>
            <p className="hint">{t.noteHow}</p>
          </>
        )}
        {tab === 'water' &&
          (p.water === 'loading' ? (
            <p className="hint" role="status">
              {t.waterLoading}
            </p>
          ) : Array.isArray(p.water) ? (
            <>
              <ul>
                {p.water.map((w) => (
                  <li key={w.id}>
                    <button type="button" className="climb" onClick={() => p.onPlace(w.at)}>
                      <b>{km(w.d, lang)}</b>
                      <span>{w.name || t.tap}</span>
                      <strong>
                        <i>{t.offRoute(Math.round(w.off))}</i>
                      </strong>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="hint">{p.water.length ? t.waterNote : t.noWater}</p>
            </>
          ) : (
            <>
              <p className="hint">{p.water === 'fail' ? t.waterFail : t.waterHow}</p>
              <button type="button" className="btn" onClick={p.onWater}>
                <Droplets size={18} />
                {p.water === 'fail' ? t.retry : t.findWater}
              </button>
            </>
          ))}
      </div>
    </div>
  )
}
