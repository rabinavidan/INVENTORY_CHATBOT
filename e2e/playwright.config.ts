import { defineConfig, devices } from '@playwright/test';

const PORT = 4100;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testMatch: '*.spec.ts',
  forbidOnly: isCI,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  // The phones come first because that is how the bot will be used. The iPhone runs in WebKit, Safari's engine.
  projects: [
    { name: 'phone', use: devices['Pixel 7'] },
    { name: 'iphone', use: devices['iPhone 15'] },
    { name: 'desktop', use: devices['Desktop Chrome'] },
  ],
  webServer: {
    command: 'npm run build -w @inventory/web --prefix .. && tsx start-app.ts',
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}/api/health`,
    // The first run downloads the embedding model.
    timeout: 240_000,
  },
});
