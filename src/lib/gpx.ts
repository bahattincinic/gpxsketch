import { type Pt, simplifyIndices } from './geo'

const esc = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`)

export function toGpx(name: string, pts: Pt[], maxPoints = Infinity): string {
  const kept = pts.length > maxPoints ? simplifyIndices(pts, maxPoints).map((i) => pts[i]) : pts
  const body = kept
    .map(([lng, lat, ele]) => {
      const e = ele == null ? '' : `<ele>${ele.toFixed(1)}</ele>`
      return `<trkpt lat="${lat.toFixed(6)}" lon="${lng.toFixed(6)}">${e}</trkpt>`
    })
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="gpxsketch" xmlns="http://www.topografix.com/GPX/1/1">
<metadata><name>${esc(name)}</name></metadata>
<trk><name>${esc(name)}</name><trkseg>
${body}
</trkseg></trk>
</gpx>
`
}

export function parseGpx(xml: string): { name: string; pts: Pt[] } {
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
  return { name, pts }
}

export const fileName = (name: string) =>
  `${
    name
      .trim()
      .replace(/[\\/:*?"<>|\s]+/g, '-')
      .replace(/^[-.]+|[-.]+$/g, '')
      .slice(0, 60) || 'gpxsketch'
  }.gpx`
