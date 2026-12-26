import { defineConfig } from '@playwright/test';

const target = process.env.QA_TARGET ?? 'local';

export default defineConfig({
  testDir: './qa',
  globalSetup: './qa/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  reporter: [
    ['list'],
    ['json', { outputFile: `qa-report/playwright-${target}.json` }],
  ],
  outputDir: 'qa-report/.artifacts',
  use: {
    headless: true,
    ignoreHTTPSErrors: true,
    actionTimeout: 12_000,
    navigationTimeout: 35_000,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
});
