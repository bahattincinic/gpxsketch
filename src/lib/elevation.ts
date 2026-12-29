import type { Pt } from './geo'

const Z = 12
const SIZE = 256
const tiles = new Map<string, Promise<Uint8ClampedArray>>()

async function load(x: number, y: number): Promise<Uint8ClampedArray> {
  const res = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${x}/${y}.png`, {
    signal: AbortSignal.timeout(12000),
  })
  if (!res.ok) throw new Error(`dem ${res.status}`)
  const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bmp, 0, 0)
  return ctx.getImageData(0, 0, SIZE, SIZE).data
}

function tile(x: number, y: number) {
  const key = `${x}/${y}`
  let t = tiles.get(key)
  if (!t) {
    t = load(x, y)
    tiles.set(key, t)
    t.catch(() => tiles.delete(key))
  }
  return t
}

async function sample(lng: number, lat: number): Promise<number> {
  const n = 2 ** Z * SIZE
  const s = Math.sin((lat * Math.PI) / 180)
  const px = ((lng + 180) / 360) * n - 0.5
  const py = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n - 0.5
  const [x0, y0] = [Math.floor(px), Math.floor(py)]
  const at = async (x: number, y: number) => {
    const d = await tile(Math.floor(x / SIZE), Math.floor(y / SIZE))
    const i = ((y % SIZE) * SIZE + (x % SIZE)) * 4
    return d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768
  }
  const [a, b, c, d] = await Promise.all([at(x0, y0), at(x0 + 1, y0), at(x0, y0 + 1), at(x0 + 1, y0 + 1)])
  const [fx, fy] = [px - x0, py - y0]
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
}

/** Fills missing heights. If the elevation service is down the route still works, just without a profile. */
export async function withElevation(pts: Pt[]): Promise<Pt[]> {
  if (pts.every((p) => p[2] != null)) return pts
  try {
    return await Promise.all(pts.map(async (p): Promise<Pt> => [p[0], p[1], p[2] ?? (await sample(p[0], p[1]))]))
  } catch {
    return pts
  }
}
