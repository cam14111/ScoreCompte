import { registerSW as registerServiceWorker } from 'virtual:pwa-register'
import { offerUpdate } from '@/lib/versionUpdateHandler'

export function registerSW(): void {
  if ('serviceWorker' in navigator) {
    const updateSW = registerServiceWorker({
      immediate: true,
      onNeedRefresh() {
        void offerUpdate(() => updateSW(true))
      },
      onOfflineReady() {
        // App is ready for offline use - could show a toast here
        console.log('App ready for offline use')
      },
      onRegistered(registration) {
        // Check for updates periodically (every 30 minutes)
        if (registration) {
          setInterval(
            () => {
              registration.update()
            },
            30 * 60 * 1000,
          )
        }
      },
      onRegisterError(error) {
        console.error('Service worker registration error:', error)
      },
    })
  }
}
