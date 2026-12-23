import { drag, expect, test } from './fixtures.ts'

test('plans a project from idea to milestone to progress', async ({ page, member }) => {
  const name = `Project of ${member}`
  await page.getByRole('link', { name: 'Overview' }).click()
  await page.getByRole('button', { name: 'New project' }).click()
  await page.getByLabel('Name').fill(name)
  await page.getByRole('button', { name: 'Create project' }).click()
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()

  const idea = page.locator('[data-row]', { hasText: 'Offline support' })
  await page.keyboard.press('i')
  await page.getByLabel('Idea', { exact: true }).fill('Offline support')
  await page.keyboard.press('Enter')
  await expect(idea).toBeVisible()

  await page.getByRole('button', { name: 'New milestone' }).click()
  await page.getByLabel('Name').fill('MVP')
  await page.getByRole('button', { name: 'Create milestone' }).click()
  const milestone = page.locator('section', { has: page.getByRole('heading', { name: 'MVP' }) })
  await milestone.getByLabel('Add to MVP').fill('Daily planner')
  await page.keyboard.press('Enter')
  await expect(milestone.getByText('0 of 1 done')).toBeVisible()

  await drag(page, idea, milestone.locator('[data-row]', { hasText: 'Daily planner' }))
  await expect(milestone.locator('[data-row]')).toHaveText([/Offline support/, /Daily planner/])
  await expect(milestone.getByText('0 of 1 done')).toBeVisible()

  await page.getByRole('link', { name: 'Board' }).click()
  const completed = page.getByRole('region', { name: 'Completed' })
  await drag(page, page.locator('[data-row]', { hasText: 'Daily planner' }), completed.getByLabel('Add an item'))
  await expect(completed.locator('[data-row]')).toHaveText([/Daily planner/])
  await page.reload()
  await expect(completed.locator('[data-row]')).toHaveText([/Daily planner/])
  await expect(page.getByText('1 of 1 done')).toBeVisible()
})

test('archives, restores, and deletes a project', async ({ page, member }) => {
  const name = `Archive of ${member}`
  await page.getByRole('link', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New project' }).click()
  await page.getByLabel('Name').fill(name)
  await page.getByRole('button', { name: 'Create project' }).click()
  await page.getByRole('button', { name: 'Project actions' }).click()
  await page.getByRole('menuitem', { name: 'Archive' }).click()
  await expect(page.getByText('This project is archived.')).toBeVisible()
  await page.getByRole('button', { name: 'Restore' }).click()
  await expect(page.getByText('This project is archived.')).toBeHidden()
  await page.getByRole('button', { name: 'Project actions' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Delete project' }).click()
  await expect(page).toHaveURL(/\/projects$/)
  await expect(page.getByText(name)).toHaveCount(0)
})

test('discards a new item with Escape', async ({ page, member }) => {
  await page.getByRole('link', { name: 'Projects', exact: true }).click()
  await page.getByRole('button', { name: 'New project' }).click()
  await page.getByLabel('Name').fill(`Ideas of ${member}`)
  await page.getByRole('button', { name: 'Create project' }).click()
  const composer = page.getByPlaceholder('Capture an idea')
  await composer.fill('Half an idea')
  await composer.press('Escape')
  await expect(composer).toHaveValue('')
  await composer.fill('Whole idea')
  await composer.blur()
  await expect(page.locator('[data-row]')).toHaveText([/Whole idea/])
})
