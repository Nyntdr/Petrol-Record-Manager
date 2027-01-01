import { describe, expect, it } from 'vitest'
import { buildCsvContent, buildJsonBackupPayload, parseImportJson } from '../src/services/backup.js'
import { normalizePrefs, prepareLegacyRecords } from '../src/services/migration.js'
import { KM_PER_MILE, LITERS_PER_GAL } from '../src/services/units.js'

describe('legacy migration helpers', () => {
  it('converts legacy imperial records to canonical metric units', () => {
    const legacyPrefs = normalizePrefs({
      currencySymbol: '$',
      distanceUnit: 'miles',
      volumeUnit: 'gal',
      efficiencyFormat: 'MPG',
      theme: 'light'
    })
    const { valid, skipped, convertedFromImperial } = prepareLegacyRecords([
      {
        id: 'm1',
        date: '2026-05-01T10:00',
        odometer: 10000,
        volume: 10,
        totalCost: 35,
        isFullTank: true,
        station: 'Chevron'
      },
      { id: 'bad', date: '', odometer: -5, volume: 0, totalCost: 0 }
    ], legacyPrefs)

    expect(convertedFromImperial).toBe(true)
    expect(skipped).toBe(1)
    expect(valid).toHaveLength(1)
    expect(valid[0].id).toBe('m1')
    expect(valid[0].odometer).toBeCloseTo(10000 * KM_PER_MILE, 4)
    expect(valid[0].volume).toBeCloseTo(10 * LITERS_PER_GAL, 4)
  })

  it('keeps legacy metric records unchanged', () => {
    const legacyPrefs = normalizePrefs({ distanceUnit: 'km', volumeUnit: 'L' })
    const { valid, convertedFromImperial } = prepareLegacyRecords([
      { id: 'k1', date: '2026-05-01T10:00', odometer: 45000, volume: 35, totalCost: 56, isFullTank: true }
    ], legacyPrefs)

    expect(convertedFromImperial).toBe(false)
    expect(valid[0].odometer).toBe(45000)
    expect(valid[0].volume).toBe(35)
  })
})

describe('backup export & import', () => {
  const records = [
    {
      id: 'r1',
      date: '2026-09-01T08:00',
      odometer: 1000,
      volume: 30,
      totalCost: 48,
      isFullTank: true,
      station: 'Shell "Main"',
      notes: 'Highway, A/C on',
      fuelType: 'Petrol'
    },
    {
      id: 'r2',
      date: '2026-09-10T08:00',
      odometer: 1450,
      volume: 30,
      totalCost: 49.5,
      isFullTank: true,
      station: 'Shell "Main"',
      notes: '',
      fuelType: 'Petrol'
    }
  ]
  const prefs = {
    currencySymbol: '$',
    distanceUnit: 'km',
    volumeUnit: 'L',
    efficiencyFormat: 'km/L',
    theme: 'dark'
  }

  it('round-trips JSON v2 backup with prefs, vehicle details, and duplicate detection', () => {
    const vehicle = { nickname: 'Commuter', makeModel: 'Honda Civic', type: 'Sedan' }
    const payload = buildJsonBackupPayload({ records, prefs, recordsViewMode: 'table', vehicle })
    expect(payload.schemaVersion).toBe(2)
    expect(payload.prefs.currencySymbol).toBe('$')
    expect(payload.recordsViewMode).toBe('table')
    expect(payload.vehicle).toEqual(vehicle)

    const parsed = parseImportJson(JSON.stringify(payload), [records[0]])
    expect(parsed.validRecords).toHaveLength(2)
    expect(parsed.duplicateIdCount).toBe(1)
    expect(parsed.newRecordCount).toBe(1)
    expect(parsed.invalidRows).toHaveLength(0)
    expect(parsed.prefs.theme).toBe('dark')
    expect(parsed.vehicle).toEqual(vehicle)
  })

  it('accepts legacy v1 raw array backups and rejects invalid JSON', () => {
    const parsed = parseImportJson(JSON.stringify(records))
    expect(parsed.schemaVersion).toBe(1)
    expect(parsed.validRecords).toHaveLength(2)
    expect(() => parseImportJson('{not json')).toThrow(/not valid JSON/i)
  })

  it('escapes quotes properly in RFC 4180 CSV export', () => {
    const csv = buildCsvContent({ records, prefs })
    expect(csv).toContain('"Shell ""Main"""')
    expect(csv).toContain('"15.00"')
    expect(csv.split('\r\n')).toHaveLength(3)
  })
})
