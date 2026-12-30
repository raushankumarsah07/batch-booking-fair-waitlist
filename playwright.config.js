import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4287',
    viewport: { width: 1440, height: 960 },
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node server/start.js --demo',
    url: 'http://127.0.0.1:4287',
    env: { DB_PATH: ':memory:', PORT: '4287', CLOCK: 'real' },
  },
})
