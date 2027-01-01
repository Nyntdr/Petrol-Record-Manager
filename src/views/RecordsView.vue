<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowDownUp, LayoutGrid, List, Pencil, Plus, Search, Trash2, X } from 'lucide-vue-next'
import { useFuelStore } from '../stores/fuel.js'
import { useSettingsStore } from '../stores/settings.js'
import { useUiStore } from '../stores/ui.js'
import {
  formatDateDisplay,
  formatDurationDays,
  formatEfficiencyNumber,
  formatEfficiencyValue,
  formatShortDate,
  toLocalDateKey
} from '../services/units.js'
import EmptyState from '../components/EmptyState.vue'

const router = useRouter()
const fuel = useFuelStore()
const settings = useSettingsStore()
const ui = useUiStore()

const PER_PAGE = 24
const currentPage = ref(1)
const activePreset = ref('')

const filteredRecords = computed(() => {
  const term = fuel.filters.search.trim().toLowerCase()
  const { startDate, endDate, tankType } = fuel.filters

  return fuel.calculatedRecords.filter((rec) => {
    if (term) {
      const hay = `${rec.station} ${rec.notes} ${rec.fuelType}`.toLowerCase()
      if (!hay.includes(term)) return false
    }
    const day = String(rec.date || '').split('T')[0]
    if (startDate && day < startDate) return false
    if (endDate && day > endDate) return false
    if (tankType === 'full' && !rec.isFullTank) return false
    if (tankType === 'partial' && rec.isFullTank) return false
    return true
  })
})

const displayList = computed(() =>
  fuel.filters.sort === 'asc'
    ? filteredRecords.value.slice()
    : filteredRecords.value.slice().reverse()
)

const totalPages = computed(() => Math.max(1, Math.ceil(displayList.value.length / PER_PAGE)))

const pageRecords = computed(() => {
  const start = (currentPage.value - 1) * PER_PAGE
  return displayList.value.slice(start, start + PER_PAGE)
})

const isFiltered = computed(() =>
  Boolean(fuel.filters.search || fuel.filters.startDate || fuel.filters.endDate || fuel.filters.tankType !== 'all')
)

const summary = computed(() => {
  const list = filteredRecords.value
  const totalCost = list.reduce((s, r) => s + r.totalCost, 0)
  const totalVol = list.reduce((s, r) => s + r.volume, 0)
  const totalDist = list.reduce((s, r) => s + (r.deltaOdo > 0 ? r.deltaOdo : 0), 0)
  const validLegs = list.filter((r) => r.efficiencyKmL !== null && !r.isImplausible)
  const avgKmL = validLegs.length > 0
    ? validLegs.reduce((s, r) => s + r.efficiencyKmL, 0) / validLegs.length
    : null
  const avgEff = formatEfficiencyNumber(avgKmL, settings.prefs.efficiencyFormat)
  return {
    totalCost,
    totalVol,
    totalDist,
    avgEffText: avgEff ? `${avgEff} ${settings.prefs.efficiencyFormat}` : '—'
  }
})

watch(
  () => [fuel.filters.search, fuel.filters.startDate, fuel.filters.endDate, fuel.filters.tankType, fuel.filters.sort],
  () => {
    currentPage.value = 1
  }
)

watch(totalPages, (pages) => {
  if (currentPage.value > pages) currentPage.value = pages
})

function applyDatePreset(preset) {
  if (activePreset.value === preset) {
    activePreset.value = ''
    fuel.filters.startDate = ''
    fuel.filters.endDate = ''
    return
  }
  activePreset.value = preset
  const now = new Date()
  let start = new Date(now)
  if (preset === 'month') start = new Date(now.getFullYear(), now.getMonth(), 1)
  else if (preset === '30d') start.setDate(now.getDate() - 29)
  else if (preset === 'year') start = new Date(now.getFullYear(), 0, 1)
  fuel.filters.startDate = toLocalDateKey(start)
  fuel.filters.endDate = toLocalDateKey(now)
}

function clearDatesPreset() {
  activePreset.value = ''
}

function resetAllFilters() {
  activePreset.value = ''
  fuel.clearFilters()
}

function toggleSort() {
  fuel.filters.sort = fuel.filters.sort === 'desc' ? 'asc' : 'desc'
}

function effBadge(rec) {
  const eff = formatEfficiencyValue(rec, settings.prefs.efficiencyFormat)
  let cls = 'badge-emerald'
  if (eff.isWarning || eff.isImplausible) cls = 'badge-amber'
  else if (eff.isPartial || eff.isBaseline) cls = 'badge-muted'
  return { text: eff.text, cls }
}

function promptDelete(rec) {
  ui.openConfirm({
    title: 'Delete fill-up record?',
    message: `Remove the ${settings.fmtMoney(rec.totalCost)} fill-up on ${formatDateDisplay(rec.date)}? This cannot be undone.`,
    confirmLabel: 'Delete record',
    tone: 'danger',
    onConfirm: async () => {
      await fuel.removeRecord(rec.id)
      ui.showToast('Record deleted.', 'info')
    }
  })
}

function goPage(page) {
  if (page < 1 || page > totalPages.value) return
  currentPage.value = page
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
</script>

<template>
  <section class="records-view">
    <header class="page-header">
      <div>
        <div class="page-eyebrow">Chronological logbook</div>
        <h1 class="page-title">Records</h1>
      </div>
      <div class="segmented" role="group" aria-label="View layout">
        <button
          type="button"
          class="segmented-btn icon-seg"
          :class="{ 'is-active': settings.recordsViewMode === 'cards' }"
          aria-label="Cards view"
          @click="settings.setRecordsViewMode('cards')"
        >
          <LayoutGrid :size="14" />
          <span>Cards</span>
        </button>
        <button
          type="button"
          class="segmented-btn icon-seg"
          :class="{ 'is-active': settings.recordsViewMode === 'table' }"
          aria-label="Table view"
          @click="settings.setRecordsViewMode('table')"
        >
          <List :size="14" />
          <span>Table</span>
        </button>
      </div>
    </header>

    <EmptyState
      v-if="fuel.records.length === 0"
      title="No records yet"
      description="Start logging your fill-ups to build a searchable, offline fuel history."
    >
      <template #actions>
        <router-link to="/add" class="btn btn-primary">
          <Plus :size="16" />
          <span>Add fill-up</span>
        </router-link>
      </template>
    </EmptyState>

    <template v-else>
      <!-- Filter Toolbar -->
      <div class="filter-toolbar">
        <div class="search-row">
          <div class="input-wrap search-field">
            <Search :size="15" class="search-icon" />
            <input
              id="records-search-input"
              v-model="fuel.filters.search"
              type="text"
              class="input search-input"
              placeholder="Search station, fuel type, notes…"
              aria-label="Search records"
            />
            <button
              v-if="fuel.filters.search"
              type="button"
              class="search-clear"
              aria-label="Clear search"
              @click="fuel.filters.search = ''"
            >
              <X :size="14" />
            </button>
          </div>

          <div class="date-inputs">
            <label class="date-field">
              <span>From</span>
              <input v-model="fuel.filters.startDate" type="date" class="input date-input" @change="clearDatesPreset" />
            </label>
            <label class="date-field">
              <span>To</span>
              <input v-model="fuel.filters.endDate" type="date" class="input date-input" @change="clearDatesPreset" />
            </label>
          </div>
        </div>

        <div class="chip-toolbar">
          <div class="chip-group" role="group" aria-label="Tank type filter">
            <button
              v-for="t in [{ k: 'all', l: 'All' }, { k: 'full', l: 'Full tank' }, { k: 'partial', l: 'Partial' }]"
              :key="t.k"
              type="button"
              class="chip"
              :class="{ 'is-active': fuel.filters.tankType === t.k }"
              @click="fuel.filters.tankType = t.k"
            >
              {{ t.l }}
            </button>
          </div>

          <div class="chip-group" role="group" aria-label="Date presets">
            <button
              v-for="p in [{ k: 'month', l: 'This Month' }, { k: '30d', l: 'Last 30 Days' }, { k: 'year', l: 'This Year' }]"
              :key="p.k"
              type="button"
              class="chip"
              :class="{ 'is-active': activePreset === p.k }"
              @click="applyDatePreset(p.k)"
            >
              {{ p.l }}
            </button>
          </div>

          <button type="button" class="chip sort-chip" @click="toggleSort">
            <ArrowDownUp :size="12" />
            <span>{{ fuel.filters.sort === 'desc' ? 'Newest' : 'Oldest' }}</span>
          </button>
        </div>

        <div class="filter-status">
          <span class="tabular">
            Showing {{ pageRecords.length }} of {{ displayList.length }}
            <template v-if="isFiltered"> (filtered from {{ fuel.records.length }})</template>
            <template v-else> records</template>
          </span>
          <button v-if="isFiltered" type="button" class="btn-link" @click="resetAllFilters">
            Clear filters
          </button>
        </div>
      </div>

      <EmptyState
        v-if="displayList.length === 0"
        title="No matching fill-ups"
        description="Adjust or clear your search and date filters."
      >
        <template #actions>
          <button type="button" class="btn btn-secondary" @click="resetAllFilters">Reset filters</button>
        </template>
      </EmptyState>

      <template v-else>
        <!-- Filtered Summary Strip -->
        <dl class="summary-strip">
          <div>
            <dt>Spent</dt>
            <dd class="tabular">{{ settings.fmtMoney(summary.totalCost) }}</dd>
          </div>
          <div>
            <dt>Volume</dt>
            <dd class="tabular">{{ settings.fmtVol(summary.totalVol, 1) }} {{ settings.prefs.volumeUnit }}</dd>
          </div>
          <div>
            <dt>Distance</dt>
            <dd class="tabular">{{ settings.fmtDist(summary.totalDist, 0) }} {{ settings.prefs.distanceUnit }}</dd>
          </div>
          <div>
            <dt>Avg economy</dt>
            <dd class="tabular is-accent">{{ summary.avgEffText }}</dd>
          </div>
        </dl>

        <!-- Cards Layout -->
        <div v-if="settings.recordsViewMode === 'cards'" class="records-grid">
          <article
            v-for="rec in pageRecords"
            :key="rec.id"
            class="record-card"
            tabindex="0"
            @click="ui.openDetailModal(rec.id)"
            @keydown.enter="ui.openDetailModal(rec.id)"
          >
            <div class="card-top">
              <div>
                <div class="card-date tabular">{{ formatDateDisplay(rec.date) }}</div>
                <div class="card-station">
                  {{ rec.station || 'Fuel fill-up' }}
                  <span v-if="rec.daysSinceLast !== null" class="card-interval tabular">
                    · +{{ formatDurationDays(rec.daysSinceLast, true) }}
                  </span>
                </div>
              </div>
              <div class="card-cost tabular">{{ settings.fmtMoney(rec.totalCost) }}</div>
            </div>

            <div class="card-stats tabular">
              <div>
                <span class="lbl">Odometer</span>
                <span>{{ settings.fmtDist(rec.odometer, 0) }} {{ settings.prefs.distanceUnit }}</span>
              </div>
              <div>
                <span class="lbl">Trip</span>
                <span>{{ rec.deltaOdo > 0 ? `+${settings.fmtDist(rec.deltaOdo, 0)}` : '—' }}</span>
              </div>
              <div>
                <span class="lbl">Volume</span>
                <span>{{ settings.fmtVol(rec.volume, 2) }} {{ settings.prefs.volumeUnit }}</span>
              </div>
            </div>

            <div class="card-bottom">
              <div class="card-badges">
                <span class="badge" :class="effBadge(rec).cls">{{ effBadge(rec).text }}</span>
                <span class="unit-price tabular">{{ settings.fmtPrice(rec.unitPrice) }}/{{ settings.prefs.volumeUnit }}</span>
              </div>
              <div class="card-actions" @click.stop>
                <button
                  type="button"
                  class="btn-icon action-btn"
                  aria-label="Edit record"
                  @click="router.push(`/records/${rec.id}/edit`)"
                >
                  <Pencil :size="14" />
                </button>
                <button
                  type="button"
                  class="btn-icon action-btn is-danger"
                  aria-label="Delete record"
                  @click="promptDelete(rec)"
                >
                  <Trash2 :size="14" />
                </button>
              </div>
            </div>
            <p v-if="rec.notes" class="card-note">{{ rec.notes }}</p>
          </article>
        </div>

        <!-- Table Layout (switches to compact mobile rows below 720px) -->
        <div v-else class="logbook-table-wrap">
          <table class="logbook-table">
            <thead>
              <tr>
                <th>Date / Station</th>
                <th class="num">Odometer</th>
                <th class="num">Trip</th>
                <th class="num">Volume</th>
                <th class="num">Price/{{ settings.prefs.volumeUnit }}</th>
                <th class="num">Amount</th>
                <th>Economy</th>
                <th class="num">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="rec in pageRecords"
                :key="rec.id"
                class="logbook-row"
                @click="ui.openDetailModal(rec.id)"
              >
                <td>
                  <div class="td-date tabular">{{ formatShortDate(rec.date) }}</div>
                  <div class="td-station">{{ rec.station || '—' }}</div>
                </td>
                <td class="num tabular">{{ settings.fmtDist(rec.odometer, 0) }}</td>
                <td class="num tabular muted">
                  {{ rec.deltaOdo > 0 ? `+${settings.fmtDist(rec.deltaOdo, 0)}` : '—' }}
                </td>
                <td class="num tabular">{{ settings.fmtVol(rec.volume, 2) }}</td>
                <td class="num tabular muted">{{ settings.fmtPrice(rec.unitPrice) }}</td>
                <td class="num tabular strong">{{ settings.fmtMoney(rec.totalCost) }}</td>
                <td>
                  <span class="badge" :class="effBadge(rec).cls">{{ effBadge(rec).text }}</span>
                </td>
                <td class="num actions-cell" @click.stop>
                  <button
                    type="button"
                    class="btn-icon action-btn"
                    aria-label="Edit record"
                    @click="router.push(`/records/${rec.id}/edit`)"
                  >
                    <Pencil :size="13" />
                  </button>
                  <button
                    type="button"
                    class="btn-icon action-btn is-danger"
                    aria-label="Delete record"
                    @click="promptDelete(rec)"
                  >
                    <Trash2 :size="13" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>

          <!-- Mobile fallback inside table mode so small screens never wrestle a wide table -->
          <div class="mobile-table-list">
            <button
              v-for="rec in pageRecords"
              :key="rec.id"
              type="button"
              class="mobile-row"
              @click="ui.openDetailModal(rec.id)"
            >
              <div class="mobile-row-left">
                <span class="td-date tabular">{{ formatShortDate(rec.date) }}</span>
                <span class="td-station">{{ rec.station || 'Fill-up' }} · {{ settings.fmtVol(rec.volume, 1) }} {{ settings.prefs.volumeUnit }}</span>
              </div>
              <div class="mobile-row-right">
                <span class="strong tabular">{{ settings.fmtMoney(rec.totalCost) }}</span>
                <span class="badge" :class="effBadge(rec).cls">{{ effBadge(rec).text }}</span>
              </div>
            </button>
          </div>
        </div>

        <!-- Pagination -->
        <nav v-if="totalPages > 1" class="pagination" aria-label="Records pagination">
          <button type="button" class="btn btn-sm btn-secondary" :disabled="currentPage <= 1" @click="goPage(currentPage - 1)">
            Previous
          </button>
          <span class="page-indicator tabular">Page {{ currentPage }} of {{ totalPages }}</span>
          <button type="button" class="btn btn-sm btn-secondary" :disabled="currentPage >= totalPages" @click="goPage(currentPage + 1)">
            Next
          </button>
        </nav>
      </template>
    </template>
  </section>
</template>

<style scoped>
.records-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.records-view .page-header {
  margin-bottom: 0;
}

.icon-seg {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.filter-toolbar {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.search-row {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
}

@media (min-width: 760px) {
  .search-row {
    grid-template-columns: 1fr auto;
    align-items: center;
  }
}

.search-field {
  position: relative;
}

.search-icon {
  position: absolute;
  left: 12px;
  color: var(--text-muted);
  pointer-events: none;
}

.search-input {
  padding-left: 36px;
  padding-right: 34px;
  height: 40px;
  font-size: var(--text-sm);
}

.search-clear {
  position: absolute;
  right: 8px;
  background: none;
  border: 0;
  color: var(--text-muted);
  cursor: pointer;
  padding: 4px;
  display: inline-flex;
}

.date-inputs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-2);
}

.date-field {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: var(--text-xs);
  color: var(--text-muted);
}

.date-input {
  height: 40px;
  font-size: var(--text-xs);
  padding: 0 10px;
}

.chip-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-4);
}

.sort-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-left: auto;
}

.filter-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--text-xs);
  color: var(--text-muted);
}

.summary-strip {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
}

@media (min-width: 640px) {
  .summary-strip {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.summary-strip > div {
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: var(--space-3) var(--space-4);
  box-shadow: var(--shadow-sm);
}

.summary-strip dt {
  font-size: 0.68rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.summary-strip dd {
  font-size: var(--text-lg);
  font-weight: 750;
  letter-spacing: -0.02em;
  color: var(--text);
  margin-top: 2px;
}

.summary-strip dd.is-accent {
  color: var(--accent);
}

/* Cards View */
.records-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
}

@media (min-width: 720px) {
  .records-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-4);
  }
}

.record-card {
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: var(--space-4) var(--space-5);
  box-shadow: var(--shadow-sm);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  cursor: pointer;
  transition: border-color var(--dur-fast), background-color var(--dur-fast), transform var(--dur-fast), box-shadow var(--dur-fast);
}

.record-card:hover {
  border-color: var(--text-muted);
  background-color: var(--surface-elevated);
  transform: translateY(-1px);
  box-shadow: var(--shadow-md);
}

.card-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: var(--space-3);
}

.card-date {
  font-size: var(--text-xs);
  color: var(--text-muted);
}

.card-station {
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--text);
  margin-top: 2px;
}

.card-interval {
  font-weight: 400;
  color: var(--text-muted);
}

.card-cost {
  font-size: var(--text-lg);
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--text);
  flex-shrink: 0;
}

.card-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--space-2);
  padding: var(--space-2) 0;
  border-top: 1px solid var(--border-subtle);
  border-bottom: 1px solid var(--border-subtle);
  font-size: var(--text-sm);
  font-weight: 600;
}

.card-stats .lbl {
  display: block;
  font-size: 0.68rem;
  font-weight: 500;
  color: var(--text-muted);
}

.card-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.card-badges {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
}

.unit-price {
  font-size: var(--text-xs);
  color: var(--text-muted);
}

.card-actions {
  display: flex;
  gap: 4px;
}

.action-btn {
  width: 30px;
  height: 30px;
  border-color: transparent;
}

.action-btn.is-danger:hover {
  color: var(--danger);
  background-color: var(--danger-soft);
}

.card-note {
  font-size: var(--text-xs);
  color: var(--text-secondary);
  line-height: 1.4;
}

/* Desktop Table View */
.logbook-table-wrap {
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  overflow: hidden;
  box-shadow: var(--shadow-sm);
}

.logbook-table {
  display: none;
  width: 100%;
  border-collapse: collapse;
  font-size: var(--text-sm);
}

.mobile-table-list {
  display: flex;
  flex-direction: column;
}

@media (min-width: 720px) {
  .logbook-table {
    display: table;
  }
  .mobile-table-list {
    display: none;
  }
}

.logbook-table th {
  text-align: left;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-muted);
  background-color: var(--surface-elevated);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--border);
}

.logbook-table th.num,
.logbook-table td.num {
  text-align: right;
}

.logbook-row {
  cursor: pointer;
  transition: background-color var(--dur-fast);
}

.logbook-row:hover {
  background-color: var(--surface-hover);
}

.logbook-table td {
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--border-subtle);
  vertical-align: middle;
}

.logbook-table tbody tr:last-child td {
  border-bottom: 0;
}

.td-date {
  font-weight: 600;
  color: var(--text);
  font-size: var(--text-xs);
}

.td-station {
  font-size: var(--text-xs);
  color: var(--text-secondary);
}

.muted {
  color: var(--text-secondary);
}

.strong {
  font-weight: 700;
  color: var(--text);
}

.actions-cell {
  white-space: nowrap;
}

.mobile-row {
  width: 100%;
  background: none;
  border: 0;
  border-bottom: 1px solid var(--border-subtle);
  padding: var(--space-3) var(--space-1);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  text-align: left;
  cursor: pointer;
}

.mobile-row-left,
.mobile-row-right {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.mobile-row-right {
  align-items: flex-end;
  flex-shrink: 0;
}

/* Pagination */
.pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: var(--space-3);
}

.page-indicator {
  font-size: var(--text-xs);
  color: var(--text-secondary);
}
</style>
