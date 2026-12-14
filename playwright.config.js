import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4175/ScoreCompte/'

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4175 --strictPort',
    url: baseURL,
    env: {
      VITE_GOOGLE_CLIENT_ID: 'test.apps.googleusercontent.com',
      VITE_GOOGLE_REDIRECT_URI: baseURL,
    },
  },
})
