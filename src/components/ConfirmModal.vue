<script setup>
import { computed, ref, watch } from 'vue'
import BaseModal from './BaseModal.vue'
import { useUiStore } from '../stores/ui.js'

const ui = useUiStore()
const typedText = ref('')
const busy = ref(false)

const dialog = computed(() => ui.confirmDialog)

watch(dialog, () => {
  typedText.value = ''
  busy.value = false
})

const canConfirm = computed(() => {
  if (!dialog.value?.requireText) return true
  return typedText.value.trim().toUpperCase() === dialog.value.requireText.toUpperCase()
})

async function handleConfirm() {
  if (!canConfirm.value || busy.value || !dialog.value) return
  busy.value = true
  try {
    await dialog.value.onConfirm?.()
    ui.closeConfirm()
  } catch (err) {
    ui.showToast(err?.message || 'Action failed.', 'error')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <BaseModal :open="Boolean(dialog)" :title="dialog?.title || ''" @close="ui.closeConfirm()">
    <div v-if="dialog" class="confirm-content">
      <p>{{ dialog.message }}</p>
      <div v-if="dialog.requireText" class="field">
        <label class="field-label" for="confirm-required-input">
          Type <strong>{{ dialog.requireText }}</strong> to confirm
        </label>
        <input
          id="confirm-required-input"
          v-model="typedText"
          type="text"
          class="input"
          :placeholder="dialog.requireText"
          autocomplete="off"
          @keydown.enter="handleConfirm"
        />
      </div>
    </div>

    <template #footer>
      <button type="button" class="btn btn-secondary" @click="ui.closeConfirm()">
        {{ dialog?.cancelLabel || 'Cancel' }}
      </button>
      <button
        type="button"
        class="btn"
        :class="dialog?.tone === 'primary' ? 'btn-primary' : 'btn-danger'"
        :disabled="!canConfirm || busy"
        @click="handleConfirm"
      >
        {{ busy ? 'Working…' : dialog?.confirmLabel || 'Confirm' }}
      </button>
    </template>
  </BaseModal>
</template>

<style scoped>
.confirm-content {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  line-height: 1.55;
  color: var(--text-secondary);
}
</style>
