import { test, expect } from '@playwright/test'

test('catalogue and desk render at desktop and phone widths', async ({ page }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  for (const [path, name] of [
    ['/', 'batches'],
    ['/desk', 'desk'],
  ]) {
    await page.goto(path)
    await expect(page.locator('h1')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: width > 900 ? 960 : 844 })
      if (process.env.SCREENSHOTS && [1440, 390, 1024].includes(width)) {
        const mobile = width === 390
        const file =
          width === 1024 ? '.local/' + name + '-1024' : 'docs/' + name + (mobile ? '-mobile' : '')
        await page.screenshot({
          path: file + '.jpg',
          quality: 91,
          fullPage: !mobile,
          animations: 'disabled',
        })
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    }
  }
  expect(errors).toEqual([])
})

test('sport filters, saved batches and list view', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Football', exact: true }).click()
  await expect(page.getByRole('article')).toHaveCount(2)
  await page.getByRole('button', { name: /Save .*KB4/ }).click()
  await page.getByRole('button', { name: 'Filters' }).click()
  await page.getByLabel(/Saved batches only/).check()
  await page.getByText('Apply filters').click()
  await expect(page.getByRole('article')).toHaveCount(1)
  await page.getByLabel('List view').click()
  await expect(page.locator('.list')).toBeVisible()
})

test('parent books a spot, desk records a fee, parent leaves and checks history', async ({ page }) => {
  await page.goto('/')
  const modal = page.getByRole('dialog')
  await page.getByRole('article').first().getByText('Book spot').click()
  await page.getByLabel('Player name').fill('Test Player')
  await page.getByLabel('Phone number').fill('+91 00000 00991')
  await modal.getByText('Confirm booking').click()
  await expect(modal.getByText('Spot confirmed')).toBeVisible()
  await modal.getByText('My bookings').click()
  await expect(page.getByText('Confirmed')).toBeVisible()
  await page.getByText('Front desk').click()
  await page.locator('aside button').first().click()
  await page.getByText('Test Player').click()
  await modal.getByText('Record fee').click()
  await modal.getByText('Confirm payment').click()
  await modal.getByText('Back to roster').click()
  await page.getByText('My bookings').click()
  await page.getByText('Manage').click()
  await expect(modal.getByText(/Fee paid/)).toBeVisible()
  await modal.getByText('Leave batch').click()
  await modal.getByText('Confirm leave').click()
  await modal.getByText('My bookings').click()
  await page.getByText('Booking history').click()
  await expect(modal.locator('.event')).toHaveCount(3)
})

test('mobile waitlist, held place and acceptance', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const modal = page.getByRole('dialog')
  await page.getByRole('article').nth(1).getByText('Join waitlist').click()
  await page.getByLabel('Player name').fill('Test Waiter')
  await page.getByLabel('Phone number').fill('0000000992')
  await modal.getByText('Join waitlist', { exact: true }).click()
  await modal.getByText('My bookings').click()
  await expect(page.getByText('Waitlist #3')).toBeVisible()
  for (const i of [1, 2, 3]) {
    const res = await page.request.post('/api/events', {
      data: { action: 'leave', batch: 'KB4', phone: '000004000' + i },
    })
    expect(await res.json()).toEqual({ result: 'left' })
  }
  await page.reload()
  await page.getByText('Review offer').click()
  await modal.getByText('Accept offer').click()
  await modal.getByText('My bookings').click()
  await expect(page.getByText('Confirmed')).toBeVisible()
})

test('all sports have photos and two new sessions each, with filters usable on phones', async ({
  page,
}) => {
  await page.goto('/')
  const cards = page.getByRole('article')
  await expect(cards).toHaveCount(14)
  await expect
    .poll(() =>
      page.locator('.photo img').evaluateAll((images) => images.every((i) => i.naturalWidth > 0))
    )
    .toBe(true)
  for (const width of [320, 390, 641, 761, 830, 1021, 1181, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    const fits = await page
      .locator('.toolbar, .toolbar button')
      .evaluateAll((elements) => elements.every((el) => el.scrollWidth <= el.clientWidth + 1))
    expect(fits, 'Sport filters at ' + width + 'px').toBeTruthy()
  }
  await page.setViewportSize({ width: 390, height: 844 })
  for (const sport of ['Badminton', 'Basketball', 'Tennis', 'Volleyball']) {
    await page.getByRole('button', { name: sport, exact: true }).click()
    await expect(cards).toHaveCount(2)
    for (const card of await cards.all()) await expect(card).toContainText(sport)
  }
})

test('book badminton and find that player on the desk by sport and batch', async ({ page }) => {
  await page.goto('/')
  const modal = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Badminton', exact: true }).click()
  await page.getByText('Book spot').click()
  await page.getByLabel('Player name').fill('Badminton Tester')
  await page.getByLabel('Phone number').fill('0000000927')
  await modal.getByText('Confirm booking').click()
  await modal.getByText('My bookings').click()
  await expect(page.getByText('Badminton Basics · KB7')).toBeVisible()
  await page.getByText('Front desk').click()
  await page.getByLabel('Filter batches by sport').selectOption('Badminton')
  await expect(page.locator('aside button')).toHaveCount(2)
  await expect(page.getByText('Badminton Tester')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByLabel('Choose batch').selectOption('KB14')
  await expect(page.locator('.roster h2')).toContainText('Volleyball Evening')
})
