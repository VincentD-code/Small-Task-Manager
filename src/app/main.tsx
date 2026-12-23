import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { registerServiceWorker } from '../platform/pwa/register'
import { installPromptCapture, requestPersistentStorage } from '../platform/pwa/install'
import { installLaunchHandling } from '../platform/pwa/launch'
import { initCanopyPresets } from '../platform/canopy-presets'
import { isDevMode } from '../platform/devmode'
import { applyRenderPrefs } from '../platform/flags'
import { installEffects } from './effects'

if (import.meta.env.PROD) {
  registerServiceWorker()
  // Keep the saved tree safe from storage eviction (granted quietly when installed).
  void requestPersistentStorage()
}
installPromptCapture()
installLaunchHandling()
initCanopyPresets(isDevMode())
applyRenderPrefs()
installEffects()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
