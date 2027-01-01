<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import {
  Download,
  Fuel,
  LayoutDashboard,
  LineChart,
  List,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  X
} from 'lucide-vue-next'
import { useSettingsStore } from '../stores/settings.js'
import { useUiStore } from '../stores/ui.js'
import { usePwa } from '../composables/usePwa.js'

const route = useRoute()
const settings = useSettingsStore()
const ui = useUiStore()
const { promptInstall, applyUpdate, dismissBanner } = usePwa()

const isLightTheme = computed(() => {
  if (settings.prefs.theme === 'light') return true
  if (settings.prefs.theme === 'dark') return false
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches
})

const navItems = [
  { to: '/', name: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, kbd: '1' },
  { to: '/records', name: 'records', label: 'Records', icon: List, kbd: '2' },
  { to: '/add', name: 'add', label: 'Add', fullLabel: 'Add Fill-up', icon: Plus, isPrimary: true, kbd: '3' },
  { to: '/insights', name: 'insights', label: 'Insights', icon: LineChart, kbd: '4' },
  { to: '/settings', name: 'settings', label: 'Settings', icon: Settings, kbd: '5' }
]

function isActive(item) {
  if (item.name === 'add' && route.name === 'edit') return true
  return route.name === item.name
}
</script>

<template>
  <div class="app-shell">
    <!-- Mobile Top Header (frosted glass, uncluttered) -->
    <header class="mobile-header" role="banner">
      <router-link to="/" class="brand">
        <span class="brand-mark" aria-hidden="true">
          <Fuel :size="16" :stroke-width="2.3" />
        </span>
        <span class="brand-name">FuelTrack Garnus</span>
      </router-link>

      <div class="header-actions">
        <button
          v-if="!ui.isStandalone && ui.installBannerDismissed"
          type="button"
          class="install-pill"
          aria-label="Install FuelTrack Garnus"
          @click="promptInstall"
        >
          <Download :size="13" :stroke-width="2.4" />
          <span>Install</span>
        </button>
        <span class="unit-tag tabular">{{ settings.unitBadge }}</span>
        <button
          type="button"
          class="btn-icon header-icon"
          :aria-label="isLightTheme ? 'Switch to dark theme' : 'Switch to light theme'"
          @click="settings.toggleTheme()"
        >
          <Sun v-if="!isLightTheme" :size="16" />
          <Moon v-else :size="16" />
        </button>
      </div>
    </header>

    <!-- Desktop Sticky Sidebar -->
    <aside class="sidebar" aria-label="Main navigation">
      <router-link to="/" class="brand sidebar-brand">
        <span class="brand-mark" aria-hidden="true">
          <Fuel :size="17" :stroke-width="2.3" />
        </span>
        <div class="brand-copy">
          <span class="brand-name">FuelTrack Garnus</span>
          <span class="brand-sub">Expense Journal</span>
        </div>
      </router-link>

      <nav class="sidebar-nav">
        <router-link
          v-for="item in navItems"
          :key="item.name"
          :to="item.to"
          class="sidebar-link"
          :class="{ 'is-active': isActive(item), 'is-primary': item.isPrimary }"
        >
          <component :is="item.icon" :size="18" :stroke-width="item.isPrimary ? 2.5 : 1.9" />
          <span class="link-text">{{ item.fullLabel || item.label }}</span>
          <kbd v-if="!item.isPrimary" class="nav-kbd">{{ item.kbd }}</kbd>
        </router-link>
      </nav>

      <div class="sidebar-footer">
        <button
          v-if="ui.updateAvailable"
          type="button"
          class="sidebar-update-btn"
          @click="applyUpdate"
        >
          <RefreshCw :size="14" />
          <span>Update available</span>
        </button>

        <button
          v-if="!ui.isStandalone"
          type="button"
          class="sidebar-install-btn"
          @click="promptInstall"
        >
          <Download :size="14" />
          <span>Install app</span>
        </button>

        <div class="sidebar-meta-row">
          <span class="unit-tag tabular">{{ settings.unitBadge }}</span>
          <button
            type="button"
            class="btn-icon"
            :aria-label="isLightTheme ? 'Switch to dark theme' : 'Switch to light theme'"
            @click="settings.toggleTheme()"
          >
            <Sun v-if="!isLightTheme" :size="15" />
            <Moon v-else :size="15" />
          </button>
        </div>

        <div class="sidebar-legal-links">
          <router-link to="/privacy">Privacy</router-link>
          <span>·</span>
          <router-link to="/terms">Terms</router-link>
          <span>·</span>
          <router-link to="/about">About</router-link>
        </div>
      </div>
    </aside>

    <!-- Main Content Column -->
    <main class="main-area" id="main-content">
      <!-- PWA Update Banner -->
      <div v-if="ui.updateAvailable" class="notice-banner is-update" role="status">
        <span>A newer version of FuelTrack Garnus is ready.</span>
        <button type="button" class="btn btn-sm btn-primary" @click="applyUpdate">Reload</button>
      </div>

      <!-- Mobile Install Banner -->
      <div
        v-if="!ui.isStandalone && !ui.installBannerDismissed"
        class="notice-banner mobile-only-banner"
        role="region"
        aria-label="Install app"
      >
        <div class="notice-copy">
          <strong>Install FuelTrack Garnus</strong>
          <span>Fast offline access from your home screen.</span>
        </div>
        <div class="notice-actions">
          <button type="button" class="btn btn-sm btn-primary" @click="promptInstall">Install</button>
          <button type="button" class="btn-icon banner-close" aria-label="Dismiss install banner" @click="dismissBanner">
            <X :size="14" />
          </button>
        </div>
      </div>

      <div class="content-container">
        <slot />
      </div>
    </main>

    <!-- Mobile Bottom Navigation (Fitts's Law: raised center thumb action) -->
    <nav class="bottom-nav" aria-label="Mobile navigation">
      <router-link
        v-for="item in navItems"
        :key="item.name"
        :to="item.to"
        class="bottom-link"
        :class="{ 'is-active': isActive(item), 'is-primary': item.isPrimary }"
        :aria-label="item.fullLabel || item.label"
      >
        <span class="bottom-icon">
          <component :is="item.icon" :size="item.isPrimary ? 22 : 19" :stroke-width="item.isPrimary ? 2.5 : 1.9" />
        </span>
        <span class="bottom-label">{{ item.label }}</span>
      </router-link>
    </nav>
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--text);
  min-width: 0;
}

.brand-mark {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-sm);
  background-color: var(--primary);
  color: #052017;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

[data-theme="light"] .brand-mark {
  color: #FFFFFF;
}

.brand-copy {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
  min-width: 0;
}

.brand-name {
  font-size: 0.92rem;
  font-weight: 750;
  letter-spacing: -0.02em;
  white-space: nowrap;
}

.brand-sub {
  font-size: 0.66rem;
  color: var(--text-muted);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  margin-top: 1px;
}

.unit-tag {
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--text-secondary);
  padding: 5px 8px;
  border-radius: var(--radius-xs);
  background-color: var(--surface-elevated);
  border: 1px solid var(--border);
  text-transform: uppercase;
  white-space: nowrap;
}

/* Mobile Header */
.mobile-header {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: calc(var(--header-height) + var(--safe-top));
  padding: var(--safe-top) var(--space-4) 0;
  background-color: var(--surface-glass);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  z-index: 40;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.header-icon {
  width: 34px;
  height: 34px;
}

.install-pill {
  height: 32px;
  padding: 0 11px;
  border-radius: var(--radius-full);
  border: 0;
  background-color: var(--primary);
  color: #052017;
  font-size: 0.74rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
}

[data-theme="light"] .install-pill {
  color: #FFFFFF;
}

.sidebar {
  display: none;
}

/* Main area */
.main-area {
  flex: 1;
  padding: calc(var(--header-height) + var(--safe-top) + var(--space-4))
           var(--space-4)
           calc(var(--bottom-nav-height) + var(--safe-bottom) + var(--space-8));
}

.content-container {
  max-width: var(--content-max);
  margin: 0 auto;
  width: 100%;
}

/* Banners */
.notice-banner {
  max-width: var(--content-max);
  margin: 0 auto var(--space-4);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background-color: var(--surface);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-sm);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  font-size: var(--text-xs);
}

.notice-banner.is-update {
  border-color: var(--border);
  background-color: var(--surface-elevated);
}

.notice-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.notice-copy strong {
  font-size: var(--text-sm);
  color: var(--text);
}

.notice-copy span {
  color: var(--text-secondary);
}

.notice-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.banner-close {
  width: 30px;
  height: 30px;
  background: transparent;
  border-color: transparent;
}

/* Mobile Bottom Nav */
.bottom-nav {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  height: calc(var(--bottom-nav-height) + var(--safe-bottom));
  padding-bottom: var(--safe-bottom);
  background-color: var(--surface-glass);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border-top: 1px solid var(--border);
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  z-index: 40;
}

.bottom-link {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  color: var(--text-muted);
  font-size: 0.68rem;
  font-weight: 600;
  position: relative;
  transition: color var(--dur-fast);
}

.bottom-link.is-active:not(.is-primary) {
  color: var(--primary-bright);
}

.bottom-link.is-active:not(.is-primary)::before {
  content: "";
  position: absolute;
  top: 0;
  width: 28px;
  height: 2px;
  border-radius: 0 0 2px 2px;
  background-color: var(--primary);
}

.bottom-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 26px;
  border-radius: var(--radius-full);
}

.bottom-link.is-primary .bottom-icon {
  background-color: var(--primary);
  color: #052017;
  width: 48px;
  height: 40px;
  border-radius: var(--radius-md);
  margin-top: -14px;
  box-shadow: 0 0 0 4px var(--bg);
}

[data-theme="light"] .bottom-link.is-primary .bottom-icon {
  color: #FFFFFF;
}

.bottom-link.is-primary.is-active {
  color: var(--primary-bright);
}

/* Desktop Layout (>= 840px) */
@media (min-width: 840px) {
  .mobile-header,
  .bottom-nav,
  .mobile-only-banner {
    display: none;
  }

  .app-shell {
    flex-direction: row;
  }

  .sidebar {
    display: flex;
    flex-direction: column;
    position: sticky;
    top: 0;
    height: 100vh;
    width: var(--sidebar-width);
    flex-shrink: 0;
    background-color: var(--surface);
    border-right: 1px solid var(--border);
    padding: var(--space-5) var(--space-3);
    gap: var(--space-6);
  }

  .sidebar-brand {
    padding: 0 var(--space-2);
  }

  .sidebar-nav {
    display: flex;
    flex-direction: column;
    gap: 5px;
    flex: 1;
  }

  .sidebar-link {
    display: flex;
    align-items: center;
    gap: 11px;
    height: 42px;
    padding: 0 var(--space-3);
    border-radius: var(--radius-sm);
    font-size: var(--text-sm);
    font-weight: 500;
    color: var(--text-secondary);
    position: relative;
    transition: background-color var(--dur-fast), color var(--dur-fast), box-shadow var(--dur-fast);
  }

  .link-text {
    flex: 1;
  }

  .nav-kbd {
    font-size: 0.65rem;
    font-family: inherit;
    font-weight: 600;
    color: var(--text-muted);
    background-color: var(--bg);
    border: 1px solid var(--border-subtle);
    border-radius: 4px;
    padding: 1px 5px;
    opacity: 0;
    transition: opacity var(--dur-fast);
  }

  .sidebar-link:hover .nav-kbd,
  .sidebar-link.is-active .nav-kbd {
    opacity: 0.85;
  }

  .sidebar-link:hover {
    background-color: var(--surface-elevated);
    color: var(--text);
  }

  .sidebar-link.is-active:not(.is-primary) {
    background-color: var(--surface-elevated);
    color: var(--text);
    font-weight: 650;
    box-shadow: var(--inner-highlight);
  }

  .sidebar-link.is-active:not(.is-primary)::before {
    content: "";
    position: absolute;
    left: 0;
    top: 9px;
    bottom: 9px;
    width: 3px;
    border-radius: 0 3px 3px 0;
    background-color: var(--primary);
  }

  .sidebar-link.is-active:not(.is-primary) svg {
    color: var(--primary-bright);
  }

  .sidebar-link.is-primary {
    margin: var(--space-2) 0;
    background-color: var(--primary);
    color: #052017;
    font-weight: 700;
  }

  [data-theme="light"] .sidebar-link.is-primary {
    color: #FFFFFF;
  }

  .sidebar-link.is-primary:hover {
    background-color: var(--primary-hover);
  }

  .sidebar-footer {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding-top: var(--space-4);
    border-top: 1px solid var(--border-subtle);
  }

  .sidebar-install-btn,
  .sidebar-update-btn {
    height: 36px;
    padding: 0 var(--space-3);
    border-radius: var(--radius-sm);
    border: 1px solid var(--border);
    background: var(--surface-elevated);
    color: var(--text-secondary);
    font-size: var(--text-xs);
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    transition: background-color var(--dur-fast), color var(--dur-fast);
  }

  .sidebar-install-btn:hover {
    background-color: var(--surface-hover);
    color: var(--text);
  }

  .sidebar-update-btn {
    border-color: var(--border);
    background-color: var(--primary-soft);
    color: var(--primary-bright);
  }

  .sidebar-meta-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--space-1) var(--space-1) 0;
  }

  .sidebar-legal-links {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    font-size: 0.7rem;
    color: var(--text-muted);
    padding-top: var(--space-1);
  }

  .sidebar-legal-links a:hover {
    color: var(--text);
  }

  .main-area {
    padding: var(--space-8) var(--space-8) var(--space-12);
    min-width: 0;
  }
}
</style>
