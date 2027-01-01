/**
 * FuelTrack Calculation & Analytics Engine.
 * All persisted inputs use canonical metric units (km, L).
 * Derived properties are returned on shallow copies and never persisted.
 */

import { KM_PER_MILE, LITERS_PER_GAL, toLocalDateKey } from './units.js'

export const MIN_PLAUSIBLE_KM_PER_L = 1
export const MAX_PLAUSIBLE_KM_PER_L = 120

/**
 * Standard automotive full-to-full fuel economy calculation.
 * - Sorts records ascending by odometer (tie-broken by date, then id)
 * - First full tank establishes baseline
 * - Partial fills accumulate volume until the next full tank
 * - Flags duplicate odometers, chronology inversions, and implausible legs
 */
export function computeCalculatedRecords(inputRecords) {
  if (!Array.isArray(inputRecords) || inputRecords.length === 0) return []

  const sorted = inputRecords
    .filter((r) => r && typeof r === 'object')
    .slice()
    .sort((a, b) => {
      const odoA = Number(a.odometer) || 0
      const odoB = Number(b.odometer) || 0
      if (odoA !== odoB) return odoA - odoB
      const timeA = new Date(a.date).getTime()
      const timeB = new Date(b.date).getTime()
      if (Number.isFinite(timeA) && Number.isFinite(timeB) && timeA !== timeB) {
        return timeA - timeB
      }
      return String(a.id || '').localeCompare(String(b.id || ''))
    })

  let lastFullTankOdo = null
  let accumulatedVolumeSinceFull = 0

  return sorted.map((rec, idx) => {
    const item = {
      ...rec,
      odometer: Number(rec.odometer) || 0,
      volume: Number(rec.volume) || 0,
      totalCost: Number(rec.totalCost) || 0,
      isFullTank: Boolean(rec.isFullTank),
      station: String(rec.station || ''),
      notes: String(rec.notes || ''),
      fuelType: String(rec.fuelType || ''),
      deltaOdo: 0,
      daysSinceLast: null,
      unitPrice: 0,
      isBaseline: false,
      isPartial: false,
      isDuplicateOdometer: false,
      hasChronologyWarning: false,
      hasPendingBaseline: false,
      isImplausible: false,
      legDistance: null,
      legVolume: null,
      efficiencyKmL: null,
      efficiencyL100km: null,
      efficiencyMpg: null
    }

    if (idx > 0) {
      const prev = sorted[idx - 1]
      const prevOdo = Number(prev.odometer) || 0
      item.deltaOdo = Math.max(0, item.odometer - prevOdo)
      item.isDuplicateOdometer = item.odometer === prevOdo

      const prevDate = new Date(prev.date).getTime()
      const currDate = new Date(item.date).getTime()
      if (Number.isFinite(prevDate) && Number.isFinite(currDate)) {
        const diffMs = currDate - prevDate
        item.hasChronologyWarning = diffMs < 0
        item.daysSinceLast = Math.abs(diffMs) / (1000 * 60 * 60 * 24)
      }
    }

    item.unitPrice = item.volume > 0 ? item.totalCost / item.volume : 0

    if (idx === 0) {
      item.isBaseline = item.isFullTank
      item.isPartial = !item.isFullTank
      item.hasPendingBaseline = !item.isFullTank

      if (item.isFullTank) {
        lastFullTankOdo = item.odometer
        accumulatedVolumeSinceFull = 0
      } else {
        lastFullTankOdo = null
        accumulatedVolumeSinceFull = item.volume
      }
    } else if (!item.isFullTank) {
      item.isPartial = true
      item.hasPendingBaseline = lastFullTankOdo === null
      accumulatedVolumeSinceFull += item.volume
    } else if (lastFullTankOdo === null) {
      // First full tank after leading partial fill-ups becomes the baseline
      item.isBaseline = true
      lastFullTankOdo = item.odometer
      accumulatedVolumeSinceFull = 0
    } else {
      const legDistance = item.odometer - lastFullTankOdo
      const legVolume = accumulatedVolumeSinceFull + item.volume

      if (legDistance > 0 && legVolume > 0) {
        const kmL = legDistance / legVolume
        item.legDistance = legDistance
        item.legVolume = legVolume
        item.efficiencyKmL = kmL
        item.efficiencyL100km = (100 * legVolume) / legDistance
        item.efficiencyMpg = (legDistance / KM_PER_MILE) / (legVolume / LITERS_PER_GAL)
        item.isImplausible = kmL < MIN_PLAUSIBLE_KM_PER_L || kmL > MAX_PLAUSIBLE_KM_PER_L

        lastFullTankOdo = item.odometer
        accumulatedVolumeSinceFull = 0
      } else {
        // Duplicate odometer at full tank: carry volume forward so it is not lost
        accumulatedVolumeSinceFull += item.volume
      }
    }

    return item
  })
}

/**
 * Resolve start/end ISO date bounds for a named period preset.
 */
export function getPeriodBounds(period, now = new Date()) {
  if (!period || period === 'all') {
    return { startDate: '', endDate: '', prevStartDate: '', prevEndDate: '', label: 'All Time' }
  }

  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let start
  let prevStart
  let prevEnd
  let label

  if (period === 'month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1)
    prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    prevEnd = new Date(now.getFullYear(), now.getMonth(), 0)
    label = 'This Month'
  } else if (period === '30d') {
    start = new Date(end)
    start.setDate(end.getDate() - 29)
    prevEnd = new Date(start)
    prevEnd.setDate(start.getDate() - 1)
    prevStart = new Date(prevEnd)
    prevStart.setDate(prevEnd.getDate() - 29)
    label = 'Last 30 Days'
  } else if (period === '6m') {
    start = new Date(now.getFullYear(), now.getMonth() - 5, 1)
    prevStart = new Date(now.getFullYear(), now.getMonth() - 11, 1)
    prevEnd = new Date(now.getFullYear(), now.getMonth() - 5, 0)
    label = 'Last 6 Months'
  } else if (period === 'year') {
    start = new Date(now.getFullYear(), 0, 1)
    prevStart = new Date(now.getFullYear() - 1, 0, 1)
    prevEnd = new Date(now.getFullYear() - 1, 11, 31)
    label = 'This Year'
  } else {
    return { startDate: '', endDate: '', prevStartDate: '', prevEndDate: '', label: 'All Time' }
  }

  return {
    startDate: toLocalDateKey(start),
    endDate: toLocalDateKey(end),
    prevStartDate: toLocalDateKey(prevStart),
    prevEndDate: toLocalDateKey(prevEnd),
    label
  }
}

export function filterRecordsByDateBounds(calcRecords, startDate, endDate) {
  return calcRecords.filter((rec) => {
    const recDateOnly = String(rec.date || '').split('T')[0]
    if (!recDateOnly) return false
    if (startDate && recDateOnly < startDate) return false
    if (endDate && recDateOnly > endDate) return false
    return true
  })
}

export function summarizePeriod(calcRecords) {
  const count = calcRecords.length
  const totalCost = calcRecords.reduce((s, r) => s + r.totalCost, 0)
  const totalVolume = calcRecords.reduce((s, r) => s + r.volume, 0)
  const totalDistance = calcRecords.reduce((s, r) => s + (r.deltaOdo > 0 ? r.deltaOdo : 0), 0)
  const avgFillCost = count > 0 ? totalCost / count : 0
  const costPerKm = totalDistance > 0 ? totalCost / totalDistance : null
  return { count, totalCost, totalVolume, totalDistance, avgFillCost, costPerKm }
}

/**
 * Compare spend in the selected period against the preceding equivalent period.
 * Returns null when comparison isn't meaningful (All Time or no prior-period data).
 */
export function getPeriodComparison(calcRecords, period, now = new Date()) {
  if (!period || period === 'all') return null
  const bounds = getPeriodBounds(period, now)
  const current = summarizePeriod(filterRecordsByDateBounds(calcRecords, bounds.startDate, bounds.endDate))
  const previous = summarizePeriod(filterRecordsByDateBounds(calcRecords, bounds.prevStartDate, bounds.prevEndDate))

  if (previous.count === 0 || previous.totalCost <= 0) {
    return null
  }

  const diffAmount = current.totalCost - previous.totalCost
  const diffPercent = (diffAmount / previous.totalCost) * 100
  return {
    previousCost: previous.totalCost,
    previousCount: previous.count,
    diffAmount,
    diffPercent
  }
}

/**
 * Group fill-up expenditure across the trailing N calendar months.
 */
export function getMonthlySpending(calcRecords, monthsCount = 6, now = new Date()) {
  const result = []
  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const y = d.getFullYear()
    const m = d.getMonth()
    const label = d.toLocaleString(undefined, { month: 'short' })
    const yearShort = String(y).slice(-2)

    let amount = 0
    let volume = 0
    let count = 0

    for (const r of calcRecords) {
      const rd = new Date(r.date)
      if (rd.getFullYear() === y && rd.getMonth() === m) {
        amount += Number(r.totalCost) || 0
        volume += Number(r.volume) || 0
        count += 1
      }
    }

    result.push({
      key: `${y}-${String(m + 1).padStart(2, '0')}`,
      label,
      fullLabel: `${label} '${yearShort}`,
      year: y,
      month: m,
      amount,
      volume,
      count
    })
  }
  return result
}

/**
 * Efficiency aggregates across valid calculated full-to-full legs.
 */
export function getEfficiencySummary(calcRecords, efficiencyFormat = 'km/L') {
  const allLegs = calcRecords.filter((r) => r.efficiencyKmL !== null)
  const validLegs = allLegs.filter((r) => !r.isImplausible)
  const implausibleCount = allLegs.length - validLegs.length
  const partialCount = calcRecords.filter((r) => r.isPartial).length

  // Overall full-to-full economy spanning first full tank -> last full tank
  let overallKmL = null
  const fullIndices = []
  calcRecords.forEach((r, idx) => {
    if (r.isFullTank) fullIndices.push(idx)
  })

  if (fullIndices.length >= 2) {
    const startIdx = fullIndices[0]
    const endIdx = fullIndices[fullIndices.length - 1]
    const spanDistance = calcRecords[endIdx].odometer - calcRecords[startIdx].odometer
    let spanVolume = 0
    for (let i = startIdx + 1; i <= endIdx; i++) {
      spanVolume += calcRecords[i].volume
    }
    if (spanDistance > 0 && spanVolume > 0) {
      const candidate = spanDistance / spanVolume
      if (candidate >= MIN_PLAUSIBLE_KM_PER_L && candidate <= MAX_PLAUSIBLE_KM_PER_L) {
        overallKmL = candidate
      }
    }
  }

  let avgKmL = null
  let bestLeg = null
  let worstLeg = null
  if (validLegs.length > 0) {
    avgKmL = validLegs.reduce((s, r) => s + r.efficiencyKmL, 0) / validLegs.length
    const byKmLDesc = validLegs.slice().sort((a, b) => b.efficiencyKmL - a.efficiencyKmL)
    bestLeg = byKmLDesc[0]
    worstLeg = byKmLDesc[byKmLDesc.length - 1]
    // Keep same best/worst regardless of L/100km (highest km/L is always lowest L/100km)
    if (efficiencyFormat === 'L/100km') {
      bestLeg = validLegs.slice().sort((a, b) => a.efficiencyL100km - b.efficiencyL100km)[0]
      worstLeg = validLegs.slice().sort((a, b) => b.efficiencyL100km - a.efficiencyL100km)[0]
    }
  }

  // Intervals between fill-ups (chronological)
  const dateSorted = calcRecords.slice().sort((a, b) => new Date(a.date) - new Date(b.date))
  const dayIntervals = []
  for (let i = 1; i < dateSorted.length; i++) {
    const prev = new Date(dateSorted[i - 1].date).getTime()
    const curr = new Date(dateSorted[i].date).getTime()
    if (Number.isFinite(prev) && Number.isFinite(curr)) {
      dayIntervals.push(Math.abs(curr - prev) / (1000 * 60 * 60 * 24))
    }
  }

  const distDeltas = calcRecords.slice(1).map((r) => r.deltaOdo).filter((d) => d > 0)
  const totalDaysSpan = dayIntervals.reduce((s, d) => s + d, 0)

  return {
    overallKmL,
    avgKmL,
    bestLeg,
    worstLeg,
    validLegs,
    validLegCount: validLegs.length,
    partialCount,
    implausibleCount,
    avgIntervalDays: dayIntervals.length > 0 ? totalDaysSpan / dayIntervals.length : null,
    minIntervalDays: dayIntervals.length > 0 ? Math.min(...dayIntervals) : null,
    maxIntervalDays: dayIntervals.length > 0 ? Math.max(...dayIntervals) : null,
    totalDaysSpan,
    avgDistanceBetweenFills: distDeltas.length > 0 ? distDeltas.reduce((s, d) => s + d, 0) / distDeltas.length : null
  }
}

/**
 * Fuel price per litre statistics and chronological series.
 */
export function getPriceStats(calcRecords) {
  const dated = calcRecords
    .filter((r) => r.unitPrice > 0)
    .slice()
    .sort((a, b) => new Date(a.date) - new Date(b.date))

  if (dated.length === 0) {
    return { count: 0, avg: null, min: null, max: null, latest: null, previous: null, delta: null, series: [] }
  }

  const prices = dated.map((r) => r.unitPrice)
  const avg = prices.reduce((s, p) => s + p, 0) / prices.length
  const minRecord = dated.reduce((a, b) => (b.unitPrice < a.unitPrice ? b : a))
  const maxRecord = dated.reduce((a, b) => (b.unitPrice > a.unitPrice ? b : a))
  const latest = dated[dated.length - 1]
  const previous = dated.length >= 2 ? dated[dated.length - 2] : null

  return {
    count: dated.length,
    avg,
    min: minRecord.unitPrice,
    minRecord,
    max: maxRecord.unitPrice,
    maxRecord,
    latest: latest.unitPrice,
    latestRecord: latest,
    previous: previous ? previous.unitPrice : null,
    delta: previous ? latest.unitPrice - previous.unitPrice : null,
    series: dated.map((r, idx) => ({
      id: r.id,
      date: r.date,
      station: r.station,
      price: r.unitPrice,
      delta: idx > 0 ? r.unitPrice - dated[idx - 1].unitPrice : null
    }))
  }
}

/**
 * Station spending, visit count, and average unit price breakdown.
 */
export function getStationStats(calcRecords) {
  const map = new Map()
  let totalStationSpend = 0

  for (const r of calcRecords) {
    const name = String(r.station || '').trim()
    if (!name) continue
    const key = name.toLowerCase()
    const entry = map.get(key) || { name, count: 0, totalCost: 0, totalVolume: 0 }
    entry.count += 1
    entry.totalCost += r.totalCost
    entry.totalVolume += r.volume
    map.set(key, entry)
    totalStationSpend += r.totalCost
  }

  return Array.from(map.values())
    .map((st) => ({
      ...st,
      avgPricePerLiter: st.totalVolume > 0 ? st.totalCost / st.totalVolume : 0,
      sharePercent: totalStationSpend > 0 ? (st.totalCost / totalStationSpend) * 100 : 0
    }))
    .sort((a, b) => b.totalCost - a.totalCost)
}
