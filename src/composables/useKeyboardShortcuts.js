import { onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useUiStore } from '../stores/ui.js'
import { useSettingsStore } from '../stores/settings.js'

export function useKeyboardShortcuts() {
  const router = useRouter()
  const ui = useUiStore()
  const settings = useSettingsStore()

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      if (ui.hasOpenModal) {
        e.preventDefault()
        ui.closeTopModal()
      }
      return
    }

    const tag = e.target?.tagName ? e.target.tagName.toLowerCase() : ''
    const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable
    if (isTyping || ui.hasOpenModal || settings.shouldShowOnboarding || e.metaKey || e.ctrlKey || e.altKey) return

    const key = e.key.toLowerCase()
    if (e.key === '1') router.push('/')
    else if (e.key === '2') router.push('/records')
    else if (e.key === '3' || key === 'n') router.push('/add')
    else if (e.key === '4') router.push('/insights')
    else if (e.key === '5') router.push('/settings')
    else if (e.key === '/') {
      e.preventDefault()
      router.push('/records').then(() => {
        requestAnimationFrame(() => {
          document.getElementById('records-search-input')?.focus()
        })
      })
    }
  }

  onMounted(() => window.addEventListener('keydown', onKeyDown))
  onUnmounted(() => window.removeEventListener('keydown', onKeyDown))
}
