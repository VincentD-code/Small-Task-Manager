/**
 * The app proper. Loaded by main.tsx only after durable storage is ready,
 * because the stores read their saved state when this module graph loads.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { registerServiceWorker } from '../platform/pwa/register'
import { installPromptCapture, requestPersistentStorage } from '../platform/pwa/install'
import { installLaunchHandling } from '../platform/pwa/launch'
import { installEffects } from './effects'
import { installWindowSync } from '../state/window-sync'
import { installCalendarSync } from '../state/google-calendar'
import { installGoogleSync } from '../state/google-sync'

if (import.meta.env.PROD) {
  registerServiceWorker()
  // Keep the saved tree safe from storage eviction (granted quietly when installed).
  void requestPersistentStorage()
}
installPromptCapture()
installLaunchHandling()
installEffects()
installWindowSync()
installGoogleSync()
installCalendarSync()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
