<script setup>
import { computed, ref } from 'vue'
import { useSettingsStore } from '../stores/settings.js'
import { formatCompactCurrency } from '../services/units.js'

const props = defineProps({
  data: { type: Array, required: true } // [{ key, label, fullLabel, amount, volume, count }]
})

const settings = useSettingsStore()
const activeIndex = ref(null)

const width = 560
const height = 216
const pad = { top: 20, right: 16, bottom: 32, left: 50 }
const plotW = width - pad.left - pad.right
const plotH = height - pad.top - pad.bottom

const hasSpend = computed(() => props.data.some((d) => d.amount > 0))

const maxVal = computed(() => {
  const peak = Math.max(...props.data.map((d) => d.amount), 0)
  if (peak <= 0) return 100
  const magnitude = Math.pow(10, Math.floor(Math.log10(peak)))
  return Math.ceil((peak * 1.15) / (magnitude / 2)) * (magnitude / 2)
})

const ticks = computed(() => [0, 0.5, 1].map((ratio) => ({
  y: pad.top + plotH * (1 - ratio),
  label: formatCompactCurrency(maxVal.value * ratio, settings.prefs.currencySymbol)
})))

const bars = computed(() => {
  const count = props.data.length || 1
  const colW = plotW / count
  const barW = Math.min(44, Math.max(18, colW * 0.52))
  return props.data.map((item, idx) => {
    const xCenter = pad.left + idx * colW + colW / 2
    const ratio = maxVal.value > 0 ? item.amount / maxVal.value : 0
    const h = item.amount > 0 ? Math.max(4, ratio * plotH) : 1
    return {
      ...item,
      idx,
      x: xCenter - barW / 2,
      y: pad.top + plotH - h,
      w: barW,
      h,
      xCenter,
      isLast: idx === count - 1
    }
  })
})

const activeItem = computed(() => {
  if (activeIndex.value !== null && props.data[activeIndex.value]) {
    return props.data[activeIndex.value]
  }
  return null
})
</script>

<template>
  <div class="chart-wrap">
    <div class="chart-readout-row">
      <template v-if="activeItem">
        <span class="readout-label">{{ activeItem.fullLabel }}</span>
        <span class="readout-value tabular">
          {{ settings.fmtMoney(activeItem.amount) }}
          <span v-if="activeItem.count > 0" class="readout-sub">
            · {{ activeItem.count }} {{ activeItem.count === 1 ? 'fill' : 'fills' }}
            · {{ settings.fmtVol(activeItem.volume, 1) }} {{ settings.prefs.volumeUnit }}
          </span>
        </span>
      </template>
      <template v-else-if="hasSpend">
        <span class="readout-muted">Hover or tap a month for details</span>
      </template>
    </div>

    <div v-if="!hasSpend" class="chart-empty">
      No fuel expenses recorded in the last {{ data.length }} months.
    </div>

    <svg
      v-else
      :viewBox="`0 0 ${width} ${height}`"
      class="chart-svg"
      role="img"
      aria-label="Monthly fuel spending bar chart"
      @mouseleave="activeIndex = null"
    >
      <g v-for="(tick, i) in ticks" :key="i">
        <line
          :x1="pad.left"
          :y1="tick.y"
          :x2="width - pad.right"
          :y2="tick.y"
          class="chart-grid"
        />
        <text
          :x="pad.left - 8"
          :y="tick.y + 3"
          text-anchor="end"
          class="chart-axis-text"
        >{{ tick.label }}</text>
      </g>

      <g
        v-for="bar in bars"
        :key="bar.key"
        class="bar-group"
        tabindex="0"
        :aria-label="`${bar.fullLabel}: ${settings.fmtMoney(bar.amount)}`"
        @mouseenter="activeIndex = bar.idx"
        @focus="activeIndex = bar.idx"
        @click="activeIndex = activeIndex === bar.idx ? null : bar.idx"
      >
        <rect
          :x="bar.xCenter - plotW / (data.length * 2)"
          :y="pad.top"
          :width="plotW / data.length"
          :height="plotH"
          fill="transparent"
        />
        <rect
          :x="bar.x"
          :y="bar.y"
          :width="bar.w"
          :height="bar.h"
          rx="4"
          class="spend-bar"
          :class="{
            'is-current': bar.isLast,
            'is-active': activeIndex === bar.idx,
            'is-dim': activeIndex !== null && activeIndex !== bar.idx
          }"
        >
          <title>{{ bar.fullLabel }}: {{ settings.fmtMoney(bar.amount) }}</title>
        </rect>
        <text
          v-if="bar.amount > 0 && (bar.isLast || activeIndex === bar.idx)"
          :x="bar.xCenter"
          :y="bar.y - 6"
          text-anchor="middle"
          class="chart-value-text"
        >{{ formatCompactCurrency(bar.amount, settings.prefs.currencySymbol) }}</text>
        <text
          :x="bar.xCenter"
          :y="height - 10"
          text-anchor="middle"
          class="chart-axis-text"
          :class="{ 'is-current-label': bar.isLast }"
        >{{ bar.label }}</text>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.chart-readout-row {
  min-height: 22px;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-2);
  font-size: var(--text-xs);
  flex-wrap: wrap;
}

.readout-label {
  font-weight: 600;
  color: var(--text);
}

.readout-value {
  font-weight: 700;
  color: var(--primary);
}

.readout-sub {
  font-weight: 400;
  color: var(--text-secondary);
}

.readout-muted {
  color: var(--text-muted);
}

.bar-group {
  cursor: pointer;
  outline: none;
}

.spend-bar {
  fill: var(--border);
  transition: fill var(--dur-fast), opacity var(--dur-fast);
}

.spend-bar.is-current {
  fill: var(--primary);
}

.spend-bar.is-active {
  fill: var(--primary);
}

.spend-bar.is-dim {
  opacity: 0.45;
}

.is-current-label {
  fill: var(--text);
  font-weight: 600;
}
</style>
