import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './index.css'
import { loadSettings } from './settings'

// Loaded first, so that the app never flashes in the wrong theme. Without them it starts as Windows looks.
void loadSettings()
  .catch(() => undefined)
  .then((settings) =>
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App initialSettings={settings} />
      </StrictMode>,
    ),
  )
