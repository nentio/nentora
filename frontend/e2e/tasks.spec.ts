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
  await page.keyboard.press('Escape')
  await expect(page.getByRole('complementary', { name: 'Task details' })).toBeHidden()
  await expect(row(page, 'Longer title')).toBeVisible()
  await page.reload()
  await expect(row(page, 'Longer title')).toBeVisible()
})

test('reschedules by dragging onto the week and reorders by dragging and keyboard', async ({ page, member }) => {
  expect(member).toBeTruthy()
  for (const title of ['Alpha', 'Beta', 'Gamma']) await addWithKeyboard(page, title)
  const titles = page.locator('[data-row]')
  await expect(titles).toHaveText([/Alpha/, /Beta/, /Gamma/])

  await drag(page, row(page, 'Alpha'), row(page, 'Gamma'))
  await expect(titles).toHaveText([/Beta/, /Gamma/, /Alpha/])
  await row(page, 'Alpha').focus()
  await page.keyboard.press('Alt+ArrowUp')
  await expect(titles).toHaveText([/Beta/, /Alpha/, /Gamma/])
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
