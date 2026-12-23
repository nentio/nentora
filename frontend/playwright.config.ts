import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'
import { ADMIN } from './e2e/accounts.ts'

const PORT = 8099
const ORIGIN = `http://localhost:${PORT}`

process.env.E2E_DATABASE ??= join(mkdtempSync(join(tmpdir(), 'nentora-e2e-')), 'nentora.db')

export default defineConfig({
  testDir: 'e2e',
  outputDir: '../test-results',
  fullyParallel: true,
  workers: 3,
  timeout: 30_000,
  use: { baseURL: ORIGIN, channel: 'chrome', viewport: { width: 1280, height: 800 }, trace: 'retain-on-failure' },
  webServer: {
    command: 'cargo run --quiet --manifest-path ../backend/Cargo.toml -- serve',
    url: `${ORIGIN}/healthz`,
    timeout: 180_000,
    env: {
      NENTORA_DATABASE: process.env.E2E_DATABASE,
      NENTORA_LISTEN: `127.0.0.1:${PORT}`,
      NENTORA_PUBLIC_URL: ORIGIN,
      NENTORA_TRUST_PROXY: 'true',
      NENTORA_ADMIN_USERNAME: ADMIN.username,
      NENTORA_ADMIN_PASSWORD: ADMIN.password,
      NENTORA_LOG: 'warn',
    },
  },
})
