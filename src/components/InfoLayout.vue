<script setup>
import { ArrowLeft } from 'lucide-vue-next'
import { useRoute } from 'vue-router'

defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' }
})

const route = useRoute()
const tabs = [
  { to: '/privacy', name: 'privacy', label: 'Privacy Notice' },
  { to: '/data-storage', name: 'data-storage', label: 'Data & Storage' },
  { to: '/terms', name: 'terms', label: 'Terms of Use' },
  { to: '/about', name: 'about', label: 'About' }
]
</script>

<template>
  <article class="info-page">
    <div class="info-back">
      <router-link to="/settings" class="btn-link">
        <ArrowLeft :size="13" />
        <span>Back to Settings</span>
      </router-link>
    </div>

    <header class="page-header">
      <div>
        <div class="page-eyebrow">Legal & information</div>
        <h1 class="page-title">{{ title }}</h1>
        <p v-if="subtitle" class="page-subtitle">{{ subtitle }}</p>
      </div>
    </header>

    <nav class="info-tabs" aria-label="Information pages">
      <router-link
        v-for="tab in tabs"
        :key="tab.name"
        :to="tab.to"
        class="chip"
        :class="{ 'is-active': route.name === tab.name }"
      >
        {{ tab.label }}
      </router-link>
    </nav>

    <div class="info-content">
      <slot />
    </div>
  </article>
</template>

<style scoped>
.info-page {
  max-width: 760px;
}

.info-back {
  margin-bottom: var(--space-3);
}

.info-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: var(--space-6);
}

.info-tabs .chip {
  display: inline-flex;
  align-items: center;
}

.info-content {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
  font-size: var(--text-sm);
  line-height: 1.65;
  color: var(--text-secondary);
}

.info-content :deep(section) {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-bottom: var(--space-5);
  border-bottom: 1px solid var(--border-subtle);
}

.info-content :deep(section:last-child) {
  border-bottom: 0;
  padding-bottom: 0;
}

.info-content :deep(h2) {
  font-size: var(--text-base);
  font-weight: 700;
  color: var(--text);
  letter-spacing: -0.015em;
}

.info-content :deep(ul) {
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.info-content :deep(strong) {
  color: var(--text);
  font-weight: 600;
}

.info-content :deep(.meta-note) {
  font-size: var(--text-xs);
  color: var(--text-muted);
}

.info-content :deep(.trust-strip) {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-4);
  background-color: var(--surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.info-content :deep(.trust-strip svg) {
  color: var(--primary);
  flex-shrink: 0;
  margin-top: 2px;
}
</style>
