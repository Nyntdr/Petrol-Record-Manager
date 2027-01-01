/**
 * Safe, idempotent migration from legacy localStorage keys into IndexedDB.
 *
 * Legacy keys:
 *   - petrol_tracker_data
 *   - petrol_tracker_prefs
 *   - fueltrack_records_view_mode
 *
 * Guarantees:
 *   1. Detects legacy measurement units (miles/gal vs km/L) BEFORE converting records.
 *   2. Preserves all valid records, IDs, preferences, and view mode.
 *   3. Verifies IndexedDB write succeeded before marking migration complete.
 *   4. Leaves original localStorage data intact as a safety fallback.
 *   5. Safe to retry if interrupted or partially completed.
 */

import {
  getAllRecords,
  getMeta,
  getRecordCount,
  replaceAllRecords,
  setMeta
} from './db.js'
import { distanceToCanonical, generateId, volumeToCanonical } from './units.js'

export const LEGACY_KEY_DATA = 'petrol_tracker_data'
export const LEGACY_KEY_PREFS = 'petrol_tracker_prefs'
export const LEGACY_KEY_VIEW_MODE = 'fueltrack_records_view_mode'
export const META_KEY_PREFS = 'prefs'
export const META_KEY_VIEW_MODE = 'records_view_mode'
export const META_KEY_MIGRATION = 'migration_v1'
export const META_KEY_ONBOARDING = 'onboarding'
export const META_KEY_VEHICLE = 'vehicle_profile'
export const META_KEY_LAST_BACKUP = 'last_backup_at'

export const DEFAULT_PREFS = {
  currencySymbol: '$',
  distanceUnit: 'km',
  volumeUnit: 'L',
  efficiencyFormat: 'km/L',
  theme: 'dark'
}

export function normalizePrefs(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS }
  const distanceUnit = raw.distanceUnit === 'miles' ? 'miles' : 'km'
  const volumeUnit = raw.volumeUnit === 'gal' ? 'gal' : 'L'
  const efficiencyFormat = ['km/L', 'L/100km', 'MPG'].includes(raw.efficiencyFormat)
    ? raw.efficiencyFormat
    : 'km/L'
  const theme = ['dark', 'light', 'system'].includes(raw.theme) ? raw.theme : 'dark'
  const currencySymbol = typeof raw.currencySymbol === 'string' && raw.currencySymbol.trim()
    ? raw.currencySymbol.trim().slice(0, 8)
    : '$'

  return {
    currencySymbol,
    distanceUnit,
    volumeUnit,
    efficiencyFormat,
    theme
  }
}

/**
 * Pure helper to validate and convert legacy records into canonical metric format.
 */
export function prepareLegacyRecords(rawArray, legacyPrefs) {
  if (!Array.isArray(rawArray)) return { valid: [], skipped: 0 }

  const distanceUnit = legacyPrefs?.distanceUnit === 'miles' ? 'miles' : 'km'
  const volumeUnit = legacyPrefs?.volumeUnit === 'gal' ? 'gal' : 'L'

  const valid = []
  let skipped = 0
  const seenIds = new Set()

  for (const item of rawArray) {
    if (!item || typeof item !== 'object') {
      skipped += 1
      continue
    }

    const odo = Number(item.odometer)
    const vol = Number(item.volume)
    const cost = Number(item.totalCost)
    const date = typeof item.date === 'string' ? item.date.trim() : ''

    if (!date || !Number.isFinite(odo) || odo < 0 || !Number.isFinite(vol) || vol <= 0 || !Number.isFinite(cost) || cost <= 0) {
      skipped += 1
      continue
    }

    let id = item.id ? String(item.id) : generateId()
    if (seenIds.has(id)) {
      id = generateId()
    }
    seenIds.add(id)

    valid.push({
      id,
      date,
      odometer: distanceToCanonical(odo, distanceUnit),
      volume: volumeToCanonical(vol, volumeUnit),
      totalCost: cost,
      isFullTank: Boolean(item.isFullTank),
      station: String(item.station || '').trim(),
      notes: String(item.notes || '').trim(),
      fuelType: String(item.fuelType || '').trim()
    })
  }

  return {
    valid,
    skipped,
    convertedFromImperial: distanceUnit === 'miles' || volumeUnit === 'gal'
  }
}

function safeReadLocalStorage(key) {
  try {
    if (typeof localStorage === 'undefined') return null
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/**
 * Execute migration once on startup if legacy localStorage data exists
 * and migration has not yet completed cleanly.
 */
export async function runLegacyMigrationIfNeeded() {
  const existingStatus = await getMeta(META_KEY_MIGRATION)
  if (existingStatus && existingStatus.completed) {
    return { status: 'already-migrated', info: existingStatus }
  }

  const rawDataStr = safeReadLocalStorage(LEGACY_KEY_DATA)
  const rawPrefsStr = safeReadLocalStorage(LEGACY_KEY_PREFS)
  const rawViewMode = safeReadLocalStorage(LEGACY_KEY_VIEW_MODE)

  // Nothing in legacy storage at all
  if (!rawDataStr && !rawPrefsStr && !rawViewMode) {
    const info = {
      completed: true,
      at: new Date().toISOString(),
      source: 'none',
      migratedCount: 0,
      skippedCount: 0,
      convertedFromImperial: false
    }
    await setMeta(META_KEY_MIGRATION, info)
    return { status: 'fresh', info }
  }

  // Parse preferences FIRST so we know which units legacy records were stored in
  let legacyPrefsRaw = null
  let prefsWarning = null
  if (rawPrefsStr) {
    try {
      legacyPrefsRaw = JSON.parse(rawPrefsStr)
    } catch {
      prefsWarning = 'Legacy preferences could not be parsed; defaults applied.'
    }
  }
  const prefs = normalizePrefs(legacyPrefsRaw)

  // Parse legacy records
  let legacyArray = []
  let dataWarning = null
  if (rawDataStr) {
    try {
      const parsed = JSON.parse(rawDataStr)
      if (Array.isArray(parsed)) {
        legacyArray = parsed
      } else {
        dataWarning = 'Legacy records structure was invalid.'
      }
    } catch {
      dataWarning = 'Legacy records JSON was corrupted.'
    }
  }

  const { valid, skipped, convertedFromImperial } = prepareLegacyRecords(legacyArray, prefs)
  const existingCount = await getRecordCount()

  // Only populate IndexedDB records if store is currently empty (prevents overwriting newer IDB data)
  let migratedCount = 0
  if (existingCount === 0 && valid.length > 0) {
    await replaceAllRecords(valid)
    const verifiedRecords = await getAllRecords()
    if (verifiedRecords.length !== valid.length) {
      throw new Error(`Migration verification failed: expected ${valid.length} records, found ${verifiedRecords.length}.`)
    }
    migratedCount = verifiedRecords.length
  }

  const existingPrefs = await getMeta(META_KEY_PREFS)
  if (!existingPrefs) {
    await setMeta(META_KEY_PREFS, prefs)
    const verifiedPrefs = await getMeta(META_KEY_PREFS)
    if (!verifiedPrefs) {
      throw new Error('Migration verification failed: preferences were not saved.')
    }
  }

  const existingViewMode = await getMeta(META_KEY_VIEW_MODE)
  if (!existingViewMode && (rawViewMode === 'cards' || rawViewMode === 'table')) {
    await setMeta(META_KEY_VIEW_MODE, rawViewMode)
  }

  const info = {
    completed: true,
    at: new Date().toISOString(),
    source: 'localStorage',
    migratedCount,
    skippedCount: skipped,
    convertedFromImperial,
    warnings: [prefsWarning, dataWarning].filter(Boolean)
  }
  await setMeta(META_KEY_MIGRATION, info)

  return { status: 'migrated', info }
}
