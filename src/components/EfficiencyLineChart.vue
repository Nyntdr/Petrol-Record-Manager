<script setup>
import { computed, ref } from 'vue'
import { useSettingsStore } from '../stores/settings.js'
import { efficiencyFromCanonical, efficiencyUnitLabel, formatShortDate } from '../services/units.js'

const props = defineProps({
  legs: { type: Array, required: true }, // Valid full-to-full calculated legs
  maxPoints: { type: Number, default: 12 }
})

const settings = useSettingsStore()
const activeIndex = ref(null)

const width = 560
const height = 216
const pad = { top: 20, right: 20, bottom: 32, left: 48 }
const plotW = width - pad.left - pad.right
const plotH = height - pad.top - pad.bottom

const series = computed(() => {
  const recent = props.legs.slice(-props.maxPoints)
  return recent.map((leg) => ({
    leg,
    val: efficiencyFromCanonical(leg.efficiencyKmL, settings.prefs.efficiencyFormat),
    label: formatShortDate(leg.date)
  })).filter((p) => p.val !== null)
})

const unit = computed(() => efficiencyUnitLabel(settings.prefs.efficiencyFormat))
const decimals = computed(() => (settings.prefs.efficiencyFormat === 'MPG' ? 1 : 2))

const domain = computed(() => {
  if (series.value.length < 2) return { min: 0, max: 10, avg: 5 }
  const vals = series.value.map((p) => p.val)
  const rawMin = Math.min(...vals)
  const rawMax = Math.max(...vals)
  const spread = Math.max((rawMax - rawMin) * 0.28, rawMax * 0.08, 0.5)
  const min = Math.max(0, rawMin - spread)
  const max = rawMax + spread
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length
  return { min, max, avg }
})

const points = computed(() => {
  const { min, max } = domain.value
  const range = Math.max(max - min, 0.1)
  const n = series.value.length
  return series.value.map((item, idx) => ({
    ...item,
    idx,
    x: n > 1 ? pad.left + (idx / (n - 1)) * plotW : pad.left + plotW / 2,
    y: pad.top + plotH * (1 - (item.val - min) / range),
    isLast: idx === n - 1
  }))
})

const polyline = computed(() => points.value.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '))

const areaPath = computed(() => {
  if (points.value.length < 2) return ''
  const baseY = pad.top + plotH
  const line = points.value.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ')
  return `M ${points.value[0].x.toFixed(1)},${baseY} L ${line} L ${points.value[points.value.length - 1].x.toFixed(1)},${baseY} Z`
})

const avgY = computed(() => {
  const { min, max, avg } = domain.value
  const range = Math.max(max - min, 0.1)
  return pad.top + plotH * (1 - (avg - min) / range)
})

const ticks = computed(() => {
  const { min, max } = domain.value
  return [min, (min + max) / 2, max].map((v) => ({
    label: v.toFixed(decimals.value === 1 ? 1 : 1),
    y: pad.top + plotH * (1 - (v - min) / Math.max(max - min, 0.1))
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
  const step = Math.ceil(n / 5)
  return idx % step === 0
}
</script>

<template>
  <div class="chart-wrap">
    <div class="chart-readout-row">
      <template v-if="activePoint">
        <span class="readout-label">{{ activePoint.label }}<span v-if="activePoint.leg.station"> · {{ activePoint.leg.station }}</span></span>
        <span class="readout-value tabular">
          {{ activePoint.val.toFixed(decimals) }} {{ unit }}
          <span class="readout-sub">
            ({{ settings.fmtDist(activePoint.leg.legDistance, 0) }} {{ settings.prefs.distanceUnit }} / {{ settings.fmtVol(activePoint.leg.legVolume, 1) }} {{ settings.prefs.volumeUnit }})
          </span>
        </span>
      </template>
      <template v-else-if="series.length >= 2">
        <span class="readout-muted">Full-to-full legs · Avg {{ domain.avg.toFixed(decimals) }} {{ unit }}</span>
      </template>
    </div>

    <div v-if="series.length < 2" class="chart-empty">
      Log at least two completed full-to-full legs to chart efficiency over time.
    </div>

    <svg
      v-else
      :viewBox="`0 0 ${width} ${height}`"
      class="chart-svg"
      role="img"
      :aria-label="`Fuel efficiency trend in ${unit}`"
      @mouseleave="activeIndex = null"
    >
      <g v-for="(tick, i) in ticks" :key="i">
        <line :x1="pad.left" :y1="tick.y" :x2="width - pad.right" :y2="tick.y" class="chart-grid" />
        <text :x="pad.left - 8" :y="tick.y + 3" text-anchor="end" class="chart-axis-text">{{ tick.label }}</text>
      </g>

      <line
        :x1="pad.left"
        :y1="avgY"
        :x2="width - pad.right"
        :y2="avgY"
        class="avg-line"
      />

      <path :d="areaPath" class="eff-area" />
      <polyline :points="polyline" class="eff-line" />

      <g
        v-for="p in points"
        :key="p.leg.id"
        class="point-group"
        tabindex="0"
        :aria-label="`${p.label}: ${p.val.toFixed(decimals)} ${unit}`"
        @mouseenter="activeIndex = p.idx"
        @focus="activeIndex = p.idx"
        @click="activeIndex = activeIndex === p.idx ? null : p.idx"
      >
        <circle :cx="p.x" :cy="p.y" r="14" fill="transparent" />
        <circle
          :cx="p.x"
          :cy="p.y"
          :r="activeIndex === p.idx ? 5.5 : (p.isLast ? 4.5 : 3.5)"
          class="eff-dot"
          :class="{ 'is-active': activeIndex === p.idx || p.isLast }"
        >
          <title>{{ p.label }}: {{ p.val.toFixed(decimals) }} {{ unit }}</title>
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
  color: var(--accent);
}

.readout-sub {
  font-weight: 400;
  color: var(--text-secondary);
}

.readout-muted {
  color: var(--text-muted);
}

.avg-line {
  stroke: var(--text-muted);
  stroke-width: 1;
  stroke-dasharray: 4 4;
  opacity: 0.6;
}

.eff-area {
  fill: var(--accent-soft);
}

.eff-line {
  fill: none;
  stroke: var(--accent);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.point-group {
  cursor: pointer;
  outline: none;
}

.eff-dot {
  fill: var(--surface);
  stroke: var(--accent);
  stroke-width: 2;
  transition: r var(--dur-fast), fill var(--dur-fast);
}

.eff-dot.is-active {
  fill: var(--accent);
}
</style>
