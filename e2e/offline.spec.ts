import { expect, test } from '@playwright/test'

test('a saved route opens with its map downloaded and no connection', async ({ page, context }) => {
  // On the context, so requests from the service worker are answered here too.
  await context.route(/^https:/, (r) => {
    const url = new URL(r.request().url())
    const headers = { 'access-control-allow-origin': '*' }
    if (url.pathname === '/planet')
      return r.fulfill({
        headers,
        json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/planet/v1/{z}/{x}/{y}.pbf'], maxzoom: 14 },
      })
    return r.fulfill({ headers, body: '' })
  })
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)

  const pts = Array.from({ length: 50 }, (_, i) => `<trkpt lat="${41 + i / 1000}" lon="29"><ele>${i}</ele></trkpt>`)
  const gpx = `<gpx><trk><name>Club run</name><trkseg>${pts.join('')}</trkseg></trk></gpx>`
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'run.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(gpx) })
  await expect(page.locator('.stats .lead dd')).toContainText('5.45')

  const more = page.getByRole('button', { name: 'More', exact: true })
  if (await more.isVisible()) await more.click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Route saved')).toBeVisible()
  await page.getByRole('button', { name: 'My routes' }).click()
  await page.getByRole('button', { name: 'Download map' }).click()
  await expect(page.getByText('Works offline')).toBeVisible({ timeout: 15000 })
  const stored = await page.evaluate(async () => (await (await caches.open('gpxsketch-map')).keys()).map((k) => k.url))
  expect(stored).toContain('https://tiles.openfreemap.org/planet/0/0/0.pbf')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Clear' }).click()
  await page.waitForTimeout(700)

  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: 'My routes' }).click()
  await page
    .getByRole('button', { name: /Club run/ })
    .first()
    .click()
  await expect(page.locator('.stats .lead dd')).toContainText('5.45')
})
