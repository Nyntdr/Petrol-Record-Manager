<script setup>
import { computed, ref } from 'vue'
import { useSettingsStore } from '../stores/settings.js'
import { formatShortDate, pricePerVolumeToDisplay } from '../services/units.js'

const props = defineProps({
  series: { type: Array, required: true } // [{ id, date, station, price, delta }]
})

const settings = useSettingsStore()
const activeIndex = ref(null)

const width = 560
const height = 216
const pad = { top: 20, right: 20, bottom: 32, left: 52 }
const plotW = width - pad.left - pad.right
const plotH = height - pad.top - pad.bottom

const points = computed(() => {
  const recent = props.series.slice(-20)
  if (recent.length < 2) return []
  const vals = recent.map((s) => pricePerVolumeToDisplay(s.price, settings.prefs.volumeUnit))
  const rawMin = Math.min(...vals)
  const rawMax = Math.max(...vals)
  const spread = Math.max((rawMax - rawMin) * 0.25, rawMax * 0.03, 0.05)
  const min = Math.max(0, rawMin - spread)
  const max = rawMax + spread
  const range = Math.max(max - min, 0.01)

  return recent.map((s, idx) => ({
    ...s,
    idx,
    displayPrice: vals[idx],
    label: formatShortDate(s.date),
    x: pad.left + (idx / (recent.length - 1)) * plotW,
    y: pad.top + plotH * (1 - (vals[idx] - min) / range),
    isLast: idx === recent.length - 1,
    min,
    max
  }))
})

const polyline = computed(() => points.value.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '))

const ticks = computed(() => {
  if (points.value.length < 2) return []
  const { min, max } = points.value[0]
  return [min, (min + max) / 2, max].map((v) => ({
    y: pad.top + plotH * (1 - (v - min) / Math.max(max - min, 0.01)),
    label: `${settings.prefs.currencySymbol}${v.toFixed(2)}`
  }))
})

const activePoint = computed(() => {
  if (activeIndex.value !== null && points.value[activeIndex.value]) return points.value[activeIndex.value]
  return null
})

function showXLabel(idx) {
  const n = points.value.length
  if (n <= 6) return true
  if (idx === 0 || idx === n - 1) return true
  return idx % Math.ceil(n / 5) === 0
}
</script>

<template>
  <div class="chart-wrap">
    <div class="chart-readout-row">
      <template v-if="activePoint">
        <span class="readout-label">{{ activePoint.label }}<span v-if="activePoint.station"> · {{ activePoint.station }}</span></span>
        <span class="readout-value tabular">
          {{ settings.prefs.currencySymbol }}{{ activePoint.displayPrice.toFixed(2) }} / {{ settings.prefs.volumeUnit }}
        </span>
      </template>
      <template v-else-if="points.length >= 2">
        <span class="readout-muted">Unit price across your last {{ points.length }} fill-ups</span>
      </template>
    </div>

    <div v-if="points.length < 2" class="chart-empty">
      Record at least two fill-ups to track fuel price changes over time.
    </div>

    <svg
      v-else
      :viewBox="`0 0 ${width} ${height}`"
      class="chart-svg"
      role="img"
      aria-label="Fuel unit price history chart"
      @mouseleave="activeIndex = null"
    >
      <g v-for="(tick, i) in ticks" :key="i">
        <line :x1="pad.left" :y1="tick.y" :x2="width - pad.right" :y2="tick.y" class="chart-grid" />
        <text :x="pad.left - 8" :y="tick.y + 3" text-anchor="end" class="chart-axis-text">{{ tick.label }}</text>
      </g>

      <polyline :points="polyline" class="price-line" />

      <g
        v-for="p in points"
        :key="p.id"
        class="point-group"
        tabindex="0"
        :aria-label="`${p.label}: ${settings.prefs.currencySymbol}${p.displayPrice.toFixed(2)}`"
        @mouseenter="activeIndex = p.idx"
        @focus="activeIndex = p.idx"
        @click="activeIndex = activeIndex === p.idx ? null : p.idx"
      >
        <circle :cx="p.x" :cy="p.y" r="14" fill="transparent" />
        <circle
          :cx="p.x"
          :cy="p.y"
          :r="activeIndex === p.idx ? 5.5 : (p.isLast ? 4.5 : 3)"
          class="price-dot"
          :class="{ 'is-active': activeIndex === p.idx || p.isLast }"
        >
          <title>{{ p.label }}: {{ settings.prefs.currencySymbol }}{{ p.displayPrice.toFixed(2) }}/{{ settings.prefs.volumeUnit }}</title>
        </circle>
        <text
          v-if="showXLabel(p.idx)"
          :x="p.x"
          :y="height - 10"
          text-anchor="middle"
          class="chart-axis-text"
        >{{ p.label }}</text>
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

.readout-muted {
  color: var(--text-muted);
}

.price-line {
  fill: none;
  stroke: var(--primary);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.point-group {
  cursor: pointer;
  outline: none;
}

.price-dot {
  fill: var(--surface);
  stroke: var(--primary);
  stroke-width: 2;
  transition: r var(--dur-fast), fill var(--dur-fast);
}

.price-dot.is-active {
  fill: var(--primary);
}
</style>
