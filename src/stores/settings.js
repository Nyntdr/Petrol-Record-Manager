import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { getMeta, setMeta } from '../services/db.js'
import { ONBOARDING_VERSION } from '../config/appInfo.js'
import {
  DEFAULT_PREFS,
  META_KEY_LAST_BACKUP,
  META_KEY_ONBOARDING,
  META_KEY_PREFS,
  META_KEY_VEHICLE,
  META_KEY_VIEW_MODE,
  normalizePrefs
} from '../services/migration.js'
import {
  costPerDistanceToDisplay,
  distanceToDisplay,
  formatCurrency,
  formatNumber,
  pricePerVolumeToDisplay,
  volumeToDisplay
} from '../services/units.js'

const EMPTY_VEHICLE = {
  nickname: '',
  makeModel: '',
  type: ''
}

export const useSettingsStore = defineStore('settings', () => {
  const prefs = ref({ ...DEFAULT_PREFS })
  const recordsViewMode = ref('cards')
  const vehicle = ref({ ...EMPTY_VEHICLE })
  const onboarding = ref(null)
  const onboardingManuallyOpen = ref(false)
  const lastBackupAt = ref(null)

  const isMetric = computed(() => prefs.value.distanceUnit === 'km' && prefs.value.volumeUnit === 'L')
  const unitBadge = computed(() => `${prefs.value.distanceUnit} · ${prefs.value.volumeUnit}`)
  const hasVehicleDetails = computed(() =>
    Boolean(vehicle.value.nickname.trim() || vehicle.value.makeModel.trim() || vehicle.value.type.trim())
  )
  const shouldShowOnboarding = computed(() => {
    if (onboardingManuallyOpen.value) return true
    if (!onboarding.value) return false
    return !onboarding.value.completed || (Number(onboarding.value.version) || 0) < ONBOARDING_VERSION
  })

  function applyTheme(themeChoice = prefs.value.theme) {
    if (typeof document === 'undefined') return
    let resolved = themeChoice
    if (themeChoice === 'system') {
      resolved = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches
        ? 'light'
        : 'dark'
    }
    const isLight = resolved === 'light'
    if (isLight) {
      document.documentElement.setAttribute('data-theme', 'light')
    } else {
      document.documentElement.removeAttribute('data-theme')
    }
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', isLight ? '#F8FAFC' : '#0B1120')
    }
  }

  async function hydrate({ hasExistingRecords = false, migratedFromLegacy = false } = {}) {
    const savedPrefs = await getMeta(META_KEY_PREFS)
    if (savedPrefs) {
      prefs.value = normalizePrefs(savedPrefs)
    }
    const savedViewMode = await getMeta(META_KEY_VIEW_MODE)
    if (savedViewMode === 'cards' || savedViewMode === 'table') {
      recordsViewMode.value = savedViewMode
    }
    const savedVehicle = await getMeta(META_KEY_VEHICLE)
    if (savedVehicle && typeof savedVehicle === 'object') {
      vehicle.value = {
        nickname: String(savedVehicle.nickname || ''),
        makeModel: String(savedVehicle.makeModel || ''),
        type: String(savedVehicle.type || '')
      }
    } else {
      vehicle.value = { ...EMPTY_VEHICLE }
    }
    const savedLastBackup = await getMeta(META_KEY_LAST_BACKUP)
    lastBackupAt.value = typeof savedLastBackup === 'string' ? savedLastBackup : null

    const savedOnboarding = await getMeta(META_KEY_ONBOARDING)
    if (savedOnboarding && typeof savedOnboarding === 'object') {
      onboarding.value = savedOnboarding
    } else if (hasExistingRecords || migratedFromLegacy) {
      // Do not force existing or migrated users through first-launch onboarding.
      const state = {
        version: ONBOARDING_VERSION,
        completed: true,
        skipped: false,
        completedAt: new Date().toISOString(),
        reason: 'existing-user'
      }
      onboarding.value = state
      await setMeta(META_KEY_ONBOARDING, state)
    } else {
      onboarding.value = {
        version: ONBOARDING_VERSION,
        completed: false,
        skipped: false,
        completedAt: null
      }
    }

    applyTheme(prefs.value.theme)
  }

  async function completeOnboarding(skipped = false) {
    const state = {
      version: ONBOARDING_VERSION,
      completed: true,
      skipped: Boolean(skipped),
      completedAt: new Date().toISOString()
    }
    onboarding.value = state
    onboardingManuallyOpen.value = false
    await setMeta(META_KEY_ONBOARDING, state)
  }

  function reopenOnboarding() {
    onboardingManuallyOpen.value = true
  }

  function closeOnboardingTemporarily() {
    onboardingManuallyOpen.value = false
  }

  async function saveVehicle(details) {
    const clean = {
      nickname: String(details?.nickname || '').trim(),
      makeModel: String(details?.makeModel || '').trim(),
      type: String(details?.type || '').trim()
    }
    vehicle.value = clean
    await setMeta(META_KEY_VEHICLE, clean)
  }

  async function clearVehicle() {
    vehicle.value = { ...EMPTY_VEHICLE }
    await setMeta(META_KEY_VEHICLE, vehicle.value)
  }

  async function recordBackupExported(isoTimestamp = new Date().toISOString()) {
    lastBackupAt.value = isoTimestamp
    await setMeta(META_KEY_LAST_BACKUP, isoTimestamp)
  }

  async function updatePrefs(patch) {
    prefs.value = normalizePrefs({ ...prefs.value, ...patch })
    applyTheme(prefs.value.theme)
    await setMeta(META_KEY_PREFS, prefs.value)
  }

  async function setUnitSystem(system) {
    if (system === 'imperial') {
      await updatePrefs({ distanceUnit: 'miles', volumeUnit: 'gal', efficiencyFormat: 'MPG' })
    } else {
      await updatePrefs({ distanceUnit: 'km', volumeUnit: 'L', efficiencyFormat: 'km/L' })
    }
  }

  async function toggleTheme() {
    const isCurrentlyLight = typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light'
    await updatePrefs({ theme: isCurrentlyLight ? 'dark' : 'light' })
  }

  async function setRecordsViewMode(mode) {
    recordsViewMode.value = mode === 'table' ? 'table' : 'cards'
    await setMeta(META_KEY_VIEW_MODE, recordsViewMode.value)
  }

  async function resetPrefsOnly() {
    prefs.value = { ...DEFAULT_PREFS }
    recordsViewMode.value = 'cards'
    applyTheme(prefs.value.theme)
    await setMeta(META_KEY_PREFS, prefs.value)
    await setMeta(META_KEY_VIEW_MODE, recordsViewMode.value)
  }

  async function resetToDefaults() {
    await resetPrefsOnly()
    vehicle.value = { ...EMPTY_VEHICLE }
    lastBackupAt.value = null
    onboarding.value = {
      version: ONBOARDING_VERSION,
      completed: false,
      skipped: false,
      completedAt: null
    }
    onboardingManuallyOpen.value = false
  }

  // Convenience formatting helpers bound to active display preferences
  function fmtMoney(amount) {
    return formatCurrency(amount, prefs.value.currencySymbol)
  }

  function fmtDist(km, decimals = 0) {
    return formatNumber(distanceToDisplay(km, prefs.value.distanceUnit), decimals)
  }

  function fmtVol(liters, decimals = 2) {
    return formatNumber(volumeToDisplay(liters, prefs.value.volumeUnit), decimals)
  }

  function fmtPrice(pricePerLiter) {
    return formatCurrency(pricePerVolumeToDisplay(pricePerLiter, prefs.value.volumeUnit), prefs.value.currencySymbol)
  }

  function fmtCostPerDist(costPerKm) {
    if (costPerKm === null || costPerKm === undefined || !Number.isFinite(costPerKm)) return '—'
    return formatCurrency(costPerDistanceToDisplay(costPerKm, prefs.value.distanceUnit), prefs.value.currencySymbol)
  }

  return {
    prefs,
    recordsViewMode,
    vehicle,
    hasVehicleDetails,
    onboarding,
    onboardingManuallyOpen,
    shouldShowOnboarding,
    lastBackupAt,
    isMetric,
    unitBadge,
    applyTheme,
    hydrate,
    completeOnboarding,
    reopenOnboarding,
    closeOnboardingTemporarily,
    saveVehicle,
    clearVehicle,
    recordBackupExported,
    updatePrefs,
    setUnitSystem,
    toggleTheme,
    setRecordsViewMode,
    resetPrefsOnly,
    resetToDefaults,
    fmtMoney,
    fmtDist,
    fmtVol,
    fmtPrice,
    fmtCostPerDist
  }
})
