import type { Page } from '@playwright/test'
import { drag, expect, test } from './fixtures.ts'

const row = (page: Page, title: string) => page.locator('[data-row]', { hasText: title })

async function addWithKeyboard(page: Page, title: string) {
  await page.keyboard.press('n')
  await page.getByLabel('Task title').fill(title)
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Task title')).toBeHidden()
  await expect(row(page, title)).toBeVisible()
}

test('captures, completes, and restores a task', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await addWithKeyboard(page, 'Write the agenda')
  await page.getByRole('checkbox', { name: 'Complete Write the agenda' }).click()
  await expect(page.getByRole('heading', { name: 'Done today' })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('checkbox', { name: 'Complete Write the agenda' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Done today' })).toBeHidden()
})

test('edits a task in the panel without leaving the view', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await addWithKeyboard(page, 'Draft')
  await row(page, 'Draft').click()
  const panel = page.getByRole('complementary', { name: 'Task details' })
  await panel.getByLabel('Title', { exact: true }).fill('Draft the letter')
  await panel.getByLabel('Description').fill('Keep it to one page.')
  await panel.getByLabel('New subtask').fill('Find the address')
  await panel.getByLabel('New subtask').press('Enter')
  await panel.getByRole('button', { name: 'No deadline' }).click()
  await page.getByRole('button', { name: 'Tomorrow', exact: true }).click()
  await expect(row(page, 'Draft the letter')).toContainText('Due tomorrow')
  await expect(row(page, 'Draft the letter')).toContainText('0/1')
  await page.reload()
  await expect(panel.getByLabel('Description')).toHaveValue('Keep it to one page.')
  await expect(panel.getByLabel('Subtask title')).toHaveValue('Find the address')
  await panel.getByRole('button', { name: 'Close details' }).click()
  await expect(panel).toBeHidden()
})

test('saves an edit when the panel closes before the field loses focus', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await addWithKeyboard(page, 'Short title')
  await row(page, 'Short title').click()
  await page.getByLabel('Title', { exact: true }).fill('Longer title')
  const saved = page.waitForResponse((response) => response.request().method() === 'PATCH')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('complementary', { name: 'Task details' })).toBeHidden()
  await expect(row(page, 'Longer title')).toBeVisible()
  expect((await saved).ok()).toBe(true)
  await page.reload()
  await expect(row(page, 'Longer title')).toBeVisible()
})

test('reschedules by dragging onto the week and reorders by dragging and keyboard', async ({ page, member }) => {
  expect(member).toBeTruthy()
  for (const title of ['Alpha', 'Beta', 'Gamma']) await addWithKeyboard(page, title)
  const titles = page.locator('[data-row]')
  await expect(titles).toHaveText([/Alpha/, /Beta/, /Gamma/])

  const dropped = page.waitForResponse((response) => response.url().endsWith('/move'))
  await drag(page, row(page, 'Alpha'), row(page, 'Gamma'))
  await expect(titles).toHaveText([/Beta/, /Gamma/, /Alpha/])
  expect((await dropped).ok()).toBe(true)
  await row(page, 'Alpha').focus()
  const moved = page.waitForResponse((response) => response.url().endsWith('/move'))
  await page.keyboard.press('Alt+ArrowUp')
  await expect(titles).toHaveText([/Beta/, /Alpha/, /Gamma/])
  expect((await moved).ok()).toBe(true)
  await page.reload()
  await expect(titles).toHaveText([/Beta/, /Alpha/, /Gamma/])

  const week = page.getByRole('navigation', { name: 'The next seven days' })
  await drag(page, row(page, 'Beta'), week.getByRole('link').nth(1))
  await expect(row(page, 'Beta')).toBeHidden()
  await page.keyboard.press('g')
  await page.keyboard.press('u')
  await expect(page.getByRole('heading', { name: 'Upcoming', level: 1 })).toBeVisible()
  await expect(page.locator('section', { hasText: 'Tomorrow' }).locator('[data-row]')).toHaveText([/Beta/])
})

test('repeats a task after completion', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await page.getByRole('button', { name: 'Add a task' }).click()
  await page.getByLabel('Task title').fill('Stretch')
  await page.getByRole('button', { name: 'Repeat' }).click()
  await page.getByRole('button', { name: 'Every day', exact: true }).click()
  await page.getByRole('button', { name: 'Add task' }).click()
  await page.getByRole('checkbox', { name: 'Complete Stretch' }).click()
  await expect(page.getByText('The next one is scheduled')).toBeVisible()
  await page.getByRole('link', { name: 'Upcoming', exact: true }).click()
  await expect(page.locator('section', { hasText: 'Tomorrow' }).locator('[data-row]')).toHaveText([/Stretch/])
})

test('sends unscheduled tasks to the inbox and asks before deleting', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await page.getByRole('link', { name: /^Inbox/ }).click()
  await addWithKeyboard(page, 'Someday')
  await row(page, 'Someday').focus()
  await page.keyboard.press('Delete')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(row(page, 'Someday')).toBeVisible()
  await row(page, 'Someday').focus()
  await page.keyboard.press('Delete')
  await page.getByRole('button', { name: 'Delete task' }).click()
  await expect(page.getByText('Your inbox is empty')).toBeVisible()
})

test('opens Today with its shortcut while a task has focus', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await page.getByRole('link', { name: /^Inbox/ }).click()
  await addWithKeyboard(page, 'Someday')
  await row(page, 'Someday').focus()
  await page.keyboard.press('g')
  await page.keyboard.press('t')
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible()
  await expect(page.getByText('Someday')).toHaveCount(0)

  await page.getByRole('link', { name: /^Inbox/ }).click()
  await row(page, 'Someday').focus()
  await page.keyboard.press('t')
  await expect(page.getByText('Your inbox is empty')).toBeVisible()
})

test('does not drag a task from inside its date picker', async ({ page, member }) => {
  expect(member).toBeTruthy()
  for (const title of ['Alpha', 'Beta']) await addWithKeyboard(page, title)
  await row(page, 'Alpha').hover()
  await page.getByRole('button', { name: 'Schedule Alpha' }).click()
  const preset = await page.getByRole('button', { name: 'Next Monday' }).boundingBox()
  if (!preset) throw new Error('The date picker must be visible')
  await page.mouse.move(preset.x + 20, preset.y + preset.height / 2)
  await page.mouse.down()
  await page.mouse.move(preset.x + 60, preset.y + preset.height / 2, { steps: 5 })
  await expect(page.getByText('Alpha')).toHaveCount(1)
  await page.mouse.up()
  await expect(row(page, 'Alpha')).toBeHidden()
})

test('restores every field when a task cannot be saved', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await page.route('**/api/v1/tasks', (route) =>
    route.request().method() === 'POST' ? route.abort() : route.continue(),
  )
  await page.getByRole('button', { name: 'Add a task' }).click()
  await page.getByLabel('Task title').fill('File taxes')
  await page.getByRole('button', { name: 'Deadline' }).click()
  await page.getByRole('button', { name: 'Tomorrow', exact: true }).click()
  await page.getByRole('button', { name: 'Repeat' }).click()
  await page.getByRole('button', { name: 'Every day', exact: true }).click()
  await page.getByRole('button', { name: 'Priority' }).click()
  await page.getByRole('menuitem', { name: 'High' }).click()
  await page.getByRole('button', { name: 'Add task' }).click()

  await expect(page.getByLabel('Task title')).toHaveValue('File taxes')
  await expect(page.getByRole('button', { name: 'Due tomorrow' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Every day' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'High' })).toBeVisible()
})

test('shows older completed tasks after the first page', async ({ page, member, baseURL }) => {
  expect(member).toBeTruthy()
  const headers = { origin: baseURL ?? '' }
  const today = new Date().toISOString().slice(0, 10)
  for (let index = 1; index <= 101; index++) {
    const created = await page.request.post('/api/v1/tasks', { headers, data: { title: `Task ${index}.` } })
    const { id } = await created.json()
    await page.request.post(`/api/v1/tasks/${id}/complete`, { headers, data: { today } })
  }
  await page.goto('/completed')
  await expect(row(page, 'Task 2.')).toBeVisible()
  await expect(row(page, 'Task 1.')).toBeHidden()
  await page.getByRole('button', { name: 'Show older tasks' }).click()
  await expect(row(page, 'Task 1.')).toBeVisible()
  await expect(page.locator('[data-row]')).toHaveCount(101)
})

test('keeps typed text when it cannot be saved', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await addWithKeyboard(page, 'Draft')
  await row(page, 'Draft').click()
  const description = page.getByLabel('Description')
  await page.route('**/api/v1/tasks/*', (route) =>
    route.request().method() === 'PATCH' ? route.fulfill({ status: 500, json: {} }) : route.continue(),
  )
  await description.fill('A long explanation')
  await description.blur()
  await expect(page.getByText('The server answered with status 500.')).toBeVisible()
  await expect(description).toHaveValue('A long explanation')

  await page.unroute('**/api/v1/tasks/*')
  const saved = page.waitForResponse((response) => response.request().method() === 'PATCH')
  await description.focus()
  await description.blur()
  expect((await saved).ok()).toBe(true)
  await page.reload()
  await expect(description).toHaveValue('A long explanation')
})

test('restores the first of two quick entries when it cannot be saved', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await page.route('**/api/v1/tasks', async (route) => {
    const request = route.request()
    if (request.method() !== 'POST') return route.continue()
    if (request.postDataJSON().title !== 'First') return route.continue()
    await new Promise((resolve) => setTimeout(resolve, 1000))
    await route.fulfill({ status: 500, json: {} })
  })
  await page.getByRole('button', { name: 'Add a task' }).click()
  const title = page.getByLabel('Task title')
  for (const entry of ['First', 'Second']) {
    await title.fill(entry)
    await title.press('Enter')
  }
  await expect(row(page, 'Second')).toBeVisible()
  await expect(title).toHaveValue('First')
})

test('stops showing a completed task that was deleted from its row', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await addWithKeyboard(page, 'Finished')
  await page.getByRole('checkbox', { name: 'Complete Finished' }).click()
  await page.getByRole('link', { name: 'Completed' }).click()
  await row(page, 'Finished').click()
  const panel = page.getByRole('complementary', { name: 'Task details' })
  await expect(panel.getByLabel('Title', { exact: true })).toHaveValue('Finished')
  await row(page, 'Finished').focus()
  await page.keyboard.press('Delete')
  await page.getByRole('button', { name: 'Delete task' }).last().click()
  await expect(row(page, 'Finished')).toBeHidden()
  await expect(panel.getByLabel('Title', { exact: true })).toBeHidden()
})

test('ignores shortcuts while asking before deleting', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await addWithKeyboard(page, 'Someday')
  await row(page, 'Someday').focus()
  await page.keyboard.press('Delete')
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.keyboard.press('n')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('alertdialog')).toBeHidden()
  await expect(page.getByLabel('Task title')).toHaveCount(0)
})

test('leaves a task alone when it is dropped outside every list', async ({ page, member }) => {
  expect(member).toBeTruthy()
  for (const title of ['Alpha', 'Beta', 'Gamma']) await addWithKeyboard(page, title)
  const changes: string[] = []
  page.on('request', (request) => {
    if (/\/tasks\/\d+/.test(request.url()) && request.method() !== 'GET') changes.push(request.url())
  })
  await drag(page, row(page, 'Alpha'), page.getByRole('button', { name: `Account of ${member}` }))
  await addWithKeyboard(page, 'Delta')
  await expect(page.locator('[data-row]')).toHaveText([/Alpha/, /Beta/, /Gamma/, /Delta/])
  expect(changes).toEqual([])
})

test('keeps the list in place when a task is opened after jumping to a day', async ({ page, member, baseURL }) => {
  expect(member).toBeTruthy()
  const date = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
  for (let day = 2; day <= 40; day++) {
    await page.request.post('/api/v1/tasks', {
      headers: { origin: baseURL ?? '' },
      data: { title: `Day ${day}.`, scheduled_date: date(day) },
    })
  }
  await page.goto('/today')
  await page.getByRole('navigation', { name: 'The next seven days' }).getByRole('link').nth(2).click()
  await expect(page).toHaveURL(/\/upcoming#/)
  await row(page, 'Day 40.').scrollIntoViewIfNeeded()
  await row(page, 'Day 40.').click()
  await expect(page.getByRole('complementary', { name: 'Task details' })).toBeVisible()
  await page.waitForTimeout(300)
  await expect(row(page, 'Day 40.')).toBeInViewport()
})

test('reports a change that cannot be sent while offline', async ({ page, member, context }) => {
  expect(member).toBeTruthy()
  await context.setOffline(true)
  await page.keyboard.press('n')
  await page.getByLabel('Task title').fill('Offline')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Nentora cannot be reached. Check your connection.')).toBeVisible()
  await expect(page.getByLabel('Task title')).toHaveValue('Offline')
  await context.setOffline(false)
})

test('keeps typed text when leaving the field during a save that fails', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await addWithKeyboard(page, 'Draft')
  await row(page, 'Draft').click()
  await page.route('**/api/v1/tasks/*', async (route) => {
    if (route.request().method() !== 'PATCH') return route.continue()
    await new Promise((resolve) => setTimeout(resolve, 1000))
    await route.fulfill({ status: 500, json: {} })
  })
  const description = page.getByLabel('Description')
  const saving = page.waitForRequest((request) => request.method() === 'PATCH')
  await description.fill('A long explanation')
  await saving
  await description.blur()
  await expect(page.getByText('The server answered with status 500.')).toBeVisible()
  await expect(description).toHaveValue('A long explanation')
})

test('brings back the title when it is cleared during a save that fails', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await addWithKeyboard(page, 'Draft')
  await row(page, 'Draft').click()
  await page.route('**/api/v1/tasks/*', async (route) => {
    if (route.request().method() !== 'PATCH') return route.continue()
    await new Promise((resolve) => setTimeout(resolve, 1000))
    await route.fulfill({ status: 500, json: {} })
  })
  const title = page.getByRole('complementary', { name: 'Task details' }).getByRole('textbox', { name: 'Title' })
  const saving = page.waitForRequest((request) => request.method() === 'PATCH')
  await title.fill('Renamed')
  await saving
  await title.fill('')
  await title.blur()
  await expect(page.getByText('The server answered with status 500.')).toBeVisible()
  await expect(title).toHaveValue('Draft')
})

test('keeps a new task open when search is requested', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await page.keyboard.press('n')
  await page.getByLabel('Task title').fill('Half a thought')
  await page.keyboard.press('ControlOrMeta+k')
  await expect(page.getByLabel('Task title')).toHaveValue('Half a thought')
  await expect(page.getByPlaceholder('Search tasks, projects, and commands')).toHaveCount(0)
})

test('opens search over the task details in a narrow window', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await page.setViewportSize({ width: 900, height: 800 })
  await addWithKeyboard(page, 'Read the notes')
  await row(page, 'Read the notes').click()
  await expect(page.getByRole('dialog', { name: 'Task details' })).toBeVisible()
  await page.keyboard.press('ControlOrMeta+k')
  await expect(page.getByPlaceholder('Search tasks, projects, and commands')).toBeVisible()
})

test('keeps a saved task listed while the next one is being saved', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await page.getByRole('link', { name: /^Inbox/ }).click()
  await page.getByRole('button', { name: 'Add a task' }).click()
  let read = () => {}
  const refreshing = new Promise<void>((resolve) => (read = resolve))
  let save = () => {}
  const saving = new Promise<void>((resolve) => (save = resolve))
  await page.route(
    (url) => url.pathname === '/api/v1/tasks',
    async (route) => {
      if (route.request().method() === 'POST') {
        const { title } = route.request().postDataJSON()
        if (title === 'Beta') await new Promise((resolve) => setTimeout(resolve, 300))
        if (title === 'Gamma') await saving
        return route.continue()
      }
      const response = await route.fetch()
      read()
      await new Promise((resolve) => setTimeout(resolve, 1200))
      await route.fulfill({ response })
    },
  )
  const add = async (title: string) => {
    await page.getByLabel('Task title').fill(title)
    await page.keyboard.press('Enter')
  }
  await add('Alpha')
  await refreshing
  const outdated = page.waitForResponse(
    (response) => response.url().endsWith('/api/v1/tasks') && response.request().method() === 'GET',
  )
  await add('Beta')
  await add('Gamma')
  await expect(row(page, 'Beta')).toBeVisible()
  await outdated
  await page.waitForTimeout(300)
  await expect(row(page, 'Beta')).toBeVisible({ timeout: 1 })
  save()
  await expect(row(page, 'Gamma')).toBeVisible()
})
