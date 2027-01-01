/**
 * Exact unit conversion constants and formatting helpers.
 * Canonical persisted storage units: kilometres (km) and litres (L).
 */

export const KM_PER_MILE = 1.609344
export const LITERS_PER_GAL = 3.785411784

export function distanceToDisplay(km, unit = 'km') {
  const n = Number(km)
  if (!Number.isFinite(n)) return 0
  return unit === 'miles' ? n / KM_PER_MILE : n
}

export function distanceToCanonical(value, unit = 'km') {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return unit === 'miles' ? n * KM_PER_MILE : n
}

export function volumeToDisplay(liters, unit = 'L') {
  const n = Number(liters)
  if (!Number.isFinite(n)) return 0
  return unit === 'gal' ? n / LITERS_PER_GAL : n
}

export function volumeToCanonical(value, unit = 'L') {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return unit === 'gal' ? n * LITERS_PER_GAL : n
}

export function pricePerVolumeToDisplay(pricePerLiter, unit = 'L') {
  const n = Number(pricePerLiter)
  if (!Number.isFinite(n)) return 0
  return unit === 'gal' ? n * LITERS_PER_GAL : n
}

export function pricePerVolumeToCanonical(pricePerUnit, unit = 'L') {
  const n = Number(pricePerUnit)
  if (!Number.isFinite(n)) return 0
  return unit === 'gal' ? n / LITERS_PER_GAL : n
}

export function costPerDistanceToDisplay(costPerKm, unit = 'km') {
  const n = Number(costPerKm)
  if (!Number.isFinite(n)) return 0
  return unit === 'miles' ? n * KM_PER_MILE : n
}

export function efficiencyFromCanonical(kmPerLiter, format = 'km/L') {
  if (kmPerLiter === null || kmPerLiter === undefined || !Number.isFinite(kmPerLiter) || kmPerLiter <= 0) {
    return null
  }
  if (format === 'L/100km') return 100 / kmPerLiter
  if (format === 'MPG') return kmPerLiter * (LITERS_PER_GAL / KM_PER_MILE)
  return kmPerLiter
}

export function efficiencyUnitLabel(format = 'km/L') {
  if (format === 'L/100km') return 'L/100km'
  if (format === 'MPG') return 'MPG'
  return 'km/L'
}

export function formatEfficiencyNumber(kmPerLiter, format = 'km/L') {
  const val = efficiencyFromCanonical(kmPerLiter, format)
  if (val === null) return null
  return format === 'MPG' ? val.toFixed(1) : val.toFixed(2)
}

export function formatEfficiencyValue(calcItem, format = 'km/L') {
  if (!calcItem || calcItem.efficiencyKmL === null || calcItem.efficiencyKmL === undefined) {
    if (calcItem && calcItem.isDuplicateOdometer) {
      return { text: 'Same odometer', isPartial: false, isBaseline: false, isWarning: true }
    }
    if (calcItem && calcItem.isPartial) {
      return { text: 'Partial fill', isPartial: true }
    }
    return { text: 'Baseline', isBaseline: true }
  }

  const val = efficiencyFromCanonical(calcItem.efficiencyKmL, format)
  const unit = efficiencyUnitLabel(format)
  const textVal = format === 'MPG' ? val.toFixed(1) : val.toFixed(2)
  return {
    text: `${textVal} ${unit}`,
    value: val,
    unit,
    isImplausible: Boolean(calcItem.isImplausible)
  }
}

export function formatCurrency(amount, currencySymbol = '$') {
  const num = Number(amount)
  const safe = Number.isFinite(num) ? num : 0
  return `${currencySymbol}${safe.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`
}

export function formatCompactCurrency(amount, currencySymbol = '$') {
  const num = Number(amount)
  if (!Number.isFinite(num)) return `${currencySymbol}0`
  if (Math.abs(num) >= 1000) {
    return `${currencySymbol}${(num / 1000).toFixed(1)}k`
  }
  return `${currencySymbol}${Math.round(num)}`
}

export function formatNumber(num, decimals = 1) {
  const n = Number(num)
  const safe = Number.isFinite(n) ? n : 0
  return safe.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  })
}

export function formatDateDisplay(isoString) {
  if (!isoString) return '—'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return String(isoString)
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function formatShortDate(isoString) {
  if (!isoString) return '—'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return String(isoString)
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric'
  })
}

export function formatDurationDays(days, compact = false) {
  if (days === null || days === undefined || !Number.isFinite(days)) {
    return compact ? '—' : 'Baseline'
  }
  const d = Math.abs(Number(days))
  if (d < 1 / 24) {
    return compact ? '<1h' : '< 1 hour'
  }
  if (d < 1) {
    const hours = Math.round(d * 24)
    return compact ? `${hours}h` : `${hours} hour${hours === 1 ? '' : 's'}`
  }
  const formatted = d % 1 === 0 ? d.toFixed(0) : d.toFixed(1)
  return compact ? `${formatted}d` : `${formatted} ${Number(formatted) === 1 ? 'day' : 'days'}`
}

export function formatDetailedDuration(days) {
  if (days === null || days === undefined || !Number.isFinite(days)) {
    return 'Baseline fill'
  }
  const totalDays = Math.abs(Number(days))
  if (totalDays < 1 / 24) {
    return 'Less than 1 hour'
  }
  if (totalDays < 1) {
    const hours = Math.round(totalDays * 24)
    return `${hours} hour${hours === 1 ? '' : 's'}`
  }
  const d = Math.floor(totalDays)
  const h = Math.round((totalDays - d) * 24)
  if (h === 0) {
    return `${d} ${d === 1 ? 'day' : 'days'}`
  }
  return `${d} ${d === 1 ? 'day' : 'days'}, ${h} ${h === 1 ? 'hr' : 'hrs'}`
}

export function getLocalDatetimeString(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function toLocalDateKey(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `ft_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`
}
