<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import BaseModal from './BaseModal.vue'
import { useFuelStore } from '../stores/fuel.js'
import { useSettingsStore } from '../stores/settings.js'
import { useUiStore } from '../stores/ui.js'
import {
  formatDateDisplay,
  formatDetailedDuration,
  formatEfficiencyValue
} from '../services/units.js'

const router = useRouter()
const fuel = useFuelStore()
const settings = useSettingsStore()
const ui = useUiStore()

const rec = computed(() => (ui.detailRecordId ? fuel.getCalculatedById(ui.detailRecordId) : null))

const eff = computed(() =>
  rec.value ? formatEfficiencyValue(rec.value, settings.prefs.efficiencyFormat) : null
)

const effBadgeClass = computed(() => {
  if (!eff.value) return 'badge-muted'
  if (eff.value.isWarning || eff.value.isImplausible) return 'badge-amber'
  if (eff.value.isPartial || eff.value.isBaseline) return 'badge-muted'
  return 'badge-emerald'
})

const costPerDist = computed(() => {
  if (!rec.value || rec.value.deltaOdo <= 0) return null
  return `${settings.fmtCostPerDist(rec.value.totalCost / rec.value.deltaOdo)} / ${settings.prefs.distanceUnit}`
})

function onEdit() {
  const id = rec.value?.id
  ui.closeDetailModal()
  if (id) router.push(`/records/${id}/edit`)
}

function onLogSimilar() {
  if (!rec.value) return
  fuel.setPrefillDraft({
    station: rec.value.station,
    isFullTank: rec.value.isFullTank,
    fuelType: rec.value.fuelType
  })
  ui.closeDetailModal()
  router.push('/add')
  ui.showToast('Pre-filled station & tank type.', 'info')
}

function onDelete() {
  const target = rec.value
  if (!target) return
  ui.closeDetailModal()
  ui.openConfirm({
    title: 'Delete fill-up record?',
    message: `Remove the ${settings.fmtMoney(target.totalCost)} fill-up on ${formatDateDisplay(target.date)} (${settings.fmtDist(target.odometer)} ${settings.prefs.distanceUnit})? This cannot be undone.`,
    confirmLabel: 'Delete record',
    tone: 'danger',
    onConfirm: async () => {
      await fuel.removeRecord(target.id)
      ui.showToast('Record deleted.', 'info')
    }
  })
}
</script>

<template>
  <BaseModal :open="Boolean(rec)" title="Fill-up details" wide @close="ui.closeDetailModal()">
    <div v-if="rec" class="detail-layout">
      <div class="detail-top">
        <div>
          <span class="detail-caption">Total paid</span>
          <div class="detail-amount tabular">{{ settings.fmtMoney(rec.totalCost) }}</div>
        </div>
        <div class="detail-eff-col">
          <span class="detail-caption">Measured economy</span>
          <span class="badge" :class="effBadgeClass">{{ eff.text }}</span>
        </div>
      </div>

      <div v-if="rec.isImplausible || rec.hasChronologyWarning || rec.isDuplicateOdometer" class="detail-warnings">
        <p v-if="rec.isImplausible">
          This mileage looks unusually high or low. Check odometer and volume entries — it is excluded from summary averages.
        </p>
        <p v-if="rec.hasChronologyWarning">
          Entry date is earlier than the previous odometer reading. Verify date and odometer order.
        </p>
        <p v-if="rec.isDuplicateOdometer">
          Matches the previous odometer reading. Its fuel volume is carried forward to the next full tank.
        </p>
      </div>

      <dl class="detail-grid">
        <div class="detail-row">
          <dt>Date & time</dt>
          <dd class="tabular">{{ formatDateDisplay(rec.date) }}</dd>
        </div>
        <div class="detail-row">
          <dt>Odometer</dt>
          <dd class="tabular">{{ settings.fmtDist(rec.odometer, 1) }} {{ settings.prefs.distanceUnit }}</dd>
        </div>
        <div class="detail-row">
          <dt>Distance since last</dt>
          <dd class="tabular">
            {{ rec.deltaOdo > 0 ? `+${settings.fmtDist(rec.deltaOdo, 1)} ${settings.prefs.distanceUnit}` : 'Baseline' }}
          </dd>
        </div>
        <div class="detail-row">
          <dt>Time since last</dt>
          <dd class="tabular">
            {{ rec.daysSinceLast !== null ? formatDetailedDuration(rec.daysSinceLast) : 'Baseline' }}
          </dd>
        </div>
        <div class="detail-row">
          <dt>Volume</dt>
          <dd class="tabular">{{ settings.fmtVol(rec.volume, 2) }} {{ settings.prefs.volumeUnit }}</dd>
        </div>
        <div class="detail-row">
          <dt>Unit price</dt>
          <dd class="tabular">{{ settings.fmtPrice(rec.unitPrice) }} / {{ settings.prefs.volumeUnit }}</dd>
        </div>
        <div class="detail-row">
          <dt>Tank status</dt>
          <dd>
            <span class="badge" :class="rec.isFullTank ? 'badge-emerald' : 'badge-amber'">
              {{ rec.isFullTank ? 'Full tank' : 'Partial fill' }}
            </span>
          </dd>
        </div>
        <div class="detail-row">
          <dt>Station</dt>
          <dd>{{ rec.station || 'Not specified' }}</dd>
        </div>
        <div v-if="rec.fuelType" class="detail-row">
          <dt>Fuel type</dt>
          <dd>{{ rec.fuelType }}</dd>
        </div>
        <div v-if="costPerDist" class="detail-row">
          <dt>Cost per {{ settings.prefs.distanceUnit }}</dt>
          <dd class="tabular">{{ costPerDist }}</dd>
        </div>
        <div v-if="rec.legDistance && rec.legVolume" class="detail-row">
          <dt>Measurement leg</dt>
          <dd class="tabular">
            {{ settings.fmtDist(rec.legDistance, 0) }} {{ settings.prefs.distanceUnit }} /
            {{ settings.fmtVol(rec.legVolume, 2) }} {{ settings.prefs.volumeUnit }}
          </dd>
        </div>
      </dl>

      <div v-if="rec.notes" class="detail-notes">
        <span class="detail-caption">Notes</span>
        <p>{{ rec.notes }}</p>
      </div>
    </div>

    <template #footer>
      <button type="button" class="btn btn-outline-danger" @click="onDelete">Delete</button>
      <button type="button" class="btn btn-secondary" @click="onLogSimilar">Log similar</button>
      <button type="button" class="btn btn-primary" @click="onEdit">Edit record</button>
    </template>
  </BaseModal>
</template>

<style scoped>
.detail-layout {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.detail-top {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--space-4);
  padding-bottom: var(--space-4);
  border-bottom: 1px solid var(--border-subtle);
}

.detail-caption {
  display: block;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-muted);
  margin-bottom: 4px;
}

.detail-amount {
  font-size: var(--text-2xl);
  font-weight: 700;
  letter-spacing: -0.03em;
  color: var(--text);
  line-height: 1.1;
}

.detail-eff-col {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}

.detail-warnings {
  padding: var(--space-3);
  background-color: var(--warning-soft);
  border: 1px solid var(--warning-border);
  border-radius: var(--radius-sm);
  color: var(--warning);
  font-size: var(--text-xs);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-4) var(--space-5);
}

@media (max-width: 460px) {
  .detail-grid {
    grid-template-columns: 1fr;
    gap: var(--space-3);
  }
}

.detail-row dt {
  font-size: var(--text-xs);
  color: var(--text-muted);
  margin-bottom: 2px;
}

.detail-row dd {
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--text);
}

.detail-notes {
  padding-top: var(--space-4);
  border-top: 1px solid var(--border-subtle);
}

.detail-notes p {
  color: var(--text);
  line-height: 1.5;
}
</style>
