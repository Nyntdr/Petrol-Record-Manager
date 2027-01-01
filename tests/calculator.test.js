import { describe, expect, it } from 'vitest'
import {
  computeCalculatedRecords,
  getEfficiencySummary,
  getMonthlySpending,
  getPeriodComparison,
  getPriceStats,
  getStationStats
} from '../src/services/calculator.js'
import {
  distanceToCanonical,
  distanceToDisplay,
  efficiencyFromCanonical,
  volumeToCanonical,
  volumeToDisplay
} from '../src/services/units.js'

const sampleRecords = [
  {
    id: 'sample_01',
    date: '2026-09-05T08:30',
    odometer: 44500,
    volume: 42.0,
    totalCost: 67.2,
    isFullTank: true,
    station: 'Shell Central',
    notes: 'Baseline'
  },
  {
    id: 'sample_02',
    date: '2026-09-14T17:15',
    odometer: 45020,
    volume: 38.5,
    totalCost: 61.6,
    isFullTank: true,
    station: 'BP Highway 1',
    notes: 'Road trip'
  },
  {
    id: 'sample_03',
    date: '2026-09-22T12:45',
    odometer: 45280,
    volume: 18.0,
    totalCost: 29.16,
    isFullTank: false,
    station: 'TotalEnergies',
    notes: 'Partial'
  },
  {
    id: 'sample_04',
    date: '2026-10-01T09:00',
    odometer: 45710,
    volume: 34.2,
    totalCost: 55.4,
    isFullTank: true,
    station: 'Shell Central',
    notes: 'Full after partial'
  }
]

describe('computeCalculatedRecords', () => {
  it('calculates full-to-full and accumulated partial fill efficiency accurately', () => {
    const calc = computeCalculatedRecords(sampleRecords)
    expect(calc).toHaveLength(4)

    // First entry is baseline
    expect(calc[0].isBaseline).toBe(true)
    expect(calc[0].efficiencyKmL).toBeNull()
    expect(calc[0].deltaOdo).toBe(0)
    expect(calc[0].unitPrice).toBeCloseTo(1.6, 4)

    // Second entry: 520 km / 38.5 L
    expect(calc[1].deltaOdo).toBe(520)
    expect(calc[1].efficiencyKmL).toBeCloseTo(520 / 38.5, 4)
    expect(calc[1].efficiencyL100km).toBeCloseTo((100 * 38.5) / 520, 4)

    // Third entry: partial fill
    expect(calc[2].isPartial).toBe(true)
    expect(calc[2].efficiencyKmL).toBeNull()
    expect(calc[2].deltaOdo).toBe(260)

    // Fourth entry: 690 km / (18.0 + 34.2) L
    expect(calc[3].isPartial).toBe(false)
    expect(calc[3].legDistance).toBe(690)
    expect(calc[3].legVolume).toBeCloseTo(52.2, 4)
    expect(calc[3].efficiencyKmL).toBeCloseTo(690 / 52.2, 4)
    expect(calc[3].efficiencyMpg).toBeCloseTo((690 / 52.2) * (3.785411784 / 1.609344), 4)
  })

  it('handles multiple consecutive partial fills across out-of-order inputs', () => {
    const records = [
      { id: 'c', date: '2026-01-20T10:00', odometer: 1500, volume: 20, totalCost: 30, isFullTank: true },
      { id: 'a', date: '2026-01-01T10:00', odometer: 1000, volume: 40, totalCost: 60, isFullTank: true },
      { id: 'b1', date: '2026-01-07T10:00', odometer: 1150, volume: 10, totalCost: 15, isFullTank: false },
      { id: 'b2', date: '2026-01-14T10:00', odometer: 1300, volume: 15, totalCost: 22.5, isFullTank: false }
    ]
    const calc = computeCalculatedRecords(records)
    expect(calc.map((r) => r.id)).toEqual(['a', 'b1', 'b2', 'c'])
    expect(calc[3].legDistance).toBe(500)
    expect(calc[3].legVolume).toBe(45)
    expect(calc[3].efficiencyKmL).toBeCloseTo(500 / 45, 4)
  })

  it('handles missing leading baseline (starts with partial fills)', () => {
    const records = [
      { id: 'p1', date: '2026-01-01T10:00', odometer: 100, volume: 10, totalCost: 15, isFullTank: false },
      { id: 'p2', date: '2026-01-05T10:00', odometer: 200, volume: 12, totalCost: 18, isFullTank: false },
      { id: 'f1', date: '2026-01-10T10:00', odometer: 350, volume: 30, totalCost: 45, isFullTank: true },
      { id: 'f2', date: '2026-01-18T10:00', odometer: 750, volume: 32, totalCost: 48, isFullTank: true }
    ]
    const calc = computeCalculatedRecords(records)
    expect(calc[0].hasPendingBaseline).toBe(true)
    expect(calc[1].hasPendingBaseline).toBe(true)
    expect(calc[2].isBaseline).toBe(true)
    expect(calc[2].efficiencyKmL).toBeNull()
    expect(calc[3].efficiencyKmL).toBeCloseTo(400 / 32, 4)
  })

  it('handles duplicate odometer readings without dividing by zero or losing volume', () => {
    const records = [
      { id: '1', date: '2026-01-01T08:00', odometer: 1000, volume: 30, totalCost: 45, isFullTank: true },
      { id: '2', date: '2026-01-01T09:00', odometer: 1000, volume: 5, totalCost: 7.5, isFullTank: true },
      { id: '3', date: '2026-01-10T09:00', odometer: 1400, volume: 25, totalCost: 37.5, isFullTank: true }
    ]
    const calc = computeCalculatedRecords(records)
    expect(calc[1].isDuplicateOdometer).toBe(true)
    expect(calc[1].efficiencyKmL).toBeNull()
    // Volume from duplicate full tank carried forward
    expect(calc[2].legVolume).toBe(30)
    expect(calc[2].efficiencyKmL).toBeCloseTo(400 / 30, 4)
  })

  it('flags implausible efficiency and excludes it from summary averages', () => {
    const records = [
      { id: '1', date: '2026-01-01T08:00', odometer: 1000, volume: 30, totalCost: 45, isFullTank: true },
      { id: '2', date: '2026-01-05T08:00', odometer: 1500, volume: 1, totalCost: 2, isFullTank: true }, // 500 km/L
      { id: '3', date: '2026-01-15T08:00', odometer: 1900, volume: 32, totalCost: 48, isFullTank: true } // 12.5 km/L
    ]
    const calc = computeCalculatedRecords(records)
    expect(calc[1].isImplausible).toBe(true)
    expect(calc[2].isImplausible).toBe(false)

    const summary = getEfficiencySummary(calc)
    expect(summary.implausibleCount).toBe(1)
    expect(summary.validLegCount).toBe(1)
    expect(summary.avgKmL).toBeCloseTo(12.5, 4)
  })

  it('flags chronology inversion when date goes backwards vs odometer', () => {
    const records = [
      { id: '1', date: '2026-01-10T08:00', odometer: 1000, volume: 30, totalCost: 45, isFullTank: true },
      { id: '2', date: '2026-01-05T08:00', odometer: 1400, volume: 30, totalCost: 45, isFullTank: true }
    ]
    const calc = computeCalculatedRecords(records)
    expect(calc[1].hasChronologyWarning).toBe(true)
  })

  it('does not mutate input records', () => {
    const original = sampleRecords.map((r) => ({ ...r }))
    computeCalculatedRecords(sampleRecords)
    expect(sampleRecords).toEqual(original)
  })
})

describe('analytics helpers', () => {
  it('computes station stats and price stats accurately', () => {
    const calc = computeCalculatedRecords(sampleRecords)
    const prices = getPriceStats(calc)
    expect(prices.count).toBe(4)
    expect(prices.min).toBeCloseTo(1.6, 3)
    expect(prices.max).toBeCloseTo(1.62, 3)
    expect(prices.delta).toBeCloseTo(55.4 / 34.2 - 29.16 / 18, 4)

    const stations = getStationStats(calc)
    expect(stations[0].name).toBe('Shell Central')
    expect(stations[0].count).toBe(2)
    expect(stations[0].totalCost).toBeCloseTo(122.6, 2)
  })

  it('computes monthly spending and period comparisons', () => {
    const calc = computeCalculatedRecords(sampleRecords)
    const monthly = getMonthlySpending(calc, 6, new Date('2026-10-15T12:00:00'))
    expect(monthly).toHaveLength(6)
    expect(monthly[4].amount).toBeCloseTo(157.96, 2) // Sep
    expect(monthly[5].amount).toBeCloseTo(55.4, 2)   // Oct

    const comp = getPeriodComparison(calc, 'month', new Date('2026-10-15T12:00:00'))
    expect(comp).not.toBeNull()
    expect(comp.previousCost).toBeCloseTo(157.96, 2)
    expect(comp.diffAmount).toBeCloseTo(55.4 - 157.96, 2)
  })

  it('round-trips unit conversions cleanly', () => {
    expect(distanceToCanonical(distanceToDisplay(500, 'miles'), 'miles')).toBeCloseTo(500, 6)
    expect(volumeToCanonical(volumeToDisplay(40, 'gal'), 'gal')).toBeCloseTo(40, 6)
    expect(efficiencyFromCanonical(10, 'L/100km')).toBeCloseTo(10, 6)
    expect(efficiencyFromCanonical(10, 'MPG')).toBeCloseTo(23.521458, 4)
  })
})
