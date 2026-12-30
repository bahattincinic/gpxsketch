import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'

// Requests made inside a service worker would slip past the stubs; offline.spec.ts covers the worker.
test.use({ serviceWorkers: 'block' })

// Every outside service is replaced, so these tests never load community servers and never depend on them.
async function stub(page: Page, router: 'up' | 'down' = 'up') {
  const state = { router }
  await page.route(/^https:/, (r) => {
    const url = new URL(r.request().url())
    const headers = { 'access-control-allow-origin': '*' }
    if (url.host === 'tiles.openfreemap.org' && url.pathname === '/planet')
      return r.fulfill({ headers, json: { tilejson: '3.0.0', tiles: ['https://tiles.test/{z}/{x}/{y}'], maxzoom: 14 } })
    const isRouter = url.host === 'brouter.de' || url.host.startsWith('valhalla')
    if (isRouter && state.router === 'down') return r.fulfill({ status: 500, headers, body: 'down' })
    if (url.host === 'brouter.de') {
      const through = url.searchParams
        .get('lonlats')!
        .split('|')
        .map((p) => p.split(',').map(Number))
      const coordinates = through.slice(1).flatMap((b, k) => {
        const a = through[k]
        return Array.from({ length: 41 }, (_, i) => {
          const f = i / 40
          return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 100 + 600 * Math.sin(f * Math.PI)]
        })
      })
      return r.fulfill({ headers, json: { features: [{ geometry: { coordinates } }] } })
    }
    if (url.host === 'overpass-api.de') {
      const [lat, lon] = new URLSearchParams(r.request().postData()!)
        .get('data')!
        .match(/around:150,([\d.]+),([\d.]+)/)!
        .slice(1)
        .map(Number)
      return r.fulfill({ headers, json: { elements: [{ id: 1, lat, lon, tags: { name: 'Old fountain' } }] } })
    }
    return r.fulfill({ status: 404, headers, body: '' })
  })
  return state
}

const spot = (page: Page, fx: number, fy: number) => {
  const { width } = page.viewportSize()!
  // The free part of the map: right of the desktop panel, or between the phone's top bar and sheet.
  return width > 900
    ? { x: 450 + (width - 560) * fx * 0.9, y: 90 + 480 * fy }
    : { x: 40 + (width - 130) * fx, y: 200 + 170 * fy }
}

async function start(page: Page, router: 'up' | 'down' = 'up') {
  const state = await stub(page, router)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Tap the map to start drawing' })).toBeVisible()
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: 'Trail', exact: true }).click()
  return state
}

async function draw(page: Page, isMobile: boolean) {
  for (const [x, y] of [
    [0.1, 0.1],
    [0.5, 0.9],
    [0.9, 0.3],
  ]) {
    const p = spot(page, x, y)
    if (isMobile) await page.touchscreen.tap(p.x, p.y)
    else await page.mouse.click(p.x, p.y)
    await page.waitForTimeout(350)
  }
}

const send = (page: Page) => page.getByRole('button', { name: 'Send to watch' })
const distance = (page: Page) => page.locator('.stats .lead dd').innerText()

test('draw, undo, download and reopen from a link', async ({ page, isMobile }) => {
  await start(page)
  await draw(page, isMobile)
  await expect(send(page)).toBeEnabled()
  const full = await distance(page)

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => distance(page)).not.toBe(full)
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect.poll(() => distance(page)).toBe(full)

  await page.getByRole('button', { name: 'Copy link' }).click()
  await expect(page.getByText('Link copied')).toBeVisible()
  const link = await page.evaluate(() => navigator.clipboard.readText())
  expect(link).toContain('#r=')

  await send(page).click()
  await page.getByRole('button', { name: 'Polar' }).click()
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download GPX' }).click(),
  ])
  expect(file.suggestedFilename()).toMatch(/\.gpx$/)
  expect((await readFile(await file.path(), 'utf8')).match(/<trkpt/g)!.length).toBeGreaterThan(10)

  const guest = await page.context().newPage()
  await stub(guest)
  await guest.goto(link)
  await expect(guest.locator('.stats .lead dd')).toBeVisible()
  expect(Math.abs(parseFloat(await distance(guest)) - parseFloat(full))).toBeLessThan(0.05)
})

test('the route can be cleared without opening the sheet, and undone', async ({ page, isMobile }) => {
  await start(page)
  await draw(page, isMobile)
  await expect(send(page)).toBeEnabled()
  const full = await distance(page)
  const clear = page.getByRole('button', { name: 'Clear', exact: true })
  await expect(clear).toHaveCount(1)
  await page.screenshot({ path: test.info().outputPath('clear.png') })
  await clear.click()
  await expect(send(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => distance(page)).toBe(full)
})

test('a deleted point can be brought back', async ({ page, isMobile }) => {
  await start(page)
  await draw(page, isMobile)
  await expect(send(page)).toBeEnabled()
  const full = await distance(page)
  const p = spot(page, 0.5, 0.9)
  if (isMobile) await page.touchscreen.tap(p.x, p.y)
  else await page.mouse.click(p.x, p.y)
  await page.getByRole('button', { name: 'Delete point' }).click()
  await expect.poll(() => distance(page)).not.toBe(full)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => distance(page)).toBe(full)
})

test('a dead router blocks sending and offers a way out', async ({ page, isMobile }) => {
  const state = await start(page, 'down')
  await draw(page, isMobile)
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 15000 })
  await expect(send(page)).toBeDisabled()
  state.router = 'up'
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(send(page)).toBeEnabled()
})

test('opens a GPX file and rejects one that is not', async ({ page }) => {
  await start(page)
  const input = page.locator('input[type=file]')
  await input.setInputFiles({ name: 'x.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from('nope') })
  await expect(page.getByText('no readable GPX route')).toBeVisible()
  const pts = Array.from({ length: 50 }, (_, i) => `<trkpt lat="${41 + i / 1000}" lon="29"><ele>${i}</ele></trkpt>`)
  const gpx = `<gpx><trk><name>Club run</name><trkseg>${pts.join('')}</trkseg></trk></gpx>`
  await input.setInputFiles({ name: 'run.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(gpx) })
  await expect.poll(() => distance(page)).toContain('5.45')
})

test('map credits are always reachable', async ({ page, isMobile }) => {
  await start(page)
  const osm = page.getByRole('link', { name: 'OpenStreetMap' })
  if (isMobile) {
    await expect(osm).toBeHidden()
    await page.getByRole('button', { name: 'Map credits' }).click()
  }
  await expect(osm).toBeVisible()
})

test('suggests loops of the asked length', async ({ page }) => {
  await start(page)
  await page.getByRole('button', { name: 'Suggest a loop' }).click()
  await page.getByRole('button', { name: '20 km' }).click()
  await page.getByRole('button', { name: 'Suggest 3 loops' }).click()
  const options = page.locator('.options button')
  await expect(options).toHaveCount(3, { timeout: 25000 })
  await options.nth(1).click()
  await page.getByRole('button', { name: 'Use this one' }).click()
  await expect(send(page)).toBeEnabled()
  const got = parseFloat(await distance(page))
  expect(got).toBeGreaterThan(18.5)
  expect(got).toBeLessThan(21.5)
})

test('coach notes reach the athlete, and climbs and water are listed', async ({ page, isMobile }) => {
  await start(page)
  await draw(page, isMobile)
  await expect(send(page)).toBeEnabled()
  const p = spot(page, 0.5, 0.9)
  if (isMobile) await page.touchscreen.tap(p.x, p.y)
  else await page.mouse.click(p.x, p.y)
  await page.getByRole('button', { name: 'Add note' }).click()
  await page.getByRole('button', { name: 'Take a gel' }).click()

  await page.getByRole('tab', { name: 'Climbs' }).click()
  await expect(page.locator('.climb').first()).toBeVisible()
  await page.getByRole('tab', { name: 'Water' }).click()
  await page.getByRole('button', { name: 'Find drinking water' }).click()
  await expect(page.getByText('Old fountain')).toBeVisible()

  await page.getByRole('button', { name: 'Copy link' }).click()
  await expect(page.getByText('Link copied')).toBeVisible()
  const link = await page.evaluate(() => navigator.clipboard.readText())
  const guest = await page.context().newPage()
  await stub(guest)
  await guest.goto(link)
  await expect(guest.getByRole('textbox', { name: /^Note/ })).toHaveValue('Take a gel')
})

test('search results line up with the search icon', async ({ page }) => {
  await stub(page)
  const place = (name: string, lon: number) => ({
    properties: { name, city: 'Istanbul', country: 'Turkey' },
    geometry: { coordinates: [lon, 41] },
  })
  await page.route('https://photon.komoot.io/**', (r) =>
    r.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: { features: [place('Neşet Suyu Tabiat Parkı', 29), place('Moda', 29.1)] },
    }),
  )
  await page.goto('/')
  await page.getByRole('search').getByRole('textbox').fill('neset')
  const names = page.locator('.search li b')
  await expect(names).toHaveCount(2)
  const icon = (await page.locator('.search > svg').boundingBox())!.x
  for (const name of await names.all()) expect(Math.abs((await name.boundingBox())!.x - icon)).toBeLessThan(2)
  await page.screenshot({ path: test.info().outputPath('search.png') })
})
