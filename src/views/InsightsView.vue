<script setup>
import { computed, ref } from 'vue'
import { Plus } from 'lucide-vue-next'
import { useFuelStore } from '../stores/fuel.js'
import { useSettingsStore } from '../stores/settings.js'
import {
  filterRecordsByDateBounds,
  getEfficiencySummary,
  getMonthlySpending,
  getPeriodBounds,
  getPeriodComparison,
  getPriceStats,
  getStationStats,
  summarizePeriod
} from '../services/calculator.js'
import {
  formatDurationDays,
  formatEfficiencyNumber,
  formatShortDate,
  pricePerVolumeToDisplay
} from '../services/units.js'
import SpendingBarChart from '../components/SpendingBarChart.vue'
import PriceTrendChart from '../components/PriceTrendChart.vue'
import EfficiencyLineChart from '../components/EfficiencyLineChart.vue'
import EmptyState from '../components/EmptyState.vue'

const fuel = useFuelStore()
const settings = useSettingsStore()

const period = ref('all')
const periodOptions = [
  { key: 'month', label: 'Month' },
  { key: '30d', label: '30d' },
  { key: '6m', label: '6m' },
  { key: 'year', label: 'Year' },
  { key: 'all', label: 'All' }
]

const bounds = computed(() => getPeriodBounds(period.value))
const scoped = computed(() =>
  period.value === 'all'
    ? fuel.calculatedRecords
    : filterRecordsByDateBounds(fuel.calculatedRecords, bounds.value.startDate, bounds.value.endDate)
)

const spend = computed(() => summarizePeriod(scoped.value))
const comparison = computed(() => getPeriodComparison(fuel.calculatedRecords, period.value))
const monthly = computed(() => getMonthlySpending(fuel.calculatedRecords, 6))
const priceStats = computed(() => getPriceStats(scoped.value))
const eff = computed(() => getEfficiencySummary(scoped.value, settings.prefs.efficiencyFormat))
const stations = computed(() => getStationStats(scoped.value))

const effUnit = computed(() => settings.prefs.efficiencyFormat)
const volUnit = computed(() => settings.prefs.volumeUnit)
const distUnit = computed(() => settings.prefs.distanceUnit)

function fmtEff(kmL) {
  const n = formatEfficiencyNumber(kmL, effUnit.value)
  return n ? `${n} ${effUnit.value}` : '—'
}

const priceDeltaText = computed(() => {
  if (priceStats.value.delta === null) return null
  const raw = pricePerVolumeToDisplay(priceStats.value.delta, volUnit.value)
  const deltaDisp = Math.abs(raw) < 0.005 ? 0 : raw
  if (deltaDisp === 0) return `No change vs prev fill`
  const sign = deltaDisp > 0 ? '+' : '-'
  return `${sign}${settings.prefs.currencySymbol}${Math.abs(deltaDisp).toFixed(2)}/${volUnit.value} vs prev fill`
})
</script>

<template>
  <section class="insights-view">
    <header class="page-header">
      <div>
        <div class="page-eyebrow">Analytics</div>
        <h1 class="page-title">Insights</h1>
        <p class="page-subtitle">Computed directly from your recorded fill-ups — no estimates or guesswork.</p>
      </div>
      <div class="segmented" role="group" aria-label="Insights period">
        <button
          v-for="opt in periodOptions"
          :key="opt.key"
          type="button"
          class="segmented-btn"
          :class="{ 'is-active': period === opt.key }"
          @click="period = opt.key"
        >
          {{ opt.label }}
        </button>
      </div>
    </header>

    <EmptyState
      v-if="fuel.records.length === 0"
      title="Nothing to analyze yet"
      description="Once you log fill-ups, this view will break down your expenses, fuel prices, efficiency, and stations."
    >
      <template #actions>
        <router-link to="/add" class="btn btn-primary">
          <Plus :size="16" />
          <span>Add fill-up</span>
        </router-link>
      </template>
    </EmptyState>

    <template v-else>
      <!-- 1. Fuel Expenses -->
      <section class="insight-section">
        <div class="section-header">
          <h2 class="section-title">Fuel expenses</h2>
          <span class="section-meta">{{ bounds.label }}</span>
        </div>

        <dl class="metric-row">
          <div>
            <dt>Total spent</dt>
            <dd class="tabular">{{ settings.fmtMoney(spend.totalCost) }}</dd>
          </div>
          <div>
            <dt>Avg per fill-up</dt>
            <dd class="tabular">{{ settings.fmtMoney(spend.avgFillCost) }}</dd>
          </div>
          <div>
            <dt>Fill-ups</dt>
            <dd class="tabular">{{ spend.count }}</dd>
          </div>
          <div>
            <dt>vs previous period</dt>
            <dd class="tabular" :class="comparison ? (comparison.diffAmount > 0 ? 'is-warn' : 'is-emerald') : 'is-muted'">
              <template v-if="comparison">
                {{ comparison.diffAmount >= 0 ? '+' : '' }}{{ comparison.diffPercent.toFixed(0) }}%
              </template>
              <template v-else>—</template>
            </dd>
          </div>
        </dl>

        <div class="panel chart-box">
          <SpendingBarChart :data="monthly" />
        </div>
      </section>

      <!-- 2. Fuel Prices -->
      <section class="insight-section">
        <div class="section-header">
          <h2 class="section-title">Fuel prices</h2>
          <span class="section-meta">Per {{ volUnit }}</span>
        </div>

        <dl class="metric-row">
          <div>
            <dt>Latest price</dt>
            <dd class="tabular">{{ priceStats.latest !== null ? settings.fmtPrice(priceStats.latest) : '—' }}</dd>
            <span v-if="priceDeltaText" class="metric-sub tabular">{{ priceDeltaText }}</span>
          </div>
          <div>
            <dt>Average</dt>
            <dd class="tabular">{{ priceStats.avg !== null ? settings.fmtPrice(priceStats.avg) : '—' }}</dd>
          </div>
          <div>
            <dt>Lowest recorded</dt>
            <dd class="tabular is-emerald">{{ priceStats.min !== null ? settings.fmtPrice(priceStats.min) : '—' }}</dd>
            <span v-if="priceStats.minRecord" class="metric-sub">{{ formatShortDate(priceStats.minRecord.date) }}</span>
          </div>
          <div>
            <dt>Highest recorded</dt>
            <dd class="tabular is-warn">{{ priceStats.max !== null ? settings.fmtPrice(priceStats.max) : '—' }}</dd>
            <span v-if="priceStats.maxRecord" class="metric-sub">{{ formatShortDate(priceStats.maxRecord.date) }}</span>
          </div>
        </dl>

        <div class="panel chart-box">
          <PriceTrendChart :series="priceStats.series" />
        </div>
      </section>

      <!-- 3. Vehicle Efficiency -->
      <section class="insight-section">
        <div class="section-header">
          <h2 class="section-title">Vehicle efficiency</h2>
          <span class="section-meta">
            {{ eff.validLegCount }} valid {{ eff.validLegCount === 1 ? 'leg' : 'legs' }}
            <template v-if="eff.partialCount > 0"> · {{ eff.partialCount }} partial</template>
            <template v-if="eff.implausibleCount > 0"> · {{ eff.implausibleCount }} outlier excluded</template>
          </span>
        </div>

        <dl class="metric-row">
          <div>
            <dt>Overall full-to-full</dt>
            <dd class="tabular is-emerald">{{ fmtEff(eff.overallKmL) }}</dd>
          </div>
          <div>
            <dt>Average leg</dt>
            <dd class="tabular">{{ fmtEff(eff.avgKmL) }}</dd>
          </div>
          <div>
            <dt>Best measured</dt>
            <dd class="tabular is-emerald">{{ eff.bestLeg ? fmtEff(eff.bestLeg.efficiencyKmL) : '—' }}</dd>
            <span v-if="eff.bestLeg" class="metric-sub">{{ formatShortDate(eff.bestLeg.date) }}</span>
          </div>
          <div>
            <dt>Worst measured</dt>
            <dd class="tabular is-warn">{{ eff.worstLeg ? fmtEff(eff.worstLeg.efficiencyKmL) : '—' }}</dd>
            <span v-if="eff.worstLeg" class="metric-sub">{{ formatShortDate(eff.worstLeg.date) }}</span>
          </div>
        </dl>

        <dl class="metric-row secondary-metrics">
          <div>
            <dt>Cost per {{ distUnit === 'miles' ? 'mile' : 'km' }}</dt>
            <dd class="tabular">{{ spend.costPerKm !== null ? settings.fmtCostPerDist(spend.costPerKm) : '—' }}</dd>
          </div>
          <div>
            <dt>Avg distance / fill</dt>
            <dd class="tabular">
              {{ eff.avgDistanceBetweenFills !== null ? `${settings.fmtDist(eff.avgDistanceBetweenFills, 0)} ${distUnit}` : '—' }}
            </dd>
          </div>
          <div>
            <dt>Avg days between fills</dt>
            <dd class="tabular">
              {{ eff.avgIntervalDays !== null ? formatDurationDays(eff.avgIntervalDays, false) : '—' }}
            </dd>
          </div>
          <div>
            <dt>Tracking span</dt>
            <dd class="tabular">
              {{ eff.totalDaysSpan > 0 ? formatDurationDays(eff.totalDaysSpan, false) : '—' }}
            </dd>
          </div>
        </dl>

        <div class="panel chart-box">
          <EfficiencyLineChart :legs="eff.validLegs" :max-points="18" />
        </div>
      </section>

      <!-- 4. Station Analysis -->
      <section class="insight-section">
        <div class="section-header">
          <h2 class="section-title">Station breakdown</h2>
          <span class="section-meta">{{ stations.length }} {{ stations.length === 1 ? 'station' : 'stations' }}</span>
        </div>

        <p v-if="stations.length === 0" class="empty-inline">
          No station names recorded in this period. Add station names under optional details when logging fill-ups to compare prices and spend.
        </p>

        <div v-else class="station-table-wrap">
          <table class="station-table">
            <thead>
              <tr>
                <th>Station</th>
                <th class="num">Visits</th>
                <th class="num">Avg price/{{ volUnit }}</th>
                <th class="num">Volume</th>
                <th class="num">Total spend</th>
                <th class="num">Share</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="st in stations" :key="st.name">
                <td class="st-name">{{ st.name }}</td>
                <td class="num tabular">{{ st.count }}</td>
                <td class="num tabular">{{ settings.fmtPrice(st.avgPricePerLiter) }}</td>
                <td class="num tabular muted">{{ settings.fmtVol(st.totalVolume, 1) }} {{ volUnit }}</td>
                <td class="num tabular strong">{{ settings.fmtMoney(st.totalCost) }}</td>
                <td class="num tabular muted">{{ st.sharePercent.toFixed(0) }}%</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </section>
</template>

<style scoped>
.insights-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-8);
}

.insights-view .page-header {
  margin-bottom: 0;
}

.insight-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding-bottom: var(--space-6);
  border-bottom: 1px solid var(--border-subtle);
}

.insight-section:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}

.metric-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
}

@media (min-width: 680px) {
  .metric-row {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--space-4);
  }
}

.metric-row > div {
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: var(--space-4);
  box-shadow: var(--shadow-sm);
}

.secondary-metrics {
  padding-top: 0;
  border-top: 0;
}

.metric-row dt {
  font-size: 0.7rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-muted);
  margin-bottom: 4px;
}

.metric-row dd {
  font-size: var(--text-lg);
  font-weight: 750;
  letter-spacing: -0.025em;
  color: var(--text);
}

.metric-row dd.is-emerald {
  color: var(--primary);
}

.metric-row dd.is-warn {
  color: var(--warning);
}

.metric-row dd.is-muted {
  color: var(--text-muted);
}

.metric-sub {
  display: block;
  font-size: 0.7rem;
  color: var(--text-muted);
  margin-top: 2px;
}

.chart-box {
  padding: var(--space-5);
}

.empty-inline {
  font-size: var(--text-sm);
  color: var(--text-muted);
  padding: var(--space-5);
  border: 1px dashed var(--border);
  border-radius: var(--radius-sm);
}

.station-table-wrap {
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  overflow-x: auto;
  box-shadow: var(--shadow-sm);
}

.station-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--text-sm);
}

.station-table th {
  text-align: left;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-muted);
  background-color: var(--surface-elevated);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--border);
  white-space: nowrap;
}

.station-table th.num,
.station-table td.num {
  text-align: right;
}

.station-table td {
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--border-subtle);
  white-space: nowrap;
}

.station-table tbody tr:last-child td {
  border-bottom: 0;
}

.st-name {
  font-weight: 600;
  color: var(--text);
}

.muted {
  color: var(--text-secondary);
}

.strong {
  font-weight: 700;
  color: var(--text);
}
</style>
