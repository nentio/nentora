import { request, type Page } from '@playwright/test'
import { ADMIN } from './accounts.ts'
import { expect, signIn, test } from './fixtures.ts'

const row = (page: Page, title: string) => page.locator('[data-row]', { hasText: title })
const itemPanel = (page: Page) => page.getByRole('complementary', { name: 'Item details' })
const taskPanel = (page: Page) => page.getByRole('complementary', { name: 'Task details' })

async function post(page: Page, path: string, data: object) {
  const response = await page.request.post(`/api/v1${path}`, {
    data,
    headers: { origin: new URL(page.url()).origin },
  })
  expect(response.ok()).toBe(true)
  return response.json()
}

async function planReplay(page: Page): Promise<{ projectId: number; itemId: number }> {
  const project = await post(page, '/personal/projects', { name: 'RinChess', status: 'active' })
  const { milestones } = await post(page, `/projects/${project.id}/milestones`, { name: 'Phase IV-C' })
  const item = await post(page, `/projects/${project.id}/items`, {
    title: 'Experience Replay',
    status: 'planned',
    milestone_id: milestones[0].id,
  })
  return { projectId: project.id, itemId: item.id }
}

async function openInbox(page: Page) {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Inbox/ }).click()
  await expect(page.getByRole('heading', { name: 'Inbox', level: 1 })).toBeVisible()
}

test('works through a project item from its plan to the daily planner', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await page.getByRole('button', { name: 'Add a personal project' }).click()
  await expect(page.getByText('Only you can see this project.')).toBeVisible()
  await page.getByLabel('Name').fill('RinChess')
  await page.getByRole('button', { name: 'Create project' }).click()
  await expect(page.getByRole('heading', { name: 'RinChess', level: 1 })).toBeVisible()
  await expect(page.getByText('Only you', { exact: true })).toBeVisible()
  const personal = page.getByRole('region', { name: 'Personal' })
  await expect(personal.getByRole('link', { name: 'RinChess' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Nentio Lab' }).getByRole('link', { name: 'RinChess' })).toHaveCount(0)

  await page.getByPlaceholder('Capture an idea').fill('Experience Replay')
  await page.keyboard.press('Enter')
  await row(page, 'Experience Replay').click()
  const tasks = itemPanel(page).getByRole('region', { name: 'Tasks' })
  await expect(tasks.getByText('Break this item into steps you can plan by day.')).toBeVisible()
  await tasks.getByRole('button', { name: 'Add a task' }).click()
  for (const title of ['Research sampling', 'Review the buffer']) {
    await tasks.getByLabel('Task title').fill(title)
    await page.keyboard.press('Enter')
    await expect(row(page, title)).toBeVisible()
  }
  await page.keyboard.press('Escape')
  await expect(tasks.getByText('0 of 2 done')).toBeVisible()

  await row(page, 'Research sampling').focus()
  await page.keyboard.press('t')
  await expect(row(page, 'Research sampling')).toContainText('Today')
  await personal.getByRole('link', { name: /^Today/ }).click()
  await expect(row(page, 'Research sampling')).toContainText('RinChess/Experience Replay')
  await page.getByRole('checkbox', { name: 'Complete Research sampling' }).click()
  await expect(page.getByRole('heading', { name: 'Done today' })).toBeVisible()

  await row(page, 'Research sampling').click()
  await taskPanel(page).getByRole('link', { name: 'Open Experience Replay in RinChess' }).click()
  await expect(tasks.getByText('1 of 2 done')).toBeVisible()
  await expect(tasks.getByText('All tasks are done.')).toBeHidden()
  await tasks.getByRole('checkbox', { name: 'Complete Review the buffer' }).click()
  await expect(tasks.getByText('2 of 2 done')).toBeVisible()
  await expect(itemPanel(page).getByRole('button', { name: 'Idea' })).toBeVisible()
  await tasks.getByRole('button', { name: 'Complete item' }).click()
  await expect(itemPanel(page).getByRole('button', { name: 'Completed' })).toBeVisible()
  await expect(page.getByText('1 of 1 done')).toBeVisible()

  await tasks.getByRole('checkbox', { name: 'Reopen Review the buffer' }).click()
  await expect(tasks.getByText('1 of 2 done')).toBeVisible()
  await expect(itemPanel(page).getByRole('button', { name: 'Completed' })).toBeVisible()
})

test('links, moves, and unlinks a task from both sides', async ({ page, member }) => {
  expect(member).toBeTruthy()
  const { projectId, itemId } = await planReplay(page)
  await post(page, `/projects/${projectId}/items`, { title: 'Opening book', status: 'idea' })
  await post(page, '/tasks', { title: 'Read the paper' })
  await page.reload()
  await openInbox(page)
  await row(page, 'Read the paper').click()
  await taskPanel(page).getByRole('button', { name: 'No project' }).click()
  await page.getByPlaceholder('Find an item').fill('replay')
  await page.keyboard.press('Enter')
  await expect(row(page, 'Read the paper')).toContainText('RinChess/Phase IV-C/Experience Replay')

  await taskPanel(page).getByRole('button', { name: /Experience Replay/ }).click()
  await page.getByRole('option', { name: 'Opening book' }).click()
  await expect(row(page, 'Read the paper')).toContainText('RinChess/Opening book')

  await page.goto(`/projects/${projectId}?item=${itemId}`)
  await itemPanel(page).getByRole('button', { name: 'Link a task' }).click()
  await page.getByRole('option', { name: /Read the paper/ }).click()
  const linked = itemPanel(page).locator('[data-row]', { hasText: 'Read the paper' })
  await linked.click()
  await taskPanel(page).getByLabel('Title', { exact: true }).fill('Read the replay paper')
  await taskPanel(page).getByRole('button', { name: 'Experience Replay', exact: true }).click()
  const renamed = itemPanel(page).locator('[data-row]', { hasText: 'Read the replay paper' })
  await expect(renamed).toBeVisible()
  await renamed.hover()
  await renamed.getByRole('button', { name: 'More actions for Read the replay paper' }).click()
  await page.getByRole('menuitem', { name: 'Remove from project' }).click()
  await expect(renamed).toHaveCount(0)
  await openInbox(page)
  await expect(row(page, 'Read the replay paper')).toBeVisible()
  await expect(row(page, 'Read the replay paper')).not.toContainText('RinChess')
})

test('chooses the project item while capturing a task', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await planReplay(page)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible()
  await page.keyboard.press('n')
  await page.getByLabel('Task title').fill('Plot the losses')
  await page.getByRole('dialog').getByRole('button', { name: 'Project' }).click()
  await page.getByRole('option', { name: /Experience Replay/ }).click()
  await page.getByRole('button', { name: 'Add task' }).click()
  await expect(row(page, 'Plot the losses')).toContainText('Experience Replay')
})

test('titles an untitled task after the project item it is linked to', async ({ page, member }) => {
  expect(member).toBeTruthy()
  const { projectId } = await planReplay(page)
  await post(page, `/projects/${projectId}/items`, { title: 'Opening book', status: 'idea' })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible()
  await page.keyboard.press('n')
  const dialog = page.getByRole('dialog')
  const title = page.getByLabel('Task title')
  await dialog.getByRole('button', { name: 'Project' }).click()
  await page.getByRole('option', { name: /Experience Replay/ }).click()
  await expect(title).toHaveValue('Experience Replay')
  await dialog.getByRole('button', { name: 'Experience Replay' }).click()
  await page.getByRole('option', { name: 'Opening book' }).click()
  await expect(title).toHaveValue('Opening book')
  await dialog.getByRole('button', { name: 'Opening book' }).click()
  await page.getByRole('option', { name: 'Remove from project' }).click()
  await expect(title).toHaveValue('')
  await dialog.getByRole('button', { name: 'Project' }).click()
  await page.getByRole('option', { name: 'Opening book' }).click()
  await expect(title).toHaveValue('Opening book')
  await dialog.getByRole('button', { name: 'Opening book' }).click()
  await page.getByRole('option', { name: 'New item in Phase IV-C' }).click()
  await expect(title).toHaveValue('')
  await dialog.getByRole('button', { name: 'Phase IV-C' }).click()
  await page.getByRole('option', { name: 'Opening book' }).click()
  await title.fill('Collect openings')
  await dialog.getByRole('button', { name: 'Opening book' }).click()
  await page.getByRole('option', { name: /Experience Replay/ }).click()
  await expect(title).toHaveValue('Collect openings')
  await page.getByRole('button', { name: 'Add task' }).click()
  await expect(row(page, 'Collect openings')).toContainText('Experience Replay')
})

test('brings back a task that cannot be saved after an item was chosen for the next one', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await planReplay(page)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible()
  let fail = () => {}
  const failing = new Promise<void>((resolve) => (fail = resolve))
  await page.route('**/api/v1/tasks', async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    await failing
    await route.fulfill({ status: 400, json: {} })
  })
  await page.keyboard.press('n')
  const title = page.getByLabel('Task title')
  await title.fill('Plot the losses')
  await page.keyboard.press('Shift+Enter')
  await expect(title).toHaveValue('')
  await page.getByRole('dialog').getByRole('button', { name: 'Project' }).click()
  await page.getByRole('option', { name: /Experience Replay/ }).click()
  await expect(title).toHaveValue('Experience Replay')
  fail()
  await expect(title).toHaveValue('Plot the losses')
})

test('adds a new task to a milestone that has no items', async ({ page, member }) => {
  expect(member).toBeTruthy()
  const project = await post(page, '/personal/projects', { name: 'RinChess', status: 'active' })
  await post(page, `/projects/${project.id}/milestones`, { name: 'Phase IV-C' })
  await page.goto(`/projects/${project.id}`)
  await expect(page.getByRole('heading', { name: 'RinChess', level: 1 })).toBeVisible()
  await page.keyboard.press('n')
  const dialog = page.getByRole('dialog')
  await page.getByLabel('Task title').fill('Plot the losses')
  await dialog.getByRole('button', { name: 'Project' }).click()
  await page.getByRole('option', { name: 'New item in Phase IV-C' }).click()
  await dialog.getByRole('button', { name: 'Phase IV-C' }).click()
  await expect(
    page.getByRole('option', { name: 'New item in Phase IV-C' }).getByLabel('Current milestone'),
  ).toBeVisible()
  await page.getByRole('option', { name: 'Remove from project' }).click()
  await dialog.getByRole('button', { name: 'Project' }).click()
  await page.getByPlaceholder('Find an item').fill('phase')
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('button', { name: 'Phase IV-C' })).toBeVisible()
  await page.getByRole('button', { name: 'Add task' }).click()

  const milestone = page.locator('section', { has: page.getByRole('heading', { name: 'Phase IV-C' }) })
  await expect(milestone.locator('[data-row]')).toHaveText([/Plot the losses/])
  await expect(milestone.getByText('0 of 1 done')).toBeVisible()
  await openInbox(page)
  await expect(row(page, 'Plot the losses')).toContainText('RinChess/Phase IV-C/Plot the losses')
})

test('lets go of a milestone that was deleted meanwhile', async ({ page, member }) => {
  expect(member).toBeTruthy()
  const project = await post(page, '/personal/projects', { name: 'RinChess', status: 'active' })
  const { milestones } = await post(page, `/projects/${project.id}/milestones`, { name: 'Phase IV-C' })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible()
  await page.keyboard.press('n')
  const dialog = page.getByRole('dialog')
  await page.getByLabel('Task title').fill('Plot the losses')
  await dialog.getByRole('button', { name: 'Project' }).click()
  await page.getByRole('option', { name: 'New item in Phase IV-C' }).click()
  const deleted = await page.request.delete(`/api/v1/milestones/${milestones[0].id}`, {
    headers: { origin: new URL(page.url()).origin },
  })
  expect(deleted.ok()).toBe(true)
  await page.getByRole('button', { name: 'Add task' }).click()
  await expect(page.getByText('That milestone is not part of your personal projects.')).toBeVisible()
  await expect(page.getByLabel('Task title')).toHaveValue('Plot the losses')
  await dialog.getByRole('button', { name: 'Project' }).click()
  await page.getByRole('option', { name: 'Remove from project' }).click()
  await page.getByRole('button', { name: 'Add task' }).click()
  await expect(row(page, 'Plot the losses')).toBeVisible()
})

test('keeps a repeating task in its item', async ({ page, member }) => {
  expect(member).toBeTruthy()
  const { projectId, itemId } = await planReplay(page)
  await page.goto(`/projects/${projectId}?item=${itemId}`)
  const tasks = itemPanel(page).getByRole('region', { name: 'Tasks' })
  await tasks.getByRole('button', { name: 'Add a task' }).click()
  await tasks.getByLabel('Task title').fill('Check the run')
  await tasks.getByRole('button', { name: 'Repeat' }).click()
  await page.getByRole('button', { name: 'Every day', exact: true }).click()
  await tasks.getByRole('button', { name: 'Add task' }).click()
  await tasks.getByRole('checkbox', { name: 'Complete Check the run' }).click()
  await expect(page.getByText('The next one is scheduled')).toBeVisible()
  await expect(tasks.locator('[data-row]')).toHaveText([/Check the run.*Tomorrow/])
  await expect(tasks.getByText('0 of 1 done')).toBeVisible()
})

test('keeps tasks when their project is archived and when it is deleted', async ({ page, member }) => {
  expect(member).toBeTruthy()
  const { projectId, itemId } = await planReplay(page)
  await post(page, '/tasks', { title: 'Read the paper', item_id: itemId })
  await page.goto(`/projects/${projectId}`)
  await page.getByRole('button', { name: 'Project actions' }).click()
  await page.getByRole('menuitem', { name: 'Archive' }).click()
  await expect(page.getByText('This project is archived.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Personal' }).getByRole('link', { name: 'RinChess' })).toHaveCount(0)
  await openInbox(page)
  await expect(row(page, 'Read the paper')).toContainText('Experience Replay')

  await page.getByRole('region', { name: 'Personal' }).getByRole('link', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: /^Archived/ }).click()
  await page.getByRole('main').getByRole('link', { name: /RinChess/ }).click()
  await page.getByRole('button', { name: 'Restore' }).click()
  await expect(page.getByText('This project is archived.')).toBeHidden()
  await expect(row(page, 'Experience Replay')).toContainText('0/1')

  await page.getByRole('button', { name: 'Project actions' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Delete project' }).click()
  await expect(page).toHaveURL(/\/personal\/projects$/)
  await openInbox(page)
  await expect(row(page, 'Read the paper')).toBeVisible()
  await expect(row(page, 'Read the paper')).not.toContainText('Experience Replay')
})

test('hides a personal project from an administrator', async ({ page, member, browser, baseURL, extraHTTPHeaders }) => {
  expect(member).toBeTruthy()
  const { projectId, itemId } = await planReplay(page)
  const context = await browser.newContext({ baseURL, extraHTTPHeaders })
  const admin = await context.newPage()
  await signIn(admin, ADMIN.username, ADMIN.password)
  await expect(admin.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible()
  await admin.goto(`/projects/${projectId}?item=${itemId}`)
  await expect(admin.getByText('That no longer exists.')).toBeVisible()
  await expect(admin.getByText('Experience Replay')).toHaveCount(0)

  const headers = { origin: baseURL ?? '' }
  const link = await admin.request.post('/api/v1/tasks', { headers, data: { title: 'x', item_id: itemId } })
  expect(link.status()).toBe(422)
  for (const path of ['/projects', '/personal/projects', '/personal/items']) {
    const listed = await admin.request.get(`/api/v1${path}`)
    expect(listed.ok()).toBe(true)
    const ids = (await listed.json()).map((entry: { id: number; project_id?: number }) => entry.project_id ?? entry.id)
    expect(ids).not.toContain(projectId)
  }
  await context.close()

  const visitor = await request.newContext({ baseURL })
  expect((await visitor.get(`/api/v1/projects/${projectId}`)).status()).toBe(401)
  await visitor.dispose()
})

test('explains when the tasks of an item cannot be loaded', async ({ page, member }) => {
  expect(member).toBeTruthy()
  const { projectId, itemId } = await planReplay(page)
  await page.route('**/api/v1/personal/items/*/tasks', (route) => route.fulfill({ status: 400, json: {} }))
  await page.goto(`/projects/${projectId}?item=${itemId}`)
  await expect(itemPanel(page).getByText('The server answered with status 400.')).toBeVisible()
  await page.unroute('**/api/v1/personal/items/*/tasks')
  await itemPanel(page).getByRole('button', { name: 'Try again' }).click()
  await expect(itemPanel(page).getByText('Break this item into steps you can plan by day.')).toBeVisible()
})

test('never offers a shared project for an idea from a personal project', async ({ page, member }) => {
  expect(member).toBeTruthy()
  const { projectId } = await planReplay(page)
  await post(page, '/projects', { name: 'Shared roadmap', status: 'active' })
  await page.route('**/api/v1/personal/projects', (route) => route.fulfill({ status: 400, json: {} }))
  await page.goto(`/projects/${projectId}`)
  await expect(page.getByRole('heading', { name: 'RinChess', level: 1 })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Nentio Lab' }).getByRole('link', { name: 'Shared roadmap' }).first()).toBeVisible()
  await page.keyboard.press('i')
  const dialog = page.getByRole('dialog', { name: 'New idea' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('textbox').fill('A private idea')
  await expect(dialog.getByRole('button', { name: 'Add idea' })).toBeDisabled()
})

test('explains when the project items cannot be loaded', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await planReplay(page)
  await page.goto('/overview')
  await page.route('**/api/v1/personal/items', (route) => route.fulfill({ status: 400, json: {} }))
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Nentio Lab', level: 1 })).toBeVisible()
  await page.keyboard.press('n')
  await page.getByRole('dialog').getByRole('button', { name: 'Project' }).click()
  await expect(page.getByText('The server answered with status 400.')).toBeVisible()
  await expect(page.getByText('Your personal projects have no open items.')).toBeHidden()
  await page.unroute('**/api/v1/personal/items')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('option', { name: /Experience Replay/ })).toBeVisible()
})

test('opens the planner when personal projects cannot be loaded', async ({ page, member }) => {
  expect(member).toBeTruthy()
  const { itemId } = await planReplay(page)
  await post(page, '/tasks', { title: 'Read the paper', item_id: itemId })
  await page.route(/\/api\/v1\/personal\/(items|projects)$/, (route) => route.fulfill({ status: 400, json: {} }))
  await page.goto('/inbox')
  await row(page, 'Read the paper').click()
  await expect(taskPanel(page).getByRole('button', { name: 'Linked item' })).toBeVisible()
  await expect(taskPanel(page).getByText('No project')).toBeHidden()
})

test('keeps loading a page while a task is captured', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await page.route(
    (url) => url.pathname === '/api/v1/tasks/completed' && !url.searchParams.has('since'),
    async (route) => {
      const response = await route.fetch()
      await new Promise((resolve) => setTimeout(resolve, 2000))
      await route.fulfill({ response })
    },
  )
  const request = page.waitForRequest((sent) => sent.url().endsWith('/api/v1/tasks/completed'))
  await page.getByRole('link', { name: 'Completed', exact: true }).click()
  await request
  await page.keyboard.press('n')
  await page.getByLabel('Task title').fill('Read the paper')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Completed', level: 1 })).toBeVisible()
})

test('lists a task that is added while the tasks of an item are loading', async ({ page, member }) => {
  expect(member).toBeTruthy()
  const { projectId, itemId } = await planReplay(page)
  await page.route('**/api/v1/personal/items/*/tasks', async (route) => {
    const response = await route.fetch()
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.fulfill({ response })
  })
  await page.goto(`/projects/${projectId}?item=${itemId}`)
  const tasks = itemPanel(page).getByRole('region', { name: 'Tasks' })
  await expect(tasks.getByText('Loading tasks…')).toBeVisible()
  await tasks.getByRole('button', { name: 'Add a task' }).click()
  await tasks.getByLabel('Task title').fill('Research sampling')
  await page.keyboard.press('Enter')
  await expect(row(page, 'Research sampling')).toBeVisible()
})

test('lists every task that is added to an item in quick succession', async ({ page, member }) => {
  expect(member).toBeTruthy()
  const { projectId, itemId } = await planReplay(page)
  await page.route(
    (url) => url.pathname === '/api/v1/tasks',
    async (route) => {
      if (route.request().method() === 'GET') await new Promise((resolve) => setTimeout(resolve, 3000))
      await route.continue()
    },
  )
  await page.goto(`/projects/${projectId}?item=${itemId}`)
  const tasks = itemPanel(page).getByRole('region', { name: 'Tasks' })
  await tasks.getByRole('button', { name: 'Add a task' }).click()
  let refreshed = () => {}
  const refresh = new Promise<void>((resolve) => (refreshed = resolve))
  await page.route('**/api/v1/personal/items/*/tasks', async (route) => {
    const response = await route.fetch()
    refreshed()
    await new Promise((resolve) => setTimeout(resolve, 1000))
    await route.fulfill({ response })
  })
  await tasks.getByLabel('Task title').fill('Research sampling')
  await page.keyboard.press('Enter')
  await refresh
  await tasks.getByLabel('Task title').fill('Review the buffer')
  await page.keyboard.press('Enter')
  await expect(row(page, 'Research sampling')).toBeVisible()
  await expect(row(page, 'Review the buffer')).toBeVisible()
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('moves between an item and its tasks in one sheet', async ({ page, member }) => {
    expect(member).toBeTruthy()
    const { projectId, itemId } = await planReplay(page)
    for (let index = 1; index <= 20; index++) await post(page, '/tasks', { title: `Paper ${index}` })
    await page.goto(`/projects/${projectId}?item=${itemId}`)
    const item = page.getByRole('dialog', { name: 'Item details' })
    await item.getByRole('button', { name: 'Link a task' }).tap()
    const last = page.getByRole('option', { name: 'Paper 20' })
    await page.getByRole('option', { name: 'Paper 1', exact: true }).hover()
    await page.mouse.wheel(0, 2000)
    await expect(last).toBeInViewport()
    await last.tap()
    await item.locator('[data-row]', { hasText: 'Paper 20' }).tap()
    const task = page.getByRole('dialog', { name: 'Task details' })
    await expect(task.getByLabel('Title', { exact: true })).toHaveValue('Paper 20')
    await task.getByRole('button', { name: 'Experience Replay', exact: true }).tap()
    await expect(item.getByText('0 of 1 done')).toBeVisible()
    expect(await page.evaluate('document.documentElement.scrollWidth - window.innerWidth')).toBe(0)
  })
})
