<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronDown } from 'lucide-vue-next'
import { useFuelStore } from '../stores/fuel.js'
import { useSettingsStore } from '../stores/settings.js'
import { useUiStore } from '../stores/ui.js'
import {
  distanceToCanonical,
  distanceToDisplay,
  formatNumber,
  getLocalDatetimeString,
  pricePerVolumeToDisplay,
  volumeToCanonical,
  volumeToDisplay
} from '../services/units.js'

const route = useRoute()
const router = useRouter()
const fuel = useFuelStore()
const settings = useSettingsStore()
const ui = useUiStore()

const isEditing = computed(() => Boolean(route.params.id))
const editingId = computed(() => (route.params.id ? String(route.params.id) : null))

const date = ref(getLocalDatetimeString())
const odometer = ref('')
const volume = ref('')
const totalCost = ref('')
const unitPrice = ref('')
const isFullTank = ref(true)
const station = ref('')
const fuelType = ref('')
const notes = ref('')
const showOptional = ref(false)
const saving = ref(false)

const errors = ref({})

const distUnit = computed(() => settings.prefs.distanceUnit)
const volUnit = computed(() => settings.prefs.volumeUnit)
const curr = computed(() => settings.prefs.currencySymbol)

// Sorted neighbors in canonical km for odometer reference & validation
const sortedRecords = computed(() =>
  fuel.records
    .slice()
    .sort((a, b) => (Number(a.odometer) || 0) - (Number(b.odometer) || 0))
)

const referenceNeighbor = computed(() => {
  const list = sortedRecords.value
  if (list.length === 0) return { prev: null, next: null }
  if (isEditing.value) {
    const idx = list.findIndex((r) => r.id === editingId.value)
    if (idx === -1) return { prev: list[list.length - 1], next: null }
    return {
      prev: idx > 0 ? list[idx - 1] : null,
      next: idx < list.length - 1 ? list[idx + 1] : null
    }
  }
  return { prev: list[list.length - 1], next: null }
})

const tripDeltaDisplay = computed(() => {
  const prev = referenceNeighbor.value.prev
  const odoNum = parseFloat(odometer.value)
  if (!prev || !Number.isFinite(odoNum)) return null
  const prevDisp = distanceToDisplay(prev.odometer, distUnit.value)
  const diff = odoNum - prevDisp
  if (diff <= 0) return null
  return diff
})

function loadFormState() {
  errors.value = {}
  if (isEditing.value) {
    const existing = fuel.getRecordById(editingId.value)
    if (!existing) {
      ui.showToast('Record not found.', 'error')
      router.replace('/records')
      return
    }
    date.value = existing.date
    odometer.value = Number(distanceToDisplay(existing.odometer, distUnit.value).toFixed(1)).toString()
    volume.value = Number(volumeToDisplay(existing.volume, volUnit.value).toFixed(2)).toString()
    totalCost.value = Number(existing.totalCost).toFixed(2)
    const derivedPrice = existing.volume > 0 ? pricePerVolumeToDisplay(existing.totalCost / existing.volume, volUnit.value) : 0
    unitPrice.value = derivedPrice > 0 ? derivedPrice.toFixed(2) : ''
    isFullTank.value = Boolean(existing.isFullTank)
    station.value = existing.station || ''
    fuelType.value = existing.fuelType || ''
    notes.value = existing.notes || ''
    showOptional.value = Boolean(station.value || fuelType.value || notes.value)
  } else {
    const draft = fuel.consumePrefillDraft()
    date.value = getLocalDatetimeString()
    odometer.value = ''
    volume.value = ''
    totalCost.value = ''
    unitPrice.value = ''
    isFullTank.value = draft?.isFullTank ?? true
    station.value = draft?.station || ''
    fuelType.value = draft?.fuelType || ''
    notes.value = ''
    showOptional.value = Boolean(station.value || fuelType.value)
  }
}

onMounted(loadFormState)
watch(() => route.fullPath, loadFormState)

function clearError(field) {
  if (errors.value[field]) {
    const next = { ...errors.value }
    delete next[field]
    errors.value = next
  }
}

// Bidirectional calculator between total cost, volume, and unit price.
function onVolumeInput() {
  clearError('volume')
  const v = parseFloat(volume.value)
  const c = parseFloat(totalCost.value)
  const p = parseFloat(unitPrice.value)
  if (v > 0 && c > 0) {
    unitPrice.value = (c / v).toFixed(2)
    clearError('totalCost')
  } else if (v > 0 && p > 0) {
    totalCost.value = (v * p).toFixed(2)
    clearError('totalCost')
  }
}

function onCostInput() {
  clearError('totalCost')
  const v = parseFloat(volume.value)
  const c = parseFloat(totalCost.value)
  const p = parseFloat(unitPrice.value)
  if (v > 0 && c > 0) {
    unitPrice.value = (c / v).toFixed(2)
    clearError('volume')
  } else if (c > 0 && p > 0) {
    volume.value = (c / p).toFixed(2)
    clearError('volume')
  }
}

function onUnitPriceInput() {
  const v = parseFloat(volume.value)
  const p = parseFloat(unitPrice.value)
  const c = parseFloat(totalCost.value)
  if (v > 0 && p > 0) {
    totalCost.value = (v * p).toFixed(2)
    clearError('totalCost')
  } else if (c > 0 && p > 0) {
    volume.value = (c / p).toFixed(2)
    clearError('volume')
  }
}

function validate() {
  const nextErrors = {}
  const odoDisp = parseFloat(odometer.value)
  const volDisp = parseFloat(volume.value)
  const costVal = parseFloat(totalCost.value)

  if (!date.value) {
    nextErrors.date = 'Select the date and time of this fill-up.'
  }

  if (!Number.isFinite(odoDisp) || odoDisp < 0) {
    nextErrors.odometer = 'Enter a valid non-negative odometer reading.'
  } else if (!isEditing.value && referenceNeighbor.value.prev) {
    // When logging a new historical entry (older date than latest), allow it cleanly.
    const latest = referenceNeighbor.value.prev
    const latestTime = new Date(latest.date).getTime()
    const inputTime = new Date(date.value).getTime()
    const isEarlierEntry = Number.isFinite(latestTime) && Number.isFinite(inputTime) && inputTime < latestTime
    const prevDisp = distanceToDisplay(latest.odometer, distUnit.value)
    if (!isEarlierEntry && odoDisp <= prevDisp) {
      nextErrors.odometer = `Should be higher than ${formatNumber(prevDisp, 1)} ${distUnit.value} (or set an earlier date).`
    }
  } else if (isEditing.value) {
    const { prev, next } = referenceNeighbor.value
    if (prev && odoDisp < distanceToDisplay(prev.odometer, distUnit.value)) {
      nextErrors.odometer = `Must be at least ${formatNumber(distanceToDisplay(prev.odometer, distUnit.value), 1)} ${distUnit.value} (previous entry).`
    } else if (next && odoDisp > distanceToDisplay(next.odometer, distUnit.value)) {
      nextErrors.odometer = `Must be at most ${formatNumber(distanceToDisplay(next.odometer, distUnit.value), 1)} ${distUnit.value} (next entry).`
    }
  }

  if (!Number.isFinite(volDisp) || volDisp <= 0) {
    nextErrors.volume = 'Fuel volume must be greater than zero.'
  }

  if (!Number.isFinite(costVal) || costVal <= 0) {
    nextErrors.totalCost = 'Total amount paid must be greater than zero.'
  }

  errors.value = nextErrors
  return Object.keys(nextErrors).length === 0
}

async function onSubmit() {
  if (!validate() || saving.value) {
    const firstKey = Object.keys(errors.value)[0]
    if (firstKey) {
      const el = document.getElementById(`field-${firstKey}`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el?.focus({ preventScroll: true })
    }
    return
  }

  saving.value = true
  try {
    const payload = {
      date: date.value,
      odometer: distanceToCanonical(parseFloat(odometer.value), distUnit.value),
      volume: volumeToCanonical(parseFloat(volume.value), volUnit.value),
      totalCost: parseFloat(totalCost.value),
      isFullTank: isFullTank.value,
      station: station.value.trim(),
      fuelType: fuelType.value.trim(),
      notes: notes.value.trim()
    }

    if (isEditing.value) {
      await fuel.updateRecord(editingId.value, payload)
      ui.showToast('Fill-up updated.', 'success')
    } else {
      await fuel.addRecord(payload)
      ui.showToast('Fill-up saved to your logbook.', 'success')
    }
    router.push('/records')
  } catch (err) {
    ui.showToast(err?.message || 'Could not save fill-up.', 'error')
  } finally {
    saving.value = false
  }
}

function onCancel() {
  router.push('/records')
}
</script>

<template>
  <section class="add-view">
    <header class="page-header">
      <div>
        <div class="page-eyebrow">{{ isEditing ? 'Editing entry' : 'Quick log' }}</div>
        <h1 class="page-title">{{ isEditing ? 'Edit Fill-up' : 'Add Fill-up' }}</h1>
        <p class="page-subtitle">
          {{ isEditing ? 'Changes recalculate linked mileage automatically.' : 'Enter the essentials — optional details can stay collapsed.' }}
        </p>
      </div>
    </header>

    <form class="fillup-form" novalidate @submit.prevent="onSubmit">
      <!-- Essential Entry Grid -->
      <div class="panel form-card">
        <div class="form-grid">
          <div class="field">
            <label class="field-label" for="field-totalCost">Total amount paid *</label>
            <div class="input-wrap">
              <span class="input-prefix">{{ curr }}</span>
              <input
                id="field-totalCost"
                v-model="totalCost"
                type="number"
                step="any"
                min="0"
                inputmode="decimal"
                placeholder="0.00"
                class="input input-lg has-prefix"
                :class="{ 'is-error': errors.totalCost }"
                @input="onCostInput"
              />
            </div>
            <p v-if="errors.totalCost" class="field-error">{{ errors.totalCost }}</p>
          </div>

          <div class="field">
            <label class="field-label" for="field-volume">Fuel volume *</label>
            <div class="input-wrap">
              <input
                id="field-volume"
                v-model="volume"
                type="number"
                step="any"
                min="0"
                inputmode="decimal"
                placeholder="0.00"
                class="input input-lg has-suffix"
                :class="{ 'is-error': errors.volume }"
                @input="onVolumeInput"
              />
              <span class="input-suffix">{{ volUnit }}</span>
            </div>
            <p v-if="errors.volume" class="field-error">{{ errors.volume }}</p>
          </div>

          <div class="field">
            <label class="field-label" for="field-odometer">Odometer *</label>
            <div class="input-wrap">
              <input
                id="field-odometer"
                v-model="odometer"
                type="number"
                step="any"
                min="0"
                inputmode="decimal"
                placeholder="e.g. 45280"
                class="input input-lg has-suffix"
                :class="{ 'is-error': errors.odometer }"
                @input="clearError('odometer')"
              />
              <span class="input-suffix">{{ distUnit }}</span>
            </div>
            <p v-if="errors.odometer" class="field-error">{{ errors.odometer }}</p>
            <div class="field-hint tabular">
              <template v-if="referenceNeighbor.prev">
                <span>{{ isEditing ? 'Previous' : 'Last' }}: {{ settings.fmtDist(referenceNeighbor.prev.odometer, 1) }} {{ distUnit }}</span>
                <span v-if="tripDeltaDisplay !== null" class="badge badge-emerald">
                  +{{ formatNumber(tripDeltaDisplay, 0) }} {{ distUnit }}
                </span>
              </template>
              <span v-else>First odometer reading sets your starting point</span>
            </div>
          </div>

          <div class="field">
            <label class="field-label" for="field-date">Date & time *</label>
            <input
              id="field-date"
              v-model="date"
              type="datetime-local"
              class="input"
              :class="{ 'is-error': errors.date }"
              @input="clearError('date')"
            />
            <p v-if="errors.date" class="field-error">{{ errors.date }}</p>
          </div>
        </div>

        <!-- Bidirectional Unit Price & Tank Status -->
        <div class="helper-row">
          <div class="field unit-price-field">
            <label class="field-label" for="field-unitPrice">
              Price per {{ volUnit }} <span class="label-muted">(auto or edit)</span>
            </label>
            <div class="input-wrap">
              <span class="input-prefix">{{ curr }}</span>
              <input
                id="field-unitPrice"
                v-model="unitPrice"
                type="number"
                step="any"
                min="0"
                inputmode="decimal"
                placeholder="Auto"
                class="input has-prefix has-suffix tabular"
                @input="onUnitPriceInput"
              />
              <span class="input-suffix">/{{ volUnit }}</span>
            </div>
          </div>

          <div class="field">
            <span class="field-label">Tank fill type</span>
            <div class="segmented segmented-full" role="group" aria-label="Tank fill type">
              <button
                type="button"
                class="segmented-btn"
                :class="{ 'is-active': isFullTank }"
                @click="isFullTank = true"
              >
                Full tank
              </button>
              <button
                type="button"
                class="segmented-btn"
                :class="{ 'is-active': !isFullTank }"
                @click="isFullTank = false"
              >
                Partial fill
              </button>
            </div>
            <p class="field-hint">
              {{ isFullTank ? 'Completes a full-to-full mileage measurement.' : 'Volume is carried forward to the next full tank.' }}
            </p>
          </div>
        </div>

        <!-- Collapsible Optional Details -->
        <div class="optional-section">
          <button
            type="button"
            class="optional-toggle"
            :aria-expanded="String(showOptional)"
            @click="showOptional = !showOptional"
          >
            <span>Optional details (station, fuel type, notes)</span>
            <ChevronDown :size="16" class="chevron" :class="{ 'is-open': showOptional }" />
          </button>

          <div v-if="showOptional" class="optional-fields">
            <div class="field">
              <label class="field-label" for="field-station">Fuel station</label>
              <input
                id="field-station"
                v-model="station"
                type="text"
                class="input"
                placeholder="e.g. Shell Central, BP Highway"
              />
              <div v-if="fuel.recentStations.length > 0" class="chip-group">
                <button
                  v-for="name in fuel.recentStations"
                  :key="name"
                  type="button"
                  class="chip"
                  :class="{ 'is-active': station.toLowerCase() === name.toLowerCase() }"
                  @click="station = name"
                >
                  {{ name }}
                </button>
              </div>
            </div>

            <div class="field">
              <label class="field-label" for="field-fuelType">Fuel type</label>
              <input
                id="field-fuelType"
                v-model="fuelType"
                type="text"
                class="input"
                placeholder="e.g. Petrol, Premium, Diesel"
              />
              <div class="chip-group">
                <button
                  v-for="ft in fuel.recentFuelTypes"
                  :key="ft"
                  type="button"
                  class="chip"
                  :class="{ 'is-active': fuelType.toLowerCase() === ft.toLowerCase() }"
                  @click="fuelType = ft"
                >
                  {{ ft }}
                </button>
              </div>
            </div>

            <div class="field">
              <label class="field-label" for="field-notes">Notes</label>
              <textarea
                id="field-notes"
                v-model="notes"
                class="input input-textarea"
                rows="2"
                placeholder="Trip notes, traffic, A/C usage, tire pressure…"
              />
            </div>
          </div>
        </div>

        <div class="form-actions">
          <button type="submit" class="btn btn-primary btn-lg submit-btn" :disabled="saving">
            {{ saving ? 'Saving…' : isEditing ? 'Update fill-up' : 'Save fill-up' }}
          </button>
          <button v-if="isEditing" type="button" class="btn btn-secondary btn-lg" @click="onCancel">
            Cancel
          </button>
        </div>
      </div>
    </form>
  </section>
</template>

<style scoped>
.add-view {
  max-width: 720px;
}

.form-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.form-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-4);
}

@media (min-width: 560px) {
  .form-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-5);
  }
}

.helper-row {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-4);
  padding-top: var(--space-5);
  border-top: 1px solid var(--border-subtle);
}

@media (min-width: 560px) {
  .helper-row {
    grid-template-columns: 1fr 1fr;
    gap: var(--space-5);
    align-items: start;
  }
}

.label-muted {
  font-weight: 400;
  color: var(--text-muted);
}

.optional-section {
  border-top: 1px solid var(--border-subtle);
  padding-top: var(--space-4);
}

.optional-toggle {
  width: 100%;
  background: none;
  border: 0;
  padding: var(--space-1) 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--text-secondary);
  cursor: pointer;
}

.optional-toggle:hover {
  color: var(--text);
}

.chevron {
  transition: transform var(--dur-base) var(--ease-out);
}

.chevron.is-open {
  transform: rotate(180deg);
}

.optional-fields {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding-top: var(--space-4);
}

.form-actions {
  display: flex;
  gap: var(--space-3);
  padding-top: var(--space-2);
  flex-wrap: wrap;
}

.submit-btn {
  flex: 1;
  min-width: 180px;
}
</style>
