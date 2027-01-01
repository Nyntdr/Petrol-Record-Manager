import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

let toastSeq = 0

export const useUiStore = defineStore('ui', () => {
  const toasts = ref([])
  const activeModalCount = ref(0)

  // Shared modal states
  const detailRecordId = ref(null)
  const confirmDialog = ref(null) // { title, message, confirmLabel, cancelLabel, tone, requireText, onConfirm }
  const importPreview = ref(null) // parsed import payload
  const installGuideOpen = ref(false)
  const installGuideMode = ref('generic') // 'ios' | 'generic'

  // PWA state
  const isStandalone = ref(false)
  const canPromptInstall = ref(false)
  const installBannerDismissed = ref(false)
  const updateAvailable = ref(false)

  const hasOpenModal = computed(
    () =>
      activeModalCount.value > 0 ||
      Boolean(detailRecordId.value) ||
      Boolean(confirmDialog.value) ||
      Boolean(importPreview.value) ||
      installGuideOpen.value
  )

  function showToast(message, type = 'info', duration = 3200) {
    const id = ++toastSeq
    toasts.value = [...toasts.value, { id, message, type }]
    if (duration > 0) {
      setTimeout(() => dismissToast(id), duration)
    }
    return id
  }

  function dismissToast(id) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  function openDetailModal(recordId) {
    detailRecordId.value = recordId
  }

  function closeDetailModal() {
    detailRecordId.value = null
  }

  function openConfirm(options) {
    confirmDialog.value = {
      title: options.title || 'Confirm',
      message: options.message || '',
      confirmLabel: options.confirmLabel || 'Confirm',
      cancelLabel: options.cancelLabel || 'Cancel',
      tone: options.tone || 'danger',
      requireText: options.requireText || '',
      onConfirm: options.onConfirm
    }
  }

  function closeConfirm() {
    confirmDialog.value = null
  }

  function openImportPreview(parsed) {
    importPreview.value = parsed
  }

  function closeImportPreview() {
    importPreview.value = null
  }

  function openInstallGuide(mode = 'generic') {
    installGuideMode.value = mode
    installGuideOpen.value = true
  }

  function closeInstallGuide() {
    installGuideOpen.value = false
  }

  function closeTopModal() {
    if (confirmDialog.value) {
      confirmDialog.value = null
      return true
    }
    if (importPreview.value) {
      importPreview.value = null
      return true
    }
    if (installGuideOpen.value) {
      installGuideOpen.value = false
      return true
    }
    if (detailRecordId.value) {
      detailRecordId.value = null
      return true
    }
    return false
  }

  return {
    toasts,
    hasOpenModal,
    detailRecordId,
    confirmDialog,
    importPreview,
    installGuideOpen,
    installGuideMode,
    isStandalone,
    canPromptInstall,
    installBannerDismissed,
    updateAvailable,
    activeModalCount,
    showToast,
    dismissToast,
    openDetailModal,
    closeDetailModal,
    openConfirm,
    closeConfirm,
    openImportPreview,
    closeImportPreview,
    openInstallGuide,
    closeInstallGuide,
    closeTopModal
  }
})
