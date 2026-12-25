import { randomBytes } from 'node:crypto'
import { test as base, expect, request, type Page } from '@playwright/test'
import { ADMIN, MEMBER_PASSWORD } from './accounts.ts'

export { expect }

export async function signIn(page: Page, username: string, password: string) {
  await page.goto('/')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

function randomClientAddress(): string {
  return ['10', ...randomBytes(3)].join('.')
}

async function createMember(baseURL: string, clientHeaders: Record<string, string>): Promise<string> {
  const username = `user-${randomBytes(4).toString('hex')}`
  const headers = { ...clientHeaders, origin: baseURL }
  const admin = await request.newContext({ baseURL, extraHTTPHeaders: headers })
  await admin.post('/api/v1/auth/login', { data: ADMIN })
  const created = await admin.post('/api/v1/admin/users', {
    data: { username, display_name: username, role: 'member' },
  })
  const { temporary_password: temporary } = await created.json()
  const member = await request.newContext({ baseURL, extraHTTPHeaders: headers })
  await member.post('/api/v1/auth/login', { data: { username, password: temporary } })
  await member.post('/api/v1/me/password', {
    data: { current_password: temporary, new_password: MEMBER_PASSWORD },
  })
  await Promise.all([admin.dispose(), member.dispose()])
  return username
}

export const test = base.extend<{ member: string }>({
  extraHTTPHeaders: async ({}, provide) => {
    await provide({ 'x-forwarded-for': randomClientAddress() })
  },
  member: async ({ page, baseURL, extraHTTPHeaders }, provide) => {
    const username = await createMember(baseURL ?? '', extraHTTPHeaders ?? {})
    await signIn(page, username, MEMBER_PASSWORD)
    await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible()
    await provide(username)
  },
})

export async function drag(page: Page, from: ReturnType<Page['locator']>, to: ReturnType<Page['locator']>) {
  const start = await from.boundingBox()
  const end = await to.boundingBox()
  if (!start || !end) throw new Error('Both ends of a drag must be visible')
  await page.mouse.move(start.x + 60, start.y + start.height / 2)
  await page.mouse.down()
  await page.mouse.move(start.x + 80, start.y + start.height / 2 + 10, { steps: 3 })
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 8 })
  await page.mouse.up()
}
