import { cumulative, nearestOnLine, type Pt, pointAt, simplifyIndices } from './geo'

import { MAX_NOTES, NOTE_LENGTH } from './share'

type RouteNote = { d: number; text: string }

const esc = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`)

export function toGpx(name: string, pts: Pt[], maxPoints = Infinity, notes: RouteNote[] = []): string {
  const kept = pts.length > maxPoints ? simplifyIndices(pts, maxPoints).map((i) => pts[i]) : pts
  const body = kept
    .map(([lng, lat, ele]) => {
      const e = ele == null ? '' : `<ele>${ele.toFixed(1)}</ele>`
      return `<trkpt lat="${lat.toFixed(6)}" lon="${lng.toFixed(6)}">${e}</trkpt>`
    })
    .join('\n')
  const cum = cumulative(pts)
  const marks = notes
    .filter((n) => n.text.trim())
    .map((n) => {
      const [lng, lat] = pointAt(pts, cum, n.d)
      return `<wpt lat="${lat.toFixed(6)}" lon="${lng.toFixed(6)}"><name>${esc(n.text.trim())}</name></wpt>\n`
    })
    .join('')
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="gpxsketch" xmlns="http://www.topografix.com/GPX/1/1">
<metadata><name>${esc(name)}</name></metadata>
${marks}<trk><name>${esc(name)}</name><trkseg>
${body}
</trkseg></trk>
</gpx>
`
}

export function parseGpx(xml: string): { name: string; pts: Pt[]; notes: RouteNote[] } {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) throw new Error('invalid-gpx')
  const all = (tag: string) => Array.from(doc.getElementsByTagNameNS('*', tag))
  const nodes = all('trkpt').length ? all('trkpt') : all('rtept')
  const pts: Pt[] = []
  for (const n of nodes) {
    const lat = parseFloat(n.getAttribute('lat') ?? '')
    const lng = parseFloat(n.getAttribute('lon') ?? '')
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue
    const e = parseFloat(n.getElementsByTagNameNS('*', 'ele')[0]?.textContent ?? '')
    const last = pts[pts.length - 1]
    if (last && last[0] === lng && last[1] === lat) continue
    pts.push([lng, lat, Number.isFinite(e) ? e : null])
  }
  if (pts.length < 2) throw new Error('empty-gpx')
  const holder = all('trk')[0] ?? all('rte')[0] ?? all('metadata')[0]
  const name =
    Array.from(holder?.children ?? [])
      .find((c) => c.localName === 'name')
      ?.textContent?.trim() ?? ''
  const cum = cumulative(pts)
  const notes: RouteNote[] = []
  for (const w of all('wpt')) {
    const text = w.getElementsByTagNameNS('*', 'name')[0]?.textContent?.trim()
    const at: [number, number] = [parseFloat(w.getAttribute('lon') ?? ''), parseFloat(w.getAttribute('lat') ?? '')]
    if (!text || !at.every(Number.isFinite)) continue
    const hit = nearestOnLine(pts, at)
    // Waypoints far from the track belong to something else.
    if (!hit || hit.d > 200) continue
    notes.push({ d: cum[hit.index] + (cum[hit.index + 1] - cum[hit.index]) * hit.t, text: text.slice(0, NOTE_LENGTH) })
  }
  return { name, pts, notes: notes.slice(0, MAX_NOTES) }
}

export const fileName = (name: string) =>
  `${
    name
      .trim()
      .replace(/[\\/:*?"<>|\s]+/g, '-')
      .replace(/^[-.]+|[-.]+$/g, '')
      .slice(0, 60) || 'gpxsketch'
  }.gpx`
