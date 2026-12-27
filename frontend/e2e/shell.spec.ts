import { expect, test } from './fixtures.ts'

test('shows the keyboard shortcuts and searches across both areas', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await page.keyboard.press('?')
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()

  await page.keyboard.press('ControlOrMeta+k')
  await page.getByPlaceholder('Search tasks, projects, and commands').fill('completed')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Completed', level: 1 })).toBeVisible()
})

test('loads a page again after a failure', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await page.route('**/api/v1/tasks/completed', (route) => route.fulfill({ status: 400, json: {} }))
  await page.getByRole('link', { name: 'Completed' }).click()
  await expect(page.getByText('This page could not be loaded')).toBeVisible()
  await page.unroute('**/api/v1/tasks/completed')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Completed', level: 1 })).toBeVisible()
})

test('shows a completion when the details were read before it was saved', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await page.keyboard.press('n')
  await page.getByLabel('Task title').fill('Buy stamps')
  await page.keyboard.press('Enter')
  await page.route(/\/api\/v1\/tasks\/\d+$/, async (route) => {
    const response = await route.fetch()
    await new Promise((resolve) => setTimeout(resolve, 1000))
    await route.fulfill({ response })
  })
  await page.route(/\/complete$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300))
    await route.continue()
  })
  await page.locator('[data-row]', { hasText: 'Buy stamps' }).click()
  const panel = page.getByRole('complementary', { name: 'Task details' })
  await panel.getByRole('checkbox', { name: 'Complete task' }).click()
  await expect(panel.getByRole('checkbox', { name: 'Reopen task' })).toBeVisible()
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('opens task details without focusing the delete button', async ({ page, member }) => {
    expect(member).toBeTruthy()
    await page.getByRole('button', { name: 'New task' }).tap()
    await page.getByLabel('Task title').fill('Buy stamps')
    await page.keyboard.press('Enter')
    await page.locator('[data-row]', { hasText: 'Buy stamps' }).tap()
    const sheet = page.getByRole('dialog', { name: 'Task details' })
    await expect(sheet).toBeFocused()
    await sheet.getByRole('button', { name: 'Close details' }).tap()
    await expect(sheet).toBeHidden()
    expect(await page.evaluate('document.documentElement.scrollWidth - window.innerWidth')).toBe(0)
  })

  test('keeps the menu closed after following one of its links', async ({ page, member }) => {
    expect(member).toBeTruthy()
    const menu = page.getByRole('dialog', { name: 'Menu' })
    await page.getByRole('button', { name: 'Menu' }).tap()
    await menu.getByRole('link', { name: /^Inbox/ }).tap()
    await expect(page.getByRole('heading', { name: 'Inbox', level: 1 })).toBeVisible()
    await page.goBack()
    await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible()
    await expect(menu).toBeHidden()

    await page.getByRole('button', { name: 'Menu' }).tap()
    await menu.getByRole('link', { name: /^Today/ }).tap()
    await expect(menu).toBeHidden()
  })

  test('undoes a completion from the task details', async ({ page, member }) => {
    expect(member).toBeTruthy()
    await page.getByRole('button', { name: 'New task' }).tap()
    await page.getByLabel('Task title').fill('Buy stamps')
    await page.keyboard.press('Enter')
    await page.locator('[data-row]', { hasText: 'Buy stamps' }).tap()
    const sheet = page.getByRole('dialog', { name: 'Task details' })
    await sheet.getByRole('checkbox', { name: 'Complete task' }).tap()
    await expect(sheet.getByRole('checkbox', { name: 'Reopen task' })).toBeVisible()
    await page.locator('[data-sonner-toast] button', { hasText: 'Undo' }).tap({ timeout: 3000 })
    await expect(sheet.getByRole('checkbox', { name: 'Complete task' })).toBeVisible()
  })
})
