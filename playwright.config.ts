import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

const localChromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const useChromeChannel = !process.env.CI && process.platform === 'darwin' && existsSync(localChromePath);

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],
  outputDir: 'test-results',
  use: {
    viewport: { width: 1440, height: 920 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'off',
  },
  projects: [
    {
      name: 'browser',
      testMatch: /.*browser\/.*\.spec\.ts/,
      use: {
        browserName: 'chromium',
        ...(useChromeChannel ? { channel: 'chrome' } : {}),
      },
    },
    {
      name: 'electron',
      testMatch: /.*electron\/.*\.spec\.ts/,
    },
  ],
});
