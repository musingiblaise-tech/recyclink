import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  timeout: 30_000,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:12000', trace: 'off' },
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:12000',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
