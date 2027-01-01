<script setup>
import { computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { useFuelStore } from './stores/fuel.js'
import { useSettingsStore } from './stores/settings.js'
import { useUiStore } from './stores/ui.js'
import { usePwa } from './composables/usePwa.js'
import { useKeyboardShortcuts } from './composables/useKeyboardShortcuts.js'
import AppShell from './components/AppShell.vue'
import OnboardingFlow from './components/OnboardingFlow.vue'
import ToastContainer from './components/ToastContainer.vue'
import RecordDetailModal from './components/RecordDetailModal.vue'
import ConfirmModal from './components/ConfirmModal.vue'
import ImportPreviewModal from './components/ImportPreviewModal.vue'
import PwaInstallModal from './components/PwaInstallModal.vue'

const route = useRoute()
const fuelStore = useFuelStore()
const settingsStore = useSettingsStore()
const uiStore = useUiStore()
const { setupPwa } = usePwa()

useKeyboardShortcuts()

const showOnboardingOverlay = computed(
  () => fuelStore.initialized && settingsStore.shouldShowOnboarding && !route.meta?.infoPage
)

let mediaQuery = null
function onSystemThemeChange() {
  if (settingsStore.prefs.theme === 'system') {
    settingsStore.applyTheme('system')
  }
}

onMounted(async () => {
  setupPwa()
  await fuelStore.init()

  if (fuelStore.migrationInfo?.source === 'localStorage' && fuelStore.migrationInfo?.migratedCount > 0) {
    const note = fuelStore.migrationInfo.convertedFromImperial
      ? ' (converted from imperial to canonical metric storage)'
      : ''
    uiStore.showToast(
      `Migrated ${fuelStore.migrationInfo.migratedCount} existing records to IndexedDB${note}.`,
      'success',
      4500
    )
  }

  if (window.matchMedia) {
    mediaQuery = window.matchMedia('(prefers-color-scheme: light)')
    mediaQuery.addEventListener('change', onSystemThemeChange)
  }
})

onUnmounted(() => {
  if (mediaQuery) {
    mediaQuery.removeEventListener('change', onSystemThemeChange)
  }
})
</script>

<template>
  <AppShell>
    <div v-if="fuelStore.loading && !fuelStore.initialized" class="boot-state">
      Loading your fuel journal…
    </div>
    <div v-else-if="fuelStore.error" class="panel boot-error" role="alert">
      <h2>Storage unavailable</h2>
      <p>{{ fuelStore.error }}</p>
      <button type="button" class="btn btn-primary" @click="fuelStore.init()">Retry</button>
    </div>
    <router-view v-else />
  </AppShell>

  <OnboardingFlow v-if="showOnboardingOverlay" />
  <RecordDetailModal />
  <ConfirmModal />
  <ImportPreviewModal />
  <PwaInstallModal />
  <ToastContainer />
</template>

<style scoped>
.boot-state {
  padding: var(--space-12) var(--space-4);
  text-align: center;
  color: var(--text-secondary);
  font-size: var(--text-sm);
}

.boot-error {
  max-width: 440px;
  margin: var(--space-10) auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  align-items: flex-start;
}

.boot-error h2 {
  font-size: var(--text-lg);
}

.boot-error p {
  color: var(--text-secondary);
  font-size: var(--text-sm);
}
</style>
