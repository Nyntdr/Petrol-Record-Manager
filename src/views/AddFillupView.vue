<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Check, ChevronDown, Droplet, Fuel, Gauge, Sparkles } from 'lucide-vue-next'
import { useFuelStore } from '../stores/fuel.js'
import { useSettingsStore } from '../stores/settings.js'
import { useUiStore } from '../stores/ui.js'
import {
  distanceToCanonical,
  distanceToDisplay,
  formatCurrency,
  formatNumber,
  getLocalDatetimeString,
  pricePerVolumeToDisplay,
  volumeToCanonical,
  volumeToDisplay
} from '../services/units.js'
import { FILLUP_LIMITS, validateFillupInput } from '../services/validation.js'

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

const lastRecordedUnitPrice = computed(() => {
  const prev = referenceNeighbor.value.prev
  if (!prev || !(prev.volume > 0) || !(prev.totalCost > 0)) return null
  return pricePerVolumeToDisplay(prev.totalCost / prev.volume, volUnit.value)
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

const liveSummary = computed(() => {
  const c = parseFloat(totalCost.value)
  const v = parseFloat(volume.value)
  const p = parseFloat(unitPrice.value)
  return {
    cost: Number.isFinite(c) && c > 0 ? formatCurrency(c, curr.value) : '—',
    vol: Number.isFinite(v) && v > 0 ? `${v.toFixed(2)} ${volUnit.value}` : '—',
    price: Number.isFinite(p) && p > 0 ? `${curr.value}${p.toFixed(2)}` : '—',
    trip: tripDeltaDisplay.value !== null ? `+${formatNumber(tripDeltaDisplay.value, 0)} ${distUnit.value}` : '—'
  }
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

function applyLastUnitPrice() {
  if (!lastRecordedUnitPrice.value) return
  unitPrice.value = lastRecordedUnitPrice.value.toFixed(2)
  onUnitPriceInput()
}

function validate() {
  const result = validateFillupInput({
    date: date.value,
    totalCost: totalCost.value,
    volume: volume.value,
    unitPrice: unitPrice.value,
    odometer: odometer.value,
    station: station.value,
    fuelType: fuelType.value,
    notes: notes.value,
    distUnit: distUnit.value,
    volUnit: volUnit.value,
    isEditing: isEditing.value,
    prevRecord: referenceNeighbor.value.prev,
    nextRecord: referenceNeighbor.value.next,
    allRecordsSorted: sortedRecords.value
  })
  errors.value = result.errors
  if (result.errors.station || result.errors.fuelType || result.errors.notes) {
    showOptional.value = true
  }
  return result.valid
}

function validateFieldOnBlur(field) {
  const result = validateFillupInput({
    date: date.value,
    totalCost: totalCost.value,
    volume: volume.value,
    unitPrice: unitPrice.value,
    odometer: odometer.value,
    station: station.value,
    fuelType: fuelType.value,
    notes: notes.value,
    distUnit: distUnit.value,
    volUnit: volUnit.value,
    isEditing: isEditing.value,
    prevRecord: referenceNeighbor.value.prev,
    nextRecord: referenceNeighbor.value.next,
    allRecordsSorted: sortedRecords.value
  })
  const next = { ...errors.value }
  if (result.errors[field]) next[field] = result.errors[field]
  else delete next[field]
  errors.value = next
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
          {{ isEditing ? 'Updates recalculate linked mileage automatically.' : 'Enter the essentials — optional details stay out of the way.' }}
        </p>
      </div>
    </header>

    <!-- Live Pump Receipt Strip (instant visual feedback — Jakob's Law) -->
    <div class="receipt-strip" aria-live="polite">
      <div class="receipt-cell">
        <span class="receipt-lbl">Total</span>
        <span class="receipt-val is-primary tabular">{{ liveSummary.cost }}</span>
      </div>
      <div class="receipt-cell">
        <span class="receipt-lbl">Volume</span>
        <span class="receipt-val tabular">{{ liveSummary.vol }}</span>
      </div>
      <div class="receipt-cell">
        <span class="receipt-lbl">Price / {{ volUnit }}</span>
        <span class="receipt-val tabular">{{ liveSummary.price }}</span>
      </div>
      <div class="receipt-cell">
        <span class="receipt-lbl">Trip</span>
        <span class="receipt-val is-cyan tabular">{{ liveSummary.trip }}</span>
      </div>
    </div>

    <form class="fillup-form" novalidate @submit.prevent="onSubmit">
      <!-- Group 1: Pump Numbers (Miller's Law: 3 core inputs + price helper) -->
      <section class="panel group-card">
        <div class="group-head">
          <span class="group-step">1</span>
          <h2 class="section-title">Pump numbers</h2>
          <button
            v-if="lastRecordedUnitPrice"
            type="button"
            class="chip quick-price-chip"
            @click="applyLastUnitPrice"
          >
            <Sparkles :size="12" />
            <span>Use last {{ curr }}{{ lastRecordedUnitPrice.toFixed(2) }}/{{ volUnit }}</span>
          </button>
        </div>

        <div class="form-grid">
          <div class="field field-hero">
            <label class="field-label" for="field-totalCost">Total amount paid *</label>
            <div class="input-wrap">
              <span class="input-prefix">{{ curr }}</span>
              <input
                id="field-totalCost"
                v-model="totalCost"
                type="number"
                step="0.01"
                min="0.01"
                inputmode="decimal"
                placeholder="0.00"
                class="input input-lg input-amount has-prefix"
                :class="{ 'is-error': errors.totalCost }"
                @input="onCostInput"
                @blur="validateFieldOnBlur('totalCost')"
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
                step="0.001"
                min="0.001"
                inputmode="decimal"
                placeholder="0.00"
                class="input input-lg has-suffix"
                :class="{ 'is-error': errors.volume }"
                @input="onVolumeInput"
                @blur="validateFieldOnBlur('volume')"
              />
              <span class="input-suffix">{{ volUnit }}</span>
            </div>
            <p v-if="errors.volume" class="field-error">{{ errors.volume }}</p>
          </div>

          <div class="field">
            <label class="field-label" for="field-unitPrice">
              Unit price <span class="label-muted">(auto or edit)</span>
            </label>
            <div class="input-wrap">
              <span class="input-prefix">{{ curr }}</span>
              <input
                id="field-unitPrice"
                v-model="unitPrice"
                type="number"
                step="0.001"
                min="0.001"
                inputmode="decimal"
                placeholder="Auto"
                class="input input-lg has-prefix has-suffix tabular"
                :class="{ 'is-error': errors.unitPrice }"
                @input="clearError('unitPrice'); onUnitPriceInput()"
                @blur="validateFieldOnBlur('unitPrice')"
              />
              <span class="input-suffix">/{{ volUnit }}</span>
            </div>
            <p v-if="errors.unitPrice" class="field-error">{{ errors.unitPrice }}</p>
          </div>

          <div class="field field-span">
            <label class="field-label" for="field-odometer">Odometer reading *</label>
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
                @blur="validateFieldOnBlur('odometer')"
              />
              <span class="input-suffix">{{ distUnit }}</span>
            </div>
            <p v-if="errors.odometer" class="field-error">{{ errors.odometer }}</p>
            <div class="field-hint tabular">
              <template v-if="referenceNeighbor.prev">
                <span>{{ isEditing ? 'Previous' : 'Last' }}: {{ settings.fmtDist(referenceNeighbor.prev.odometer, 1) }} {{ distUnit }}</span>
                <span v-if="tripDeltaDisplay !== null" class="badge badge-emerald">
                  +{{ formatNumber(tripDeltaDisplay, 0) }} {{ distUnit }} trip
                </span>
              </template>
              <span v-else>First odometer reading sets your starting point</span>
            </div>
          </div>
        </div>
      </section>

      <!-- Group 2: Tank & Date (Tactile selection cards — Fitts's & Jakob's Law) -->
      <section class="panel group-card">
        <div class="group-head">
          <span class="group-step">2</span>
          <h2 class="section-title">Tank &amp; date</h2>
        </div>

        <div class="tank-cards" role="radiogroup" aria-label="Tank fill type">
          <button
            type="button"
            class="tank-card"
            :class="{ 'is-active': isFullTank }"
            role="radio"
            :aria-checked="String(isFullTank)"
            @click="isFullTank = true"
          >
            <span class="tank-card-icon is-full"><Fuel :size="18" /></span>
            <div class="tank-card-copy">
              <strong>Full tank</strong>
              <span>Completes mileage measurement</span>
            </div>
            <span class="tank-check" aria-hidden="true"><Check v-if="isFullTank" :size="14" /></span>
          </button>

          <button
            type="button"
            class="tank-card is-partial-card"
            :class="{ 'is-active': !isFullTank }"
            role="radio"
            :aria-checked="String(!isFullTank)"
            @click="isFullTank = false"
          >
            <span class="tank-card-icon is-partial"><Droplet :size="18" /></span>
            <div class="tank-card-copy">
              <strong>Partial fill</strong>
              <span>Carried forward to next full</span>
            </div>
            <span class="tank-check" aria-hidden="true"><Check v-if="!isFullTank" :size="14" /></span>
          </button>
        </div>

        <div class="field">
          <label class="field-label" for="field-date">Date &amp; time *</label>
          <input
            id="field-date"
            v-model="date"
            type="datetime-local"
            class="input"
            :class="{ 'is-error': errors.date }"
            @input="clearError('date')"
            @blur="validateFieldOnBlur('date')"
          />
          <p v-if="errors.date" class="field-error">{{ errors.date }}</p>
        </div>
      </section>

      <!-- Group 3: Optional Details (Hick's Law: progressive disclosure) -->
      <section class="panel group-card">
        <button
          type="button"
          class="optional-toggle"
          :aria-expanded="String(showOptional)"
          @click="showOptional = !showOptional"
        >
          <span class="optional-toggle-left">
            <span class="group-step is-muted">3</span>
            <span class="section-title">Optional details</span>
            <span class="optional-summary">Station, fuel type, notes</span>
          </span>
          <ChevronDown :size="17" class="chevron" :class="{ 'is-open': showOptional }" />
        </button>

        <div v-if="showOptional" class="optional-fields">
          <div class="field">
            <label class="field-label" for="field-station">Fuel station</label>
            <input
              id="field-station"
              v-model="station"
              type="text"
              class="input"
              :class="{ 'is-error': errors.station }"
              :maxlength="FILLUP_LIMITS.maxStationLength + 1"
              placeholder="e.g. Shell Central, BP Highway"
              @input="clearError('station')"
              @blur="validateFieldOnBlur('station')"
            />
            <p v-if="errors.station" class="field-error">{{ errors.station }}</p>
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
              :class="{ 'is-error': errors.fuelType }"
              :maxlength="FILLUP_LIMITS.maxFuelTypeLength + 1"
              placeholder="e.g. Petrol, Premium, Diesel"
              @input="clearError('fuelType')"
              @blur="validateFieldOnBlur('fuelType')"
            />
            <p v-if="errors.fuelType" class="field-error">{{ errors.fuelType }}</p>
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
              :class="{ 'is-error': errors.notes }"
              rows="2"
              placeholder="Trip notes, traffic, A/C usage, tire pressure…"
              @input="clearError('notes')"
              @blur="validateFieldOnBlur('notes')"
            />
            <div class="field-hint notes-meta">
              <span v-if="errors.notes" class="field-error">{{ errors.notes }}</span>
              <span v-else>Optional</span>
              <span class="tabular">{{ notes.length }}/{{ FILLUP_LIMITS.maxNotesLength }}</span>
            </div>
          </div>
        </div>
      </section>

      <!-- Action Bar (sticky on mobile for thumb access — Fitts's Law) -->
      <div class="form-actions">
        <button v-if="isEditing" type="button" class="btn btn-secondary btn-lg" @click="onCancel">
          Cancel
        </button>
        <button type="submit" class="btn btn-primary btn-lg submit-btn" :disabled="saving">
          <Gauge :size="18" />
          <span>{{ saving ? 'Saving…' : isEditing ? 'Update fill-up' : 'Save fill-up' }}</span>
        </button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.add-view {
  max-width: 720px;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.add-view .page-header {
  margin-bottom: 0;
  padding-bottom: 0;
}

/* Live Pump Receipt Strip */
.receipt-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
  background-color: var(--surface-elevated);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
}

.receipt-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.receipt-lbl {
  font-size: 0.66rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.receipt-val {
  font-size: var(--text-sm);
  font-weight: 750;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.receipt-val.is-primary {
  color: var(--primary-bright);
}

.receipt-val.is-cyan {
  color: var(--accent);
}

.fillup-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.group-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.group-head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.group-step {
  width: 24px;
  height: 24px;
  border-radius: var(--radius-xs);
  background-color: var(--primary-soft);
  color: var(--primary-bright);
  font-size: 0.72rem;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.group-step.is-muted {
  background-color: var(--surface-elevated);
  border-color: var(--border);
  color: var(--text-secondary);
}

.quick-price-chip {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 30px;
  font-size: 0.72rem;
  color: var(--primary-bright);
  border-color: var(--border);
  background-color: var(--primary-soft);
}

.form-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-4);
}

@media (min-width: 560px) {
  .form-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .field-hero,
  .field-span {
    grid-column: 1 / -1;
  }
}

.input-amount {
  height: 60px;
  font-size: 1.55rem;
}

.label-muted {
  font-weight: 400;
  color: var(--text-muted);
}

/* Tactile Tank Cards */
.tank-cards {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
}

@media (min-width: 520px) {
  .tank-cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.tank-card {
  width: 100%;
  background-color: var(--bg);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: var(--space-3) var(--space-4);
  display: flex;
  align-items: center;
  gap: var(--space-3);
  text-align: left;
  cursor: pointer;
  transition: border-color var(--dur-fast), background-color var(--dur-fast), box-shadow var(--dur-fast);
}

.tank-card:hover {
  border-color: var(--text-muted);
}

.tank-card.is-active {
  background-color: var(--primary-soft);
  border-color: var(--border);
}

.tank-card.is-partial-card.is-active {
  background-color: var(--warning-soft);
  border-color: var(--border);
}

.tank-card-icon {
  width: 38px;
  height: 38px;
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.tank-card-icon.is-full {
  background-color: var(--primary-soft);
  color: var(--primary-bright);
}

.tank-card-icon.is-partial {
  background-color: var(--warning-soft);
  color: var(--warning);
}

.tank-card-copy {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.tank-card-copy strong {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--text);
}

.tank-card-copy span {
  font-size: 0.72rem;
  color: var(--text-muted);
}

.tank-check {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1.5px solid var(--border);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--primary-bright);
  flex-shrink: 0;
}

.tank-card.is-active .tank-check {
  border-color: var(--primary);
  background-color: var(--primary);
  color: #052017;
}

.tank-card.is-partial-card.is-active .tank-check {
  border-color: var(--warning);
  background-color: var(--warning);
  color: #1F1300;
}

/* Optional Accordion */
.optional-toggle {
  width: 100%;
  background: none;
  border: 0;
  padding: 2px 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  cursor: pointer;
}

.optional-toggle-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.optional-summary {
  font-size: var(--text-xs);
  color: var(--text-muted);
}

.chevron {
  color: var(--text-secondary);
  transition: transform var(--dur-base) var(--ease-out);
  flex-shrink: 0;
}

.chevron.is-open {
  transform: rotate(180deg);
}

.optional-fields {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding-top: var(--space-3);
  border-top: 1px solid var(--border-subtle);
}

.notes-meta {
  justify-content: space-between;
}

/* Action Bar */
.form-actions {
  display: flex;
  gap: var(--space-3);
  padding-top: var(--space-2);
}

.submit-btn {
  flex: 1;
}

@media (max-width: 839px) {
  .form-actions {
    position: sticky;
    bottom: calc(var(--bottom-nav-height) + var(--safe-bottom) + var(--space-2));
    padding: var(--space-2);
    background-color: var(--surface-glass);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-md);
    z-index: 20;
  }
}
</style>
