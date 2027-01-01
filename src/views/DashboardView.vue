<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowRight, Plus, TrendingDown, TrendingUp } from 'lucide-vue-next'
import { useFuelStore } from '../stores/fuel.js'
import { useSettingsStore } from '../stores/settings.js'
import { useUiStore } from '../stores/ui.js'
import {
  filterRecordsByDateBounds,
  getEfficiencySummary,
  getMonthlySpending,
  getPeriodBounds,
  getPeriodComparison,
  getStationStats,
  summarizePeriod
} from '../services/calculator.js'
import { formatEfficiencyNumber, formatShortDate } from '../services/units.js'
import SpendingBarChart from '../components/SpendingBarChart.vue'
import EfficiencyLineChart from '../components/EfficiencyLineChart.vue'
import EmptyState from '../components/EmptyState.vue'

const router = useRouter()
const fuel = useFuelStore()
const settings = useSettingsStore()
const ui = useUiStore()

const period = ref('all')
const periodOptions = [
  { key: 'month', label: 'Month' },
  { key: '30d', label: '30d' },
  { key: '6m', label: '6m' },
  { key: 'year', label: 'Year' },
  { key: 'all', label: 'All' }
]

const bounds = computed(() => getPeriodBounds(period.value))

const periodRecords = computed(() => {
  if (period.value === 'all') return fuel.calculatedRecords
  return filterRecordsByDateBounds(fuel.calculatedRecords, bounds.value.startDate, bounds.value.endDate)
})

const summary = computed(() => summarizePeriod(periodRecords.value))
const comparison = computed(() => getPeriodComparison(fuel.calculatedRecords, period.value))
const efficiency = computed(() => getEfficiencySummary(periodRecords.value, settings.prefs.efficiencyFormat))
const monthlySpending = computed(() => getMonthlySpending(fuel.calculatedRecords, 6))
const recentActivity = computed(() => fuel.calculatedRecords.slice(-5).reverse())
const stations = computed(() => {
  const taggedCount = periodRecords.value.filter((r) => r.station.trim()).length
  if (taggedCount < 2) return []
  return getStationStats(periodRecords.value).slice(0, 4)
})

const displayAvgEfficiency = computed(() => {
  const base = efficiency.value.overallKmL ?? efficiency.value.avgKmL
  const formatted = formatEfficiencyNumber(base, settings.prefs.efficiencyFormat)
  return formatted ? `${formatted}` : '—'
})

async function onLoadDemo() {
  await fuel.loadDemoData()
  ui.showToast('Loaded 4 sample fill-ups.', 'success')
}

function openStation(name) {
  fuel.clearFilters()
  fuel.filters.search = name
  router.push('/records')
}
</script>

<template>
  <section class="dashboard-view">
    <header class="page-header">
      <div>
        <div class="page-eyebrow">Fuel logbook</div>
        <h1 class="page-title">Dashboard</h1>
      </div>
      <div class="header-controls">
        <div class="segmented" role="group" aria-label="Dashboard period">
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
        <router-link to="/add" class="btn btn-primary desktop-cta">
          <Plus :size="16" :stroke-width="2.4" />
          <span>Add fill-up</span>
        </router-link>
      </div>
    </header>

    <EmptyState
      v-if="fuel.records.length === 0"
      title="Your fuel journal is empty"
      description="Record your first fill-up to track spending, fuel prices, and full-to-full mileage offline."
    >
      <template #actions>
        <router-link to="/add" class="btn btn-primary">
          <Plus :size="16" />
          <span>Log first fill-up</span>
        </router-link>
        <button type="button" class="btn btn-secondary" @click="onLoadDemo">
          Load sample data (4 fills)
        </button>
      </template>
    </EmptyState>

    <template v-else>
      <!-- Primary Editorial Spending Band -->
      <div class="hero-band">
        <div class="hero-main">
          <div class="hero-label">Total fuel spending · {{ bounds.label }}</div>
          <div class="hero-amount tabular">{{ settings.fmtMoney(summary.totalCost) }}</div>
          <div class="hero-meta">
            <span class="tabular">
              {{ summary.count }} {{ summary.count === 1 ? 'fill-up' : 'fill-ups' }}
            </span>
            <template v-if="comparison">
              <span class="meta-sep">·</span>
              <span
                class="delta-inline tabular"
                :class="comparison.diffAmount > 0 ? 'is-up' : 'is-down'"
              >
                <TrendingUp v-if="comparison.diffAmount > 0" :size="13" />
                <TrendingDown v-else :size="13" />
                {{ comparison.diffAmount >= 0 ? '+' : '' }}{{ comparison.diffPercent.toFixed(0) }}%
                vs previous period ({{ settings.fmtMoney(comparison.previousCost) }})
              </span>
            </template>
            <template v-else-if="period !== 'all'">
              <span class="meta-sep">·</span>
              <span class="muted">No prior period data to compare</span>
            </template>
          </div>
        </div>

        <dl class="hero-metrics">
          <div class="metric-cell">
            <dt>Distance</dt>
            <dd class="tabular">
              {{ summary.totalDistance > 0 ? settings.fmtDist(summary.totalDistance, 0) : '—' }}
              <span v-if="summary.totalDistance > 0" class="unit">{{ settings.prefs.distanceUnit }}</span>
            </dd>
          </div>
          <div class="metric-cell">
            <dt>Fuel purchased</dt>
            <dd class="tabular">
              {{ settings.fmtVol(summary.totalVolume, 1) }}
              <span class="unit">{{ settings.prefs.volumeUnit }}</span>
            </dd>
          </div>
          <div class="metric-cell">
            <dt>Avg efficiency</dt>
            <dd class="tabular is-accent">
              {{ displayAvgEfficiency }}
              <span v-if="displayAvgEfficiency !== '—'" class="unit">{{ settings.prefs.efficiencyFormat }}</span>
            </dd>
          </div>
          <div class="metric-cell">
            <dt>Cost / {{ settings.prefs.distanceUnit === 'miles' ? 'mi' : 'km' }}</dt>
            <dd class="tabular">
              {{ summary.costPerKm !== null ? settings.fmtCostPerDist(summary.costPerKm) : '—' }}
            </dd>
          </div>
        </dl>
      </div>

      <p v-if="periodRecords.length === 0" class="period-note">
        No fill-ups logged during {{ bounds.label.toLowerCase() }}. Try a wider range above.
      </p>

      <!-- Charts Row -->
      <div class="charts-row">
        <div class="panel chart-panel">
          <div class="section-header">
            <h2 class="section-title">Monthly spending</h2>
            <span class="section-meta">Last 6 months</span>
          </div>
          <SpendingBarChart :data="monthlySpending" />
        </div>

        <div class="panel chart-panel">
          <div class="section-header">
            <h2 class="section-title">Efficiency trend</h2>
            <span class="section-meta">
              {{ efficiency.validLegCount }} full-to-full {{ efficiency.validLegCount === 1 ? 'leg' : 'legs' }}
              <template v-if="efficiency.partialCount > 0">
                · {{ efficiency.partialCount }} partial merged
              </template>
            </span>
          </div>
          <EfficiencyLineChart :legs="efficiency.validLegs" />
        </div>
      </div>

      <!-- Recent Activity & Stations -->
      <div class="bottom-grid" :class="{ 'is-single': stations.length === 0 }">
        <section class="ledger-section">
          <div class="section-header">
            <h2 class="section-title">Recent fill-ups</h2>
            <router-link to="/records" class="btn-link">
              <span>All records ({{ fuel.records.length }})</span>
              <ArrowRight :size="13" />
            </router-link>
          </div>

          <ul class="ledger-list">
            <li v-for="rec in recentActivity" :key="rec.id">
              <button type="button" class="ledger-row" @click="ui.openDetailModal(rec.id)">
                <div class="ledger-left">
                  <span class="ledger-date tabular">{{ formatShortDate(rec.date) }}</span>
                  <div class="ledger-desc">
                    <span class="ledger-station">{{ rec.station || 'Fuel fill-up' }}</span>
                    <span class="ledger-sub tabular">
                      {{ settings.fmtVol(rec.volume, 2) }} {{ settings.prefs.volumeUnit }}
                      · {{ settings.fmtDist(rec.odometer, 0) }} {{ settings.prefs.distanceUnit }}
                      <template v-if="!rec.isFullTank"> · Partial</template>
                    </span>
                  </div>
                </div>
                <div class="ledger-right">
                  <span class="ledger-amount tabular">{{ settings.fmtMoney(rec.totalCost) }}</span>
                  <span class="ledger-price tabular">
                    {{ settings.fmtPrice(rec.unitPrice) }}/{{ settings.prefs.volumeUnit }}
                  </span>
                </div>
              </button>
            </li>
          </ul>
        </section>

        <section v-if="stations.length > 0" class="stations-section">
          <div class="section-header">
            <h2 class="section-title">Frequent stations</h2>
            <router-link to="/insights" class="btn-link">
              <span>Analyze</span>
              <ArrowRight :size="13" />
            </router-link>
          </div>

          <ul class="station-list">
            <li v-for="st in stations" :key="st.name">
              <button type="button" class="station-row" @click="openStation(st.name)">
                <div class="station-top">
                  <span class="station-name">{{ st.name }}</span>
                  <span class="station-cost tabular">{{ settings.fmtMoney(st.totalCost) }}</span>
                </div>
                <div class="station-bar">
                  <div class="station-bar-fill" :style="{ width: `${Math.max(4, st.sharePercent)}%` }" />
                </div>
                <div class="station-meta tabular">
                  <span>{{ st.count }} {{ st.count === 1 ? 'visit' : 'visits' }} · {{ st.sharePercent.toFixed(0) }}%</span>
                  <span>Avg {{ settings.fmtPrice(st.avgPricePerLiter) }}/{{ settings.prefs.volumeUnit }}</span>
                </div>
              </button>
            </li>
          </ul>
        </section>
      </div>
    </template>
  </section>
</template>

<style scoped>
.dashboard-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
}

.dashboard-view .page-header {
  margin-bottom: 0;
}

.header-controls {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  flex-wrap: wrap;
}

.desktop-cta {
  display: none;
}

@media (min-width: 840px) {
  .desktop-cta {
    display: inline-flex;
  }
}

/* Editorial Hero Spending Band */
.hero-band {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
  padding-bottom: var(--space-6);
  border-bottom: 1px solid var(--border-subtle);
}

.hero-label {
  font-size: var(--text-xs);
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-secondary);
}

.hero-amount {
  font-size: clamp(2.1rem, 5vw, 3rem);
  font-weight: 700;
  letter-spacing: -0.035em;
  line-height: 1.08;
  color: var(--text);
  margin: var(--space-2) 0;
}

.hero-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: var(--text-xs);
  color: var(--text-secondary);
}

.meta-sep {
  color: var(--text-muted);
}

.muted {
  color: var(--text-muted);
}

.delta-inline {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-weight: 600;
}

.delta-inline.is-up {
  color: var(--warning);
}

.delta-inline.is-down {
  color: var(--primary);
}

.hero-metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-4) var(--space-6);
  padding-top: var(--space-4);
  border-top: 1px solid var(--border-subtle);
}

@media (min-width: 680px) {
  .hero-metrics {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.metric-cell dt {
  font-size: 0.72rem;
  font-weight: 500;
  color: var(--text-muted);
  margin-bottom: 4px;
}

.metric-cell dd {
  font-size: var(--text-lg);
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--text);
}

.metric-cell dd.is-accent {
  color: var(--primary);
}

.metric-cell .unit {
  font-size: var(--text-xs);
  font-weight: 500;
  color: var(--text-secondary);
  margin-left: 2px;
}

.period-note {
  font-size: var(--text-sm);
  color: var(--text-muted);
  padding: var(--space-3) var(--space-4);
  border: 1px dashed var(--border);
  border-radius: var(--radius-sm);
}

/* Charts */
.charts-row {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-4);
}

@media (min-width: 960px) {
  .charts-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-5);
  }
}

.chart-panel {
  padding: var(--space-5);
}

/* Bottom Split */
.bottom-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-6);
}

@media (min-width: 960px) {
  .bottom-grid:not(.is-single) {
    grid-template-columns: 1.45fr 1fr;
    gap: var(--space-8);
  }
}

.ledger-list,
.station-list {
  list-style: none;
  border-top: 1px solid var(--border-subtle);
}

.ledger-row {
  width: 100%;
  background: none;
  border: 0;
  border-bottom: 1px solid var(--border-subtle);
  padding: var(--space-3) var(--space-2);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  text-align: left;
  cursor: pointer;
  transition: background-color var(--dur-fast);
}

.ledger-row:hover {
  background-color: var(--surface);
}

.ledger-left {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  min-width: 0;
}

.ledger-date {
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--text-muted);
  width: 52px;
  flex-shrink: 0;
}

.ledger-desc {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.ledger-station {
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ledger-sub {
  font-size: var(--text-xs);
  color: var(--text-secondary);
}

.ledger-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  flex-shrink: 0;
}

.ledger-amount {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--text);
}

.ledger-price {
  font-size: 0.72rem;
  color: var(--text-muted);
}

.station-row {
  width: 100%;
  background: none;
  border: 0;
  border-bottom: 1px solid var(--border-subtle);
  padding: var(--space-3) var(--space-2);
  display: flex;
  flex-direction: column;
  gap: 6px;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--dur-fast);
}

.station-row:hover {
  background-color: var(--surface);
}

.station-top {
  display: flex;
  justify-content: space-between;
  gap: var(--space-3);
  font-size: var(--text-sm);
}

.station-name {
  font-weight: 600;
  color: var(--text);
}

.station-cost {
  font-weight: 600;
  color: var(--text);
}

.station-bar {
  height: 4px;
  border-radius: var(--radius-full);
  background-color: var(--surface-elevated);
  overflow: hidden;
}

.station-bar-fill {
  height: 100%;
  background-color: var(--primary);
  border-radius: var(--radius-full);
}

.station-meta {
  display: flex;
  justify-content: space-between;
  font-size: 0.72rem;
  color: var(--text-muted);
}
</style>
