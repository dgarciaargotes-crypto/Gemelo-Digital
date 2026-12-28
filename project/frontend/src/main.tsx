import '@fontsource-variable/urbanist'
import '@fontsource-variable/urbanist/wght-italic.css'
import './styles/tokens.css'
import './styles/global.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'

import { App } from './App'
import { AppErrorBoundary } from './app/AppErrorBoundary'
import { SystemStatusProvider } from './features/system/SystemStatusProvider'
import { ThemeProvider } from './features/theme/ThemeProvider'

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('No se encontró el elemento raíz de la aplicación.')
}

createRoot(rootElement).render(
  <StrictMode>
    <AppErrorBoundary>
      <ThemeProvider>
        <SystemStatusProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </SystemStatusProvider>
      </ThemeProvider>
    </AppErrorBoundary>
  </StrictMode>,
)
