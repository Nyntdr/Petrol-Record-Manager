<script setup>
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-vue-next'
import { useUiStore } from '../stores/ui.js'

const ui = useUiStore()

function iconFor(type) {
  if (type === 'success') return CheckCircle2
  if (type === 'error') return AlertCircle
  return Info
}
</script>

<template>
  <Teleport to="body">
    <div class="toast-stack" aria-live="polite" aria-atomic="true">
      <TransitionGroup name="toast">
        <div
          v-for="toast in ui.toasts"
          :key="toast.id"
          class="toast-item"
          :class="`is-${toast.type}`"
          role="status"
        >
          <component :is="iconFor(toast.type)" :size="15" class="toast-icon" />
          <span class="toast-msg">{{ toast.message }}</span>
          <button
            type="button"
            class="toast-dismiss"
            aria-label="Dismiss notification"
            @click="ui.dismissToast(toast.id)"
          >
            <X :size="13" />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-stack {
  position: fixed;
  bottom: calc(var(--bottom-nav-height) + var(--safe-bottom) + var(--space-3));
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: min(calc(100vw - 32px), 380px);
  z-index: 120;
  pointer-events: none;
}

@media (min-width: 840px) {
  .toast-stack {
    bottom: var(--space-6);
    left: auto;
    right: var(--space-6);
    transform: none;
  }
}

.toast-item {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  background-color: var(--surface-elevated);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
  font-size: var(--text-xs);
  font-weight: 500;
  color: var(--text);
}

.toast-item.is-success .toast-icon {
  color: var(--primary);
}

.toast-item.is-error .toast-icon {
  color: var(--danger);
}

.toast-item.is-info .toast-icon {
  color: var(--accent);
}

.toast-msg {
  flex: 1;
  line-height: 1.4;
}

.toast-dismiss {
  background: none;
  border: 0;
  color: var(--text-muted);
  cursor: pointer;
  padding: 2px;
  display: inline-flex;
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity var(--dur-base) var(--ease-out), transform var(--dur-base) var(--ease-out);
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
</style>
