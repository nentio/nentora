import { randomBytes } from 'node:crypto'
import { ADMIN, MEMBER_PASSWORD } from './accounts.ts'
import { expect, signIn, test } from './fixtures.ts'

test('an administrator creates an account whose owner picks a password', async ({ page, browser }) => {
  const username = `new-${randomBytes(4).toString('hex')}`
  await signIn(page, ADMIN.username, ADMIN.password)
  await page.getByRole('link', { name: 'Administration' }).click()
  await page.getByRole('button', { name: 'New account' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Newcomer')
  await page.getByLabel('Username').fill(username)
  await page.getByRole('button', { name: 'Create account' }).click()
  const temporary = await page.getByTestId('temporary-password').innerText()

  const other = await (await browser.newContext()).newPage()
  await signIn(other, username, temporary)
  await expect(other.getByRole('heading', { name: 'Choose your own password' })).toBeVisible()
  await other.goto('/today')
  await expect(other.getByRole('heading', { name: 'Choose your own password' })).toBeVisible()
  await other.getByLabel('Temporary password').fill(temporary)
  await other.getByLabel('New password', { exact: true }).fill(MEMBER_PASSWORD)
  await other.getByLabel('Repeat new password').fill(MEMBER_PASSWORD)
  await other.getByRole('button', { name: 'Save password' }).click()
  await expect(other.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible()
  await expect(other.getByRole('link', { name: 'Administration' })).toHaveCount(0)
  await other.goto('/administration')
  await expect(other).toHaveURL(/\/today$/)
})

test('two-factor sign-in works with a recovery code', async ({ page, member }) => {
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Set up two-factor' }).click()
  await page.getByLabel('Confirm your password').fill('wrong password')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByText('That password is incorrect.')).toBeVisible()
  await page.getByLabel('Confirm your password').fill(MEMBER_PASSWORD)
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByAltText('QR code for your authenticator app')).toBeVisible()
  const key = await page.getByRole('paragraph').filter({ has: page.getByLabel('Copy key') }).innerText()
  await page.getByLabel('Six-digit code').fill(await totp(key.trim()))
  await page.getByRole('button', { name: 'Turn on two-factor' }).click()
  const recoveryCode = await page.getByRole('listitem').filter({ hasText: /^\w{4}(-\w{4}){3}$/ }).first().innerText()
  await page.getByRole('button', { name: 'I have stored them' }).click()

  await page.getByRole('button', { name: `Account of ${member}` }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await signIn(page, member, MEMBER_PASSWORD)
  await page.getByLabel('Code').fill(recoveryCode)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible()
})

test('turning on two-factor signs out other devices', async ({ page, browser, member }) => {
  const other = await (await browser.newContext()).newPage()
  await signIn(other, member, MEMBER_PASSWORD)
  await expect(other.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible()

  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByText('Last active')).toHaveCount(2)
  await page.getByRole('button', { name: 'Set up two-factor' }).click()
  await page.getByLabel('Confirm your password').fill(MEMBER_PASSWORD)
  await page.getByRole('button', { name: 'Continue' }).click()
  const key = await page.getByRole('paragraph').filter({ has: page.getByLabel('Copy key') }).innerText()
  await page.getByLabel('Six-digit code').fill(await totp(key.trim()))
  await page.getByRole('button', { name: 'Turn on two-factor' }).click()
  await page.getByRole('button', { name: 'I have stored them' }).click()
  await expect(page.getByText('This device')).toBeVisible()
  await expect(page.getByText('Last active')).toHaveCount(0)

  await other.reload()
  await expect(other.getByRole('heading', { name: 'Sign in' })).toBeVisible()
})

test('returns to the requested page after an expired session', async ({ page, member }) => {
  await page.goto('/projects')
  await expect(page.getByRole('heading', { name: 'Projects', level: 1 })).toBeVisible()
  await page.context().clearCookies()
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await page.getByLabel('Username').fill(member)
  await page.getByLabel('Password').fill(MEMBER_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible()
})

test('shows secrets that are created while someone tries to leave', async ({ page, member }) => {
  expect(member).toBeTruthy()
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('button', { name: 'Set up two-factor' }).click()
  await page.getByLabel('Confirm your password').fill(MEMBER_PASSWORD)
  await page.getByRole('button', { name: 'Continue' }).click()
  const key = await page.getByRole('paragraph').filter({ has: page.getByLabel('Copy key') }).innerText()
  await page.route('**/api/v1/me/mfa/enable', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000))
    await route.continue()
  })
  await page.getByLabel('Six-digit code').fill(await totp(key.trim()))
  await page.getByRole('button', { name: 'Turn on two-factor' }).click()
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'I have stored them' })).toBeVisible()
})

test('shows a temporary password that is created while someone tries to leave', async ({ page }) => {
  await signIn(page, ADMIN.username, ADMIN.password)
  await page.getByRole('link', { name: 'Administration' }).click()
  await page.route('**/api/v1/admin/users', async (route) => {
    if (route.request().method() === 'POST') await new Promise((resolve) => setTimeout(resolve, 1000))
    await route.continue()
  })
  await page.getByRole('button', { name: 'New account' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Newcomer')
  await page.getByLabel('Username').fill(`new-${randomBytes(4).toString('hex')}`)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('button', { name: 'Create account' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('temporary-password')).toBeVisible()
})

async function totp(base32: string): Promise<string> {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const bits = [...base32].map((character) => alphabet.indexOf(character).toString(2).padStart(5, '0')).join('')
  const secret = Uint8Array.from(bits.match(/.{8}/g) ?? [], (byte) => parseInt(byte, 2))
  const counter = new DataView(new ArrayBuffer(8))
  counter.setBigUint64(0, BigInt(Math.floor(Date.now() / 30_000)))
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign'])
  const digest = new DataView(await crypto.subtle.sign('HMAC', key, counter))
  const offset = digest.getUint8(19) & 15
  return String((digest.getUint32(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}
