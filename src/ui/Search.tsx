import { Search as Icon, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useT } from '../lib/i18n'

type Hit = { name: string; where: string; at: [number, number]; extent?: [number, number, number, number] }

type Feature = {
  properties: Partial<Record<'name' | 'street' | 'city' | 'county' | 'state' | 'country', string>> & {
    extent?: number[]
  }
  geometry: { coordinates: [number, number] }
}

export function Search({
  center,
  onPick,
}: {
  center: () => { lng: number; lat: number; zoom: number } | null
  onPick: (h: Hit) => void
}) {
  const { t } = useT()
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[] | 'fail' | null>(null)

  useEffect(() => {
    if (q.trim().length < 2) return setHits(null)
    const ctl = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const u = new URLSearchParams({ q: q.trim(), limit: '6' })
        const c = center()
        if (c) {
          u.set('lat', c.lat.toFixed(2))
          u.set('lon', c.lng.toFixed(2))
        }
        const res = await fetch(`https://photon.komoot.io/api/?${u}`, { signal: ctl.signal })
        if (!res.ok) throw new Error()
        const { features } = await res.json()
        setHits(
          (features as Feature[])
            .map((f): Hit => {
              const p = f.properties
              const e = p.extent
              return {
                name: p.name ?? p.street ?? '',
                where: [...new Set([p.city, p.county, p.state, p.country])].filter((v) => v && v !== p.name).join(', '),
                at: f.geometry.coordinates,
                extent: e && [e[0], e[3], e[2], e[1]],
              }
            })
            .filter((h: Hit) => h.name),
        )
      } catch {
        if (!ctl.signal.aborted) setHits('fail')
      }
    }, 350)
    return () => {
      clearTimeout(timer)
      ctl.abort()
    }
  }, [q])

  const pick = (h: Hit) => {
    onPick(h)
    setQ('')
    ;(document.activeElement as HTMLElement | null)?.blur()
  }
  return (
    <form
      className="search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        if (Array.isArray(hits) && hits[0]) pick(hits[0])
      }}
    >
      <Icon size={18} />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t.search}
        aria-label={t.search}
        enterKeyHint="search"
      />
      {q && (
        <button type="button" className="icon" aria-label={t.close} onClick={() => setQ('')}>
          <X size={18} />
        </button>
      )}
      {hits && (
        <ul>
          {hits === 'fail' ? (
            <li className="note">{t.searchFail}</li>
          ) : !hits.length ? (
            <li className="note">{t.noResults}</li>
          ) : (
            hits.map((h) => (
              <li key={`${h.at}`}>
                <button type="button" onClick={() => pick(h)}>
                  <b>{h.name}</b>
                  <span>{h.where}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </form>
  )
}
