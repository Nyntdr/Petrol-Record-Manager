<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  ChevronRight,
  Download,
  FileSpreadsheet,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload
} from 'lucide-vue-next'
import { useFuelStore } from '../stores/fuel.js'
import { useSettingsStore } from '../stores/settings.js'
import { useUiStore } from '../stores/ui.js'
import { usePwa } from '../composables/usePwa.js'
import { exportCsvBackup, exportJsonBackup, parseImportJson } from '../services/backup.js'
import { formatDateDisplay } from '../services/units.js'
import { validateCurrencySymbol, validateVehicleInput } from '../services/validation.js'

const router = useRouter()
const fuel = useFuelStore()
const settings = useSettingsStore()
const ui = useUiStore()
const { promptInstall, applyUpdate } = usePwa()

const currencyPresets = ['$', '€', '₹', 'Rs', '£']
const customCurrency = ref(currencyPresets.includes(settings.prefs.currencySymbol) ? '' : settings.prefs.currencySymbol)
const currencyError = ref('')
const fileInputRef = ref(null)

// Optional single-vehicle profile draft
const vNickname = ref(settings.vehicle.nickname || '')
const vMakeModel = ref(settings.vehicle.makeModel || '')
const vType = ref(settings.vehicle.type || '')
const vehicleErrors = ref({})

watch(
  () => settings.vehicle,
  (val) => {
    vNickname.value = val.nickname || ''
    vMakeModel.value = val.makeModel || ''
    vType.value = val.type || ''
  },
  { deep: true }
)

// Real browser storage stats (never fabricated)
const storageUsageText = ref('Checking…')
const storagePersistText = ref('Checking…')

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return 'Unavailable'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

async function refreshStorageInfo() {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    storageUsageText.value = 'Unavailable in this browser'
    storagePersistText.value = 'Unavailable in this browser'
    return
  }

  if (typeof navigator.storage.estimate === 'function') {
    try {
      const est = await navigator.storage.estimate()
      storageUsageText.value = typeof est.usage === 'number' ? formatBytes(est.usage) : 'Unavailable'
    } catch {
      storageUsageText.value = 'Unavailable'
    }
  } else {
    storageUsageText.value = 'Unavailable in this browser'
  }

  if (typeof navigator.storage.persisted === 'function') {
    try {
      const persisted = await navigator.storage.persisted()
      storagePersistText.value = persisted ? 'Persistent (granted)' : 'Standard (browser-managed)'
    } catch {
      storagePersistText.value = 'Unavailable'
    }
  } else {
    storagePersistText.value = 'Unavailable in this browser'
  }
}

onMounted(refreshStorageInfo)

const lastBackupLabel = computed(() =>
  settings.lastBackupAt ? formatDateDisplay(settings.lastBackupAt) : 'Not exported yet'
)

const migrationSummary = computed(() => {
  const info = fuel.migrationInfo
  if (!info) return 'IndexedDB v1'
  if (info.source === 'localStorage') {
    const suffix = info.convertedFromImperial ? ' (converted from imperial)' : ''
    return `Migrated ${info.migratedCount} from localStorage${suffix}`
  }
  return 'IndexedDB v1 · local-only'
})

async function selectCurrency(symbol) {
  customCurrency.value = ''
  await settings.updatePrefs({ currencySymbol: symbol })
  ui.showToast(`Currency set to ${symbol}.`, 'success')
}

async function applyCustomCurrency() {
  const err = validateCurrencySymbol(customCurrency.value)
  if (err) {
    currencyError.value = err
    return
  }
  currencyError.value = ''
  const val = customCurrency.value.trim()
  await settings.updatePrefs({ currencySymbol: val })
  ui.showToast(`Currency set to ${val}.`, 'success')
}

async function setUnitSystem(system) {
  await settings.setUnitSystem(system)
  ui.showToast(`Display units set to ${system === 'imperial' ? 'imperial (mi · gal)' : 'metric (km · L)'}.`, 'success')
}

async function setEfficiency(format) {
  await settings.updatePrefs({ efficiencyFormat: format })
  ui.showToast(`Efficiency format: ${format}.`, 'success')
}

async function setTheme(theme) {
  await settings.updatePrefs({ theme })
  ui.showToast(`Theme set to ${theme}.`, 'success')
}

async function onSaveVehicle() {
  const res = validateVehicleInput({
    nickname: vNickname.value,
    makeModel: vMakeModel.value,
    type: vType.value
  })
  vehicleErrors.value = res.errors
  if (!res.valid) return
  await settings.saveVehicle({
    nickname: vNickname.value,
    makeModel: vMakeModel.value,
    type: vType.value
  })
  ui.showToast('Vehicle details saved locally.', 'success')
}

async function onClearVehicle() {
  vehicleErrors.value = {}
  await settings.clearVehicle()
  ui.showToast('Vehicle details cleared.', 'info')
}

async function onExportJson() {
  if (fuel.records.length === 0) {
    ui.showToast('No records to export.', 'error')
    return
  }
  const { exportedAt } = exportJsonBackup({
    records: fuel.records,
    prefs: settings.prefs,
    recordsViewMode: settings.recordsViewMode,
    vehicle: settings.vehicle
  })
  await settings.recordBackupExported(exportedAt)
  ui.showToast('JSON backup downloaded (v2 format).', 'success')
}

function onExportCsv() {
  if (fuel.records.length === 0) {
    ui.showToast('No records to export.', 'error')
    return
  }
  exportCsvBackup({ records: fuel.records, prefs: settings.prefs })
  ui.showToast('CSV spreadsheet downloaded.', 'success')
}

function triggerImport() {
  fileInputRef.value?.click()
}

function onFileChange(event) {
  const file = event.target.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const parsed = parseImportJson(String(reader.result || ''), fuel.records)
      ui.openImportPreview(parsed)
    } catch (err) {
      ui.showToast(err?.message || 'Failed to read backup file.', 'error')
    } finally {
      event.target.value = ''
    }
  }
  reader.readAsText(file)
}

function onLoadDemo() {
  if (fuel.records.length > 0) {
    ui.openConfirm({
      title: 'Replace current records with demo data?',
      message: `This will replace your ${fuel.records.length} existing records with 4 sample fill-ups. Export a JSON backup first if you want to keep them.`,
      confirmLabel: 'Load sample data',
      tone: 'primary',
      onConfirm: async () => {
        await fuel.loadDemoData()
        await refreshStorageInfo()
        ui.showToast('Loaded 4 sample fill-ups.', 'success')
        router.push('/')
      }
    })
  } else {
    fuel.loadDemoData().then(async () => {
      await refreshStorageInfo()
      ui.showToast('Loaded 4 sample fill-ups.', 'success')
      router.push('/')
    })
  }
}

function onDeleteAllRecords() {
  if (fuel.records.length === 0) {
    ui.showToast('No records to delete.', 'info')
    return
  }
  ui.openConfirm({
    title: 'Delete all fill-up records?',
    message: `This removes all ${fuel.records.length} fill-up records from IndexedDB while keeping your preferences and vehicle details intact.`,
    confirmLabel: 'Delete all records',
    tone: 'danger',
    onConfirm: async () => {
      await fuel.deleteAllRecordsOnly()
      await refreshStorageInfo()
      ui.showToast('All fuel records deleted.', 'info')
    }
  })
}

function onResetPrefs() {
  ui.openConfirm({
    title: 'Reset preferences?',
    message: 'Restore default currency ($), metric units (km · L), efficiency format (km/L), dark theme, and card layout. Your fill-up records will not be touched.',
    confirmLabel: 'Reset preferences',
    tone: 'primary',
    onConfirm: async () => {
      await settings.resetPrefsOnly()
      customCurrency.value = ''
      ui.showToast('Preferences reset to defaults.', 'info')
    }
  })
}

function onFactoryReset() {
  ui.openConfirm({
    title: 'Complete application reset?',
    message: `This permanently removes all ${fuel.records.length} fill-up records, preferences, optional vehicle details, last backup timestamp, and onboarding state from IndexedDB. The first-launch introduction will appear again afterward.`,
    confirmLabel: 'Reset everything',
    tone: 'danger',
    requireText: 'DELETE',
    onConfirm: async () => {
      await fuel.factoryReset()
      await refreshStorageInfo()
      ui.showToast('All local data cleared.', 'info')
      router.push('/')
    }
  })
}
</script>

<template>
  <section class="settings-view">
    <header class="page-header">
      <div>
        <div class="page-eyebrow">Configuration & data</div>
        <h1 class="page-title">Settings</h1>
      </div>
    </header>

    <!-- Subtle Local-First Trust Indicator -->
    <div class="local-trust-row">
      <ShieldCheck :size="16" class="trust-icon" />
      <div class="trust-copy">
        <strong>Local-first storage</strong>
        <span>Your fuel records are stored on this device. No account or cloud database is required.</span>
      </div>
      <router-link to="/privacy" class="btn-link">Privacy Notice</router-link>
    </div>

    <div class="settings-grid">
      <!-- Left Column: Preferences & Optional Vehicle -->
      <div class="settings-col">
        <div class="panel settings-card">
          <h2 class="card-heading">Preferences</h2>

          <div class="field">
            <span class="field-label">Currency symbol</span>
            <div class="chip-group">
              <button
                v-for="sym in currencyPresets"
                :key="sym"
                type="button"
                class="chip"
                :class="{ 'is-active': settings.prefs.currencySymbol === sym }"
                @click="selectCurrency(sym)"
              >
                {{ sym }}
              </button>
            </div>
            <div class="custom-currency-row">
              <input
                v-model="customCurrency"
                type="text"
                class="input"
                :class="{ 'is-error': currencyError }"
                maxlength="10"
                placeholder="Custom symbol (e.g. A$, CHF, NPR)"
                @input="currencyError = ''"
                @keydown.enter.prevent="applyCustomCurrency"
              />
              <button type="button" class="btn btn-secondary" @click="applyCustomCurrency">Set</button>
            </div>
            <p v-if="currencyError" class="field-error">{{ currencyError }}</p>
          </div>

          <div class="field">
            <span class="field-label">Display units</span>
            <div class="segmented segmented-full" role="group" aria-label="Measurement system">
              <button
                type="button"
                class="segmented-btn"
                :class="{ 'is-active': settings.isMetric }"
                @click="setUnitSystem('metric')"
              >
                Metric (km · L)
              </button>
              <button
                type="button"
                class="segmented-btn"
                :class="{ 'is-active': !settings.isMetric }"
                @click="setUnitSystem('imperial')"
              >
                Imperial (mi · gal)
              </button>
            </div>
            <p class="field-hint">
              Records are stored canonically in km and L. Switching units converts display values accurately without altering stored history.
            </p>
          </div>

          <div class="field">
            <span class="field-label">Efficiency format</span>
            <div class="segmented segmented-full" role="group" aria-label="Efficiency format">
              <button
                v-for="fmt in ['km/L', 'L/100km', 'MPG']"
                :key="fmt"
                type="button"
                class="segmented-btn"
                :class="{ 'is-active': settings.prefs.efficiencyFormat === fmt }"
                @click="setEfficiency(fmt)"
              >
                {{ fmt }}
              </button>
            </div>
          </div>

          <div class="field">
            <span class="field-label">Appearance</span>
            <div class="segmented segmented-full" role="group" aria-label="Theme mode">
              <button
                v-for="th in [{ k: 'dark', l: 'Dark' }, { k: 'light', l: 'Light' }, { k: 'system', l: 'System' }]"
                :key="th.k"
                type="button"
                class="segmented-btn"
                :class="{ 'is-active': settings.prefs.theme === th.k }"
                @click="setTheme(th.k)"
              >
                {{ th.l }}
              </button>
            </div>
          </div>
        </div>

        <!-- Optional Single Vehicle Profile -->
        <form class="panel settings-card" novalidate @submit.prevent="onSaveVehicle">
          <div class="heading-row">
            <h2 class="card-heading">Vehicle details (optional)</h2>
            <span class="section-meta">Single vehicle</span>
          </div>

          <div class="field">
            <label class="field-label" for="veh-nickname">Vehicle nickname</label>
            <input
              id="veh-nickname"
              v-model="vNickname"
              type="text"
              class="input"
              :class="{ 'is-error': vehicleErrors.nickname }"
              placeholder="e.g. Daily Commuter"
              @input="delete vehicleErrors.nickname"
            />
            <p v-if="vehicleErrors.nickname" class="field-error">{{ vehicleErrors.nickname }}</p>
          </div>

          <div class="field-pair">
            <div class="field">
              <label class="field-label" for="veh-make">Make / model</label>
              <input
                id="veh-make"
                v-model="vMakeModel"
                type="text"
                class="input"
                :class="{ 'is-error': vehicleErrors.makeModel }"
                placeholder="e.g. Toyota Corolla"
                @input="delete vehicleErrors.makeModel"
              />
              <p v-if="vehicleErrors.makeModel" class="field-error">{{ vehicleErrors.makeModel }}</p>
            </div>
            <div class="field">
              <label class="field-label" for="veh-type">Vehicle type</label>
              <input
                id="veh-type"
                v-model="vType"
                type="text"
                class="input"
                :class="{ 'is-error': vehicleErrors.type }"
                placeholder="e.g. Sedan, Bike, SUV"
                @input="delete vehicleErrors.type"
              />
              <p v-if="vehicleErrors.type" class="field-error">{{ vehicleErrors.type }}</p>
            </div>
          </div>

          <div class="action-row">
            <button type="submit" class="btn btn-secondary">Save details</button>
            <button v-if="settings.hasVehicleDetails" type="button" class="btn btn-ghost" @click="onClearVehicle">
              Clear
            </button>
          </div>
        </form>
      </div>

      <!-- Right Column: Data Management, Legal & App -->
      <div class="settings-col">
        <!-- Data Management -->
        <div class="panel settings-card">
          <h2 class="card-heading">Data management</h2>

          <dl class="storage-grid">
            <div>
              <dt>Records</dt>
              <dd class="tabular">{{ fuel.records.length }}</dd>
            </div>
            <div>
              <dt>Storage used</dt>
              <dd class="tabular">{{ storageUsageText }}</dd>
            </div>
            <div>
              <dt>Persistence</dt>
              <dd>{{ storagePersistText }}</dd>
            </div>
            <div>
              <dt>Last JSON backup</dt>
              <dd class="tabular">{{ lastBackupLabel }}</dd>
            </div>
          </dl>
          <p class="storage-meta-note">{{ migrationSummary }}</p>

          <div class="button-stack">
            <button type="button" class="btn btn-secondary btn-left" @click="onExportJson">
              <Download :size="15" />
              <span>Export JSON backup</span>
            </button>
            <button type="button" class="btn btn-secondary btn-left" @click="onExportCsv">
              <FileSpreadsheet :size="15" />
              <span>Export CSV spreadsheet</span>
            </button>
            <input
              ref="fileInputRef"
              type="file"
              accept=".json,application/json"
              class="sr-only"
              @change="onFileChange"
            />
            <button type="button" class="btn btn-secondary btn-left" @click="triggerImport">
              <Upload :size="15" />
              <span>Import JSON backup</span>
            </button>
            <button type="button" class="btn btn-ghost btn-left" @click="onLoadDemo">
              <Sparkles :size="15" />
              <span>Load sample demo data (4 fill-ups)</span>
            </button>
          </div>
        </div>

        <!-- App & Installation -->
        <div class="panel settings-card">
          <div class="heading-row">
            <h2 class="card-heading">App installation</h2>
            <span class="badge" :class="ui.isStandalone ? 'badge-emerald' : 'badge-muted'">
              {{ ui.isStandalone ? 'Installed' : 'Browser' }}
            </span>
          </div>
          <div class="action-row">
            <button type="button" class="btn btn-primary" :disabled="ui.isStandalone" @click="promptInstall">
              <Download :size="15" />
              <span>{{ ui.isStandalone ? 'Already installed' : 'Install FuelTrack Garnus' }}</span>
            </button>
            <button v-if="ui.updateAvailable" type="button" class="btn btn-secondary" @click="applyUpdate">
              <RefreshCw :size="15" />
              <span>Update now</span>
            </button>
          </div>
        </div>

        <!-- Legal & Information -->
        <div class="panel settings-card">
          <h2 class="card-heading">Legal & information</h2>
          <nav class="info-link-list" aria-label="Legal and information">
            <router-link to="/privacy" class="info-link-row">
              <span>Privacy Notice</span>
              <ChevronRight :size="15" />
            </router-link>
            <router-link to="/data-storage" class="info-link-row">
              <span>Data &amp; Storage</span>
              <ChevronRight :size="15" />
            </router-link>
            <router-link to="/terms" class="info-link-row">
              <span>Terms of Use</span>
              <ChevronRight :size="15" />
            </router-link>
            <router-link to="/about" class="info-link-row">
              <span>About FuelTrack Garnus</span>
              <ChevronRight :size="15" />
            </router-link>
            <button type="button" class="info-link-row" @click="settings.reopenOnboarding()">
              <span>Revisit introduction</span>
              <ChevronRight :size="15" />
            </button>
          </nav>
        </div>

        <!-- Delete & Reset -->
        <div class="panel settings-card is-danger">
          <h2 class="card-heading is-danger-text">Delete &amp; reset data</h2>
          <p class="card-desc">
            Destructive actions always ask for confirmation. Export a JSON backup first if you want a copy.
          </p>
          <div class="button-stack">
            <button type="button" class="btn btn-secondary btn-left" @click="onDeleteAllRecords">
              Delete all records only
            </button>
            <button type="button" class="btn btn-secondary btn-left" @click="onResetPrefs">
              Reset preferences only
            </button>
            <button type="button" class="btn btn-outline-danger btn-left" @click="onFactoryReset">
              Complete application reset
            </button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.settings-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.settings-view .page-header {
  margin-bottom: 0;
}

.local-trust-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-4);
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
  flex-wrap: wrap;
}

.trust-icon {
  color: var(--primary);
  flex-shrink: 0;
}

.trust-copy {
  flex: 1;
  min-width: 200px;
  display: flex;
  flex-direction: column;
  font-size: var(--text-xs);
  color: var(--text-secondary);
}

.trust-copy strong {
  color: var(--text);
  font-size: var(--text-sm);
}

.settings-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-5);
}

@media (min-width: 900px) {
  .settings-grid {
    grid-template-columns: 1.05fr 0.95fr;
    align-items: start;
  }
}

.settings-col {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.settings-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.settings-card.is-danger {
  border-color: var(--border);
}

.heading-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.card-heading {
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: var(--text-secondary);
}

.is-danger-text {
  color: var(--danger);
}

.card-desc {
  font-size: var(--text-xs);
  color: var(--text-secondary);
  line-height: 1.5;
}

.custom-currency-row {
  display: flex;
  gap: var(--space-2);
}

.custom-currency-row .input,
.settings-card .input {
  height: 38px;
  font-size: var(--text-sm);
}

.field-pair {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
}

@media (min-width: 480px) {
  .field-pair {
    grid-template-columns: 1fr 1fr;
  }
}

.storage-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3) var(--space-4);
  padding: var(--space-3) 0;
  border-top: 1px solid var(--border-subtle);
  border-bottom: 1px solid var(--border-subtle);
}

.storage-grid dt {
  font-size: 0.7rem;
  color: var(--text-muted);
  margin-bottom: 2px;
}

.storage-grid dd {
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--text);
}

.storage-meta-note {
  font-size: 0.72rem;
  color: var(--text-muted);
  margin-top: calc(var(--space-2) * -1);
}

.button-stack {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.btn-left {
  justify-content: flex-start;
}

.action-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.info-link-list {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--border-subtle);
}

.info-link-row {
  width: 100%;
  background: none;
  border: 0;
  border-bottom: 1px solid var(--border-subtle);
  padding: var(--space-3) 2px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--text-sm);
  font-weight: 500;
  color: var(--text);
  cursor: pointer;
  transition: color var(--dur-fast);
}

.info-link-row:last-child {
  border-bottom: 0;
}

.info-link-row:hover {
  color: var(--primary);
}

.info-link-row svg {
  color: var(--text-muted);
}
</style>
