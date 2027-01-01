<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  ArrowRight,
  ChevronRight,
  Droplet,
  Fuel,
  Gauge,
  Plus,
  Route,
  TrendingDown,
  TrendingUp,
  Wallet
} from 'lucide-vue-next'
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

const vehicleLabel = computed(() => {
  const v = settings.vehicle
  if (v.nickname.trim()) return v.nickname.trim()
  if (v.makeModel.trim()) return v.makeModel.trim()
  return 'Fuel logbook'
})

const costUnitLabel = computed(() => (settings.prefs.distanceUnit === 'miles' ? 'mi' : 'km'))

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
        <div class="page-eyebrow">{{ vehicleLabel }}</div>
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
      </div>
    </header>

    <EmptyState
      v-if="fuel.records.length === 0"
      title="Your fuel journal is empty"
      description="Record your first fill-up to track spending, fuel prices, and full-to-full mileage offline."
    >
      <template #actions>
        <router-link to="/add" class="btn btn-primary btn-lg">
          <Plus :size="18" />
          <span>Log first fill-up</span>
        </router-link>
        <button type="button" class="btn btn-secondary btn-lg" @click="onLoadDemo">
          Load sample data (4 fills)
        </button>
      </template>
    </EmptyState>

    <template v-else>
      <!-- Hero Spending Card (Visual Focal Point — Prägnanz + Fitts's Law) -->
      <div class="hero-card">
        <div class="hero-top">
          <div class="hero-main">
            <span class="hero-label">Total spent · {{ bounds.label }}</span>
            <div class="hero-amount tabular">{{ settings.fmtMoney(summary.totalCost) }}</div>
            <div class="hero-meta">
              <span class="pill-count tabular">
                {{ summary.count }} {{ summary.count === 1 ? 'fill-up' : 'fill-ups' }}
              </span>
              <span
                v-if="comparison"
                class="delta-pill tabular"
                :class="comparison.diffAmount > 0 ? 'is-up' : 'is-down'"
              >
                <TrendingUp v-if="comparison.diffAmount > 0" :size="13" />
                <TrendingDown v-else :size="13" />
                {{ comparison.diffAmount >= 0 ? '+' : '' }}{{ comparison.diffPercent.toFixed(0) }}% vs prev ({{ settings.fmtMoney(comparison.previousCost) }})
              </span>
              <span v-else-if="period !== 'all'" class="hero-muted">
                No prior period to compare
              </span>
            </div>
          </div>

          <router-link to="/add" class="btn btn-primary btn-lg hero-cta">
            <Plus :size="18" :stroke-width="2.5" />
            <span>Log fill-up</span>
          </router-link>
        </div>
      </div>

      <!-- 4 Core Metric Tiles (Miller's Law: tight chunk of 4) -->
      <div class="metric-grid">
        <div class="metric-tile">
          <span class="metric-icon is-neutral" aria-hidden="true"><Route :size="16" /></span>
          <div class="metric-copy">
            <span class="metric-lbl">Distance</span>
            <span class="metric-val tabular">
              {{ summary.totalDistance > 0 ? settings.fmtDist(summary.totalDistance, 0) : '—' }}
              <small v-if="summary.totalDistance > 0">{{ settings.prefs.distanceUnit }}</small>
            </span>
          </div>
        </div>

        <div class="metric-tile">
          <span class="metric-icon is-neutral" aria-hidden="true"><Droplet :size="16" /></span>
          <div class="metric-copy">
            <span class="metric-lbl">Fuel bought</span>
            <span class="metric-val tabular">
              {{ settings.fmtVol(summary.totalVolume, 1) }}
              <small>{{ settings.prefs.volumeUnit }}</small>
            </span>
          </div>
        </div>

        <div class="metric-tile is-accent-tile">
          <span class="metric-icon is-cyan" aria-hidden="true"><Gauge :size="16" /></span>
          <div class="metric-copy">
            <span class="metric-lbl">Avg efficiency</span>
            <span class="metric-val tabular is-cyan-text">
              {{ displayAvgEfficiency }}
              <small v-if="displayAvgEfficiency !== '—'">{{ settings.prefs.efficiencyFormat }}</small>
            </span>
          </div>
        </div>

        <div class="metric-tile">
          <span class="metric-icon is-emerald" aria-hidden="true"><Wallet :size="16" /></span>
          <div class="metric-copy">
            <span class="metric-lbl">Cost / {{ costUnitLabel }}</span>
            <span class="metric-val tabular">
              {{ summary.costPerKm !== null ? settings.fmtCostPerDist(summary.costPerKm) : '—' }}
            </span>
          </div>
        </div>
      </div>

      <p v-if="periodRecords.length === 0" class="period-note">
        No fill-ups logged during {{ bounds.label.toLowerCase() }}. Try selecting a wider range above.
      </p>

      <!-- Charts Grid -->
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

      <!-- Recent Activity & Frequent Stations -->
      <div class="bottom-grid" :class="{ 'is-single': stations.length === 0 }">
        <section class="panel list-panel">
          <div class="section-header">
            <h2 class="section-title">Recent fill-ups</h2>
            <router-link to="/records" class="btn-link">
              <span>View all ({{ fuel.records.length }})</span>
              <ArrowRight :size="13" />
            </router-link>
          </div>

          <ul class="ledger-list">
            <li v-for="rec in recentActivity" :key="rec.id">
              <button type="button" class="ledger-row" @click="ui.openDetailModal(rec.id)">
                <span
                  class="tank-dot"
                  :class="rec.isFullTank ? 'is-full' : 'is-partial'"
                  :title="rec.isFullTank ? 'Full tank' : 'Partial fill'"
                  aria-hidden="true"
                >
                  <Fuel :size="14" />
                </span>
                <div class="ledger-main">
                  <div class="ledger-title-row">
                    <span class="ledger-station">{{ rec.station || 'Fuel fill-up' }}</span>
                    <span class="ledger-amount tabular">{{ settings.fmtMoney(rec.totalCost) }}</span>
                  </div>
                  <div class="ledger-sub-row tabular">
                    <span>
                      {{ formatShortDate(rec.date) }} · {{ settings.fmtVol(rec.volume, 1) }} {{ settings.prefs.volumeUnit }}
                      <template v-if="!rec.isFullTank"> · Partial</template>
                    </span>
                    <span>{{ settings.fmtPrice(rec.unitPrice) }}/{{ settings.prefs.volumeUnit }}</span>
                  </div>
                </div>
                <ChevronRight :size="15" class="row-arrow" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </section>

        <section v-if="stations.length > 0" class="panel list-panel">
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
                  <div class="station-bar-fill" :style="{ width: `${Math.max(6, st.sharePercent)}%` }" />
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
  gap: var(--space-5);
}

.dashboard-view .page-header {
  margin-bottom: 0;
  padding-bottom: 0;
}

.header-controls {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  flex-wrap: wrap;
}

/* Hero Card */
.hero-card {
  position: relative;
  padding: var(--space-6);
  border-radius: var(--radius-xl);
  background-color: var(--surface);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-md);
}

.hero-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-5);
  flex-wrap: wrap;
}

.hero-label {
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-secondary);
}

.hero-amount {
  font-size: clamp(2.25rem, 6vw, 3.25rem);
  font-weight: 800;
  letter-spacing: -0.04em;
  line-height: 1.05;
  color: var(--text);
  margin: var(--space-2) 0 var(--space-3);
}

.hero-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.pill-count {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 10px;
  border-radius: var(--radius-full);
  background-color: var(--bg);
  border: 1px solid var(--border);
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--text-secondary);
}

.delta-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 10px;
  border-radius: var(--radius-full);
  font-size: var(--text-xs);
  font-weight: 600;
}

.delta-pill.is-up {
  background-color: var(--warning-soft);
  color: var(--warning);
}

.delta-pill.is-down {
  background-color: var(--primary-soft);
  color: var(--primary-bright);
}

.hero-muted {
  font-size: var(--text-xs);
  color: var(--text-muted);
}

.hero-cta {
  width: 100%;
}

@media (min-width: 640px) {
  .hero-cta {
    width: auto;
  }
}

/* 4 Metric Tiles */
.metric-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
}

@media (min-width: 840px) {
  .metric-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--space-4);
  }
}

.metric-tile {
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: var(--space-4);
  display: flex;
  align-items: center;
  gap: var(--space-3);
  box-shadow: var(--shadow-sm);
}

.metric-tile.is-accent-tile {
  background-color: var(--surface);
  border-color: var(--border);
}

.metric-icon {
  width: 38px;
  height: 38px;
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.metric-icon.is-neutral {
  background-color: var(--surface-elevated);
  color: var(--text-secondary);
}

.metric-icon.is-cyan {
  background-color: var(--accent-soft);
  color: var(--accent);
}

.metric-icon.is-emerald {
  background-color: var(--primary-soft);
  color: var(--primary-bright);
}

.metric-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.metric-lbl {
  font-size: 0.72rem;
  font-weight: 500;
  color: var(--text-muted);
}

.metric-val {
  font-size: 1.18rem;
  font-weight: 750;
  letter-spacing: -0.02em;
  color: var(--text);
  line-height: 1.2;
}

.metric-val.is-cyan-text {
  color: var(--accent);
}

.metric-val small {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--text-secondary);
  margin-left: 2px;
}

.period-note {
  font-size: var(--text-sm);
  color: var(--text-muted);
  padding: var(--space-3) var(--space-4);
  background-color: var(--surface);
  border: 1px dashed var(--border);
  border-radius: var(--radius-md);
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
  gap: var(--space-4);
}

@media (min-width: 960px) {
  .bottom-grid:not(.is-single) {
    grid-template-columns: 1.45fr 1fr;
    gap: var(--space-5);
  }
}

.list-panel {
  padding: var(--space-5);
}

.ledger-list,
.station-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ledger-row {
  width: 100%;
  background-color: var(--bg);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: 12px 14px;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  text-align: left;
  cursor: pointer;
  transition: background-color var(--dur-fast), border-color var(--dur-fast), transform var(--dur-fast);
}

.ledger-row:hover {
  background-color: var(--surface-elevated);
  border-color: var(--border);
}

.ledger-row:active {
  transform: scale(0.995);
}

.tank-dot {
  width: 34px;
  height: 34px;
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.tank-dot.is-full {
  background-color: var(--primary-soft);
  color: var(--primary-bright);
}

.tank-dot.is-partial {
  background-color: var(--warning-soft);
  color: var(--warning);
}

.ledger-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ledger-title-row,
.ledger-sub-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--space-3);
}

.ledger-station {
  font-size: var(--text-sm);
  font-weight: 650;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ledger-amount {
  font-size: var(--text-sm);
  font-weight: 750;
  color: var(--text);
  flex-shrink: 0;
}

.ledger-sub-row {
  font-size: var(--text-xs);
  color: var(--text-muted);
}

.row-arrow {
  color: var(--text-muted);
  flex-shrink: 0;
}

.station-row {
  width: 100%;
  background-color: var(--bg);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--dur-fast), border-color var(--dur-fast);
}

.station-row:hover {
  background-color: var(--surface-elevated);
  border-color: var(--border);
}

.station-top {
  display: flex;
  justify-content: space-between;
  gap: var(--space-3);
  font-size: var(--text-sm);
}

.station-name {
  font-weight: 650;
  color: var(--text);
}

.station-cost {
  font-weight: 700;
  color: var(--text);
}

.station-bar {
  height: 6px;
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
