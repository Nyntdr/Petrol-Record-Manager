import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  clearAllData,
  deleteRecordById,
  getAllRecords,
  getMeta,
  putRecord,
  replaceAllRecords,
  setMeta
} from '../services/db.js'
import {
  META_KEY_MIGRATION,
  runLegacyMigrationIfNeeded
} from '../services/migration.js'
import { computeCalculatedRecords } from '../services/calculator.js'
import { getSampleRecords } from '../services/backup.js'
import { generateId } from '../services/units.js'
import { useSettingsStore } from './settings.js'

export const useFuelStore = defineStore('fuel', () => {
  const records = ref([])
  const initialized = ref(false)
  const loading = ref(false)
  const error = ref(null)
  const migrationInfo = ref(null)
  const prefillDraft = ref(null)

  const filters = ref({
    search: '',
    startDate: '',
    endDate: '',
    tankType: 'all',
    sort: 'desc'
  })

  const calculatedRecords = computed(() => computeCalculatedRecords(records.value))

  const recentStations = computed(() => {
    const seen = new Set()
    const list = []
    const sorted = records.value
      .slice()
      .sort((a, b) => new Date(b.date) - new Date(a.date))
    for (const r of sorted) {
      const name = String(r.station || '').trim()
      if (name && !seen.has(name.toLowerCase()) && list.length < 6) {
        seen.add(name.toLowerCase())
        list.push(name)
      }
    }
    return list
  })

  const recentFuelTypes = computed(() => {
    const base = ['Petrol', 'Premium', 'Diesel']
    const seen = new Set(base.map((x) => x.toLowerCase()))
    for (const r of records.value) {
      const ft = String(r.fuelType || '').trim()
      if (ft && !seen.has(ft.toLowerCase())) {
        seen.add(ft.toLowerCase())
        base.push(ft)
      }
    }
    return base
  })

  const latestRecord = computed(() => {
    if (calculatedRecords.value.length === 0) return null
    return calculatedRecords.value[calculatedRecords.value.length - 1]
  })

  async function init() {
    if (initialized.value) return
    loading.value = true
    error.value = null
    try {
      const migrationResult = await runLegacyMigrationIfNeeded()
      migrationInfo.value = migrationResult.info || (await getMeta(META_KEY_MIGRATION))

      const stored = await getAllRecords()
      records.value = Array.isArray(stored) ? stored : []

      const settingsStore = useSettingsStore()
      await settingsStore.hydrate({
        hasExistingRecords: records.value.length > 0,
        migratedFromLegacy: migrationInfo.value?.source === 'localStorage'
      })
      initialized.value = true
    } catch (err) {
      console.error('FuelStore init failed:', err)
      error.value = err?.message || 'Could not initialize local database.'
    } finally {
      loading.value = false
    }
  }

  function getRecordById(id) {
    return records.value.find((r) => r.id === id) || null
  }

  function getCalculatedById(id) {
    return calculatedRecords.value.find((r) => r.id === id) || null
  }

  async function addRecord(payload) {
    const record = {
      id: payload.id || generateId(),
      date: String(payload.date),
      odometer: Number(payload.odometer),
      volume: Number(payload.volume),
      totalCost: Number(payload.totalCost),
      isFullTank: Boolean(payload.isFullTank),
      station: String(payload.station || '').trim(),
      notes: String(payload.notes || '').trim(),
      fuelType: String(payload.fuelType || '').trim()
    }
    await putRecord(record)
    records.value = [...records.value, record]
    return record
  }

  async function updateRecord(id, payload) {
    const index = records.value.findIndex((r) => r.id === id)
    if (index === -1) throw new Error('Record not found.')
    const updated = {
      id,
      date: String(payload.date),
      odometer: Number(payload.odometer),
      volume: Number(payload.volume),
      totalCost: Number(payload.totalCost),
      isFullTank: Boolean(payload.isFullTank),
      station: String(payload.station || '').trim(),
      notes: String(payload.notes || '').trim(),
      fuelType: String(payload.fuelType || '').trim()
    }
    await putRecord(updated)
    const next = records.value.slice()
    next[index] = updated
    records.value = next
    return updated
  }

  async function removeRecord(id) {
    await deleteRecordById(id)
    records.value = records.value.filter((r) => r.id !== id)
  }

  async function importRecordsMerge(parsed) {
    const existingIds = new Set(records.value.map((r) => String(r.id)))
    const additions = []
    for (const rec of parsed.validRecords) {
      if (!existingIds.has(String(rec.id))) {
        additions.push(rec)
        existingIds.add(String(rec.id))
      }
    }
    const merged = [...records.value, ...additions]
    await replaceAllRecords(merged)
    records.value = merged
    return {
      added: additions.length,
      skipped: parsed.validRecords.length - additions.length
    }
  }

  async function deleteAllRecordsOnly() {
    await replaceAllRecords([])
    records.value = []
    clearFilters()
  }

  async function importRecordsOverwrite(parsed, includePrefs = true) {
    await replaceAllRecords(parsed.validRecords)
    records.value = parsed.validRecords.slice()
    if (includePrefs && parsed.prefs) {
      const settingsStore = useSettingsStore()
      await settingsStore.updatePrefs(parsed.prefs)
      if (parsed.recordsViewMode) {
        await settingsStore.setRecordsViewMode(parsed.recordsViewMode)
      }
      if (parsed.vehicle) {
        await settingsStore.saveVehicle(parsed.vehicle)
      }
    }
    return { replaced: parsed.validRecords.length }
  }

  async function loadDemoData() {
    const sample = getSampleRecords()
    await replaceAllRecords(sample)
    records.value = sample
    return sample.length
  }

  async function factoryReset() {
    await clearAllData()
    records.value = []
    const settingsStore = useSettingsStore()
    await settingsStore.resetToDefaults()
    await setMeta(META_KEY_MIGRATION, {
      completed: true,
      at: new Date().toISOString(),
      source: 'reset',
      migratedCount: 0,
      skippedCount: 0,
      convertedFromImperial: false
    })
    migrationInfo.value = await getMeta(META_KEY_MIGRATION)
    clearFilters()
  }

  function clearFilters() {
    filters.value = {
      search: '',
      startDate: '',
      endDate: '',
      tankType: 'all',
      sort: filters.value.sort
    }
  }

  function setPrefillDraft(draft) {
    prefillDraft.value = draft
  }

  function consumePrefillDraft() {
    const draft = prefillDraft.value
    prefillDraft.value = null
    return draft
  }

  return {
    records,
    calculatedRecords,
    recentStations,
    recentFuelTypes,
    latestRecord,
    initialized,
    loading,
    error,
    migrationInfo,
    filters,
    init,
    getRecordById,
    getCalculatedById,
    addRecord,
    updateRecord,
    removeRecord,
    deleteAllRecordsOnly,
    importRecordsMerge,
    importRecordsOverwrite,
    loadDemoData,
    factoryReset,
    clearFilters,
    setPrefillDraft,
    consumePrefillDraft
  }
})
