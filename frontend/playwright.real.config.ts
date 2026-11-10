import { resolve } from 'node:path'

import { defineConfig, devices } from '@playwright/test'

const API_PORT = 8766
const WEB_PORT = 5198
const python = resolve(
  '..',
  'backend',
  '.venv',
  process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
)

// Contrato real frontend-backend: sin API simulada y con base temporal desechable.
export default defineConfig({
  testDir: './tests/real',
  // El primer dibujo de PDF.js bajo el servidor de desarrollo tarda varios segundos
  // cuando el equipo está cargado; 30 s dejaba pruebas al límite.
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    timezoneId: 'America/Bogota',
    locale: 'es-CO',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: `"${python}" "${resolve('..', 'scripts', 'e2e_backend.py')}"`,
      url: `http://127.0.0.1:${API_PORT}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `npm run dev -- --host 127.0.0.1 --port ${WEB_PORT}`,
      url: `http://127.0.0.1:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { VITE_DEV_API_TARGET: `http://127.0.0.1:${API_PORT}` },
    },
  ],
})
