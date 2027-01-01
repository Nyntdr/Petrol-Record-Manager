<script setup>
import BaseModal from './BaseModal.vue'
import { useUiStore } from '../stores/ui.js'

const ui = useUiStore()
</script>

<template>
  <BaseModal
    :open="ui.installGuideOpen"
    :title="ui.installGuideMode === 'ios' ? 'Install on iPhone or iPad' : 'Install FuelTrack Garnus'"
    @close="ui.closeInstallGuide()"
  >
    <div v-if="ui.installGuideMode === 'ios'" class="guide-body">
      <p>To add FuelTrack Garnus to your home screen with full offline support:</p>
      <ol>
        <li>Tap the <strong>Share</strong> button at the bottom of Safari.</li>
        <li>Scroll down and choose <strong>Add to Home Screen</strong>.</li>
        <li>Tap <strong>Add</strong> in the top-right corner.</li>
      </ol>
    </div>

    <div v-else class="guide-body">
      <p>Install FuelTrack Garnus as a standalone app for offline access without browser chrome:</p>
      <ul>
        <li><strong>Android (Chrome / Edge / Samsung):</strong> Open the browser menu (⋮) and tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
        <li><strong>Desktop (Chrome / Edge):</strong> Click the install icon in the right side of the address bar.</li>
      </ul>
    </div>

    <template #footer>
      <button type="button" class="btn btn-primary" @click="ui.closeInstallGuide()">Got it</button>
    </template>
  </BaseModal>
</template>

<style scoped>
.guide-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  line-height: 1.55;
}

.guide-body ol,
.guide-body ul {
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>
