<script setup>
import { nextTick, onUnmounted, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: '' },
  wide: { type: Boolean, default: false }
})

const emit = defineEmits(['close'])
const dialogRef = ref(null)
let prevOverflow = ''

function lockScroll() {
  prevOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
}

function unlockScroll() {
  document.body.style.overflow = prevOverflow || ''
}

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      lockScroll()
      await nextTick()
      dialogRef.value?.focus()
    } else {
      unlockScroll()
    }
  }
)

onUnmounted(() => {
  if (props.open) unlockScroll()
})
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="open"
        class="modal-backdrop"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        @click.self="emit('close')"
      >
        <div
          ref="dialogRef"
          class="modal-panel"
          :class="{ 'is-wide': wide }"
          tabindex="-1"
        >
          <header class="modal-head">
            <h2 class="modal-title">{{ title }}</h2>
            <button
              type="button"
              class="btn-icon modal-close"
              aria-label="Close dialog"
              @click="emit('close')"
            >
              <X :size="16" />
            </button>
          </header>

          <div class="modal-body">
            <slot />
          </div>

          <footer v-if="$slots.footer" class="modal-foot">
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  background-color: var(--backdrop);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-4);
  z-index: 100;
}

.modal-panel {
  width: 100%;
  max-width: 440px;
  max-height: 88vh;
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-modal);
  display: flex;
  flex-direction: column;
  outline: none;
}

.modal-panel.is-wide {
  max-width: 560px;
}

.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-4) var(--space-5);
  border-bottom: 1px solid var(--border-subtle);
}

.modal-title {
  font-size: var(--text-md);
  font-weight: 700;
  letter-spacing: -0.015em;
}

.modal-close {
  border-color: transparent;
  width: 32px;
  height: 32px;
}

.modal-body {
  padding: var(--space-5);
  overflow-y: auto;
  font-size: var(--text-sm);
  color: var(--text-secondary);
}

.modal-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-2);
  padding: var(--space-4) var(--space-5);
  border-top: 1px solid var(--border-subtle);
  flex-wrap: wrap;
}
</style>
