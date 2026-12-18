import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';

// Los tests de audio real (render offline) corren en Chrome. Por defecto usan el Chrome
// instalado; con PW_CHANNEL=chromium usan el de Playwright (`npx playwright install chromium`).
const channel = process.env.PW_CHANNEL ?? 'chrome';

export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        // React, Immer y Zustand en su propio archivo: cambian poco y quedan en caché entre deploys.
        codeSplitting: { groups: [{ name: 'vendor', test: /node_modules/ }] },
      },
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts'],
          exclude: ['src/**/*.browser.test.ts'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'browser',
          include: ['src/**/*.browser.test.ts'],
          browser: {
            enabled: true,
            headless: true,
            screenshotFailures: false,
            provider: playwright({ launchOptions: { channel } }),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
});
