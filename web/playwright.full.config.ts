import { defineConfig } from '@playwright/test';

// E2E toàn luồng với backend THẬT (không mock). Cần: backend chạy ở :3000 (CORS cho :3100), DB đã nạp schema,
// worker outbox bật (OUTBOX_WORKER_INTERVAL_MS), và đã chạy `npm run seed` ở backend (có tài khoản admin demo).
export default defineConfig({
  testDir: './e2e-full',
  workers: 1,
  timeout: 90_000,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:3100',
    trace: 'off',
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  webServer: {
    command: 'npm run build && npx next start -p 3100',
    url: 'http://localhost:3100',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
