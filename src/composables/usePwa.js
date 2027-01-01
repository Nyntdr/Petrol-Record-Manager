import { useUiStore } from '../stores/ui.js'

let deferredPrompt = null
let updateSWFn = null
let initialized = false

function detectStandalone() {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true ||
    document.referrer.includes('android-app://')
  )
}

export function isIosSafari() {
  if (typeof window === 'undefined') return false
  const ua = window.navigator.userAgent.toLowerCase()
  return /iphone|ipad|ipod/.test(ua) && !detectStandalone()
}

export function usePwa() {
  const ui = useUiStore()

  function setupPwa() {
    if (initialized || typeof window === 'undefined') return
    initialized = true

    ui.isStandalone = detectStandalone()

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault()
      deferredPrompt = e
      ui.canPromptInstall = true
    })

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null
      ui.canPromptInstall = false
      ui.isStandalone = true
      ui.showToast('FuelTrack Garnus installed on your device.', 'success')
    })

    try {
      window.matchMedia('(display-mode: standalone)').addEventListener('change', () => {
        ui.isStandalone = detectStandalone()
      })
    } catch {}

    // Protect local IndexedDB data from automatic browser eviction where supported.
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(() => {})
    }

    // Register Workbox service worker in production builds only.
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      import('virtual:pwa-register')
        .then(({ registerSW }) => {
          updateSWFn = registerSW({
            immediate: true,
            onNeedRefresh() {
              ui.updateAvailable = true
            },
            onOfflineReady() {
              ui.showToast('Ready for offline use.', 'info', 2500)
            }
          })
        })
        .catch(() => {})
    }
  }

  async function promptInstall() {
    if (ui.isStandalone) {
      ui.showToast('FuelTrack Garnus is already installed.', 'info')
      return
    }

    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt()
        const choice = await deferredPrompt.userChoice
        if (choice.outcome === 'accepted') {
          ui.showToast('Installing FuelTrack Garnus…', 'success')
        }
      } catch {
        // Ignore canceled/blocked prompt errors
      } finally {
        deferredPrompt = null
        ui.canPromptInstall = false
      }
      return
    }

    ui.openInstallGuide(isIosSafari() ? 'ios' : 'generic')
  }

  function applyUpdate() {
    if (typeof updateSWFn === 'function') {
      updateSWFn(true)
    } else {
      window.location.reload()
    }
  }

  function dismissBanner() {
    ui.installBannerDismissed = true
  }

  return {
    setupPwa,
    promptInstall,
    applyUpdate,
    dismissBanner
  }
}
