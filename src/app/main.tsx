import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { registerServiceWorker } from '../platform/pwa/register'
import { initCanopyPresets } from '../platform/canopy-presets'
import { isDevMode } from '../platform/devmode'
import { installEffects } from './effects'

if (import.meta.env.PROD) registerServiceWorker()
initCanopyPresets(isDevMode())
installEffects()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
