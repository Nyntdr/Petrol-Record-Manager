/**
 * FuelTrack Backup, Restore & CSV Export Service.
 *
 * JSON v2 format includes:
 *   schemaVersion, app, exportedAt, units ({ distance: 'km', volume: 'L' }),
 *   prefs, recordsViewMode, records (canonical metric).
 *
 * Also supports importing legacy v1 raw JSON arrays.
 */

import { computeCalculatedRecords } from './calculator.js'
import { normalizePrefs } from './migration.js'
import {
  distanceToCanonical,
  distanceToDisplay,
  formatEfficiencyValue,
  generateId,
  pricePerVolumeToDisplay,
  toLocalDateKey,
  volumeToCanonical,
  volumeToDisplay
} from './units.js'

export const BACKUP_SCHEMA_VERSION = 2

export function buildJsonBackupPayload({ records, prefs, recordsViewMode = 'cards', vehicle = null }) {
  const payload = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    app: 'FuelTrack',
    exportedAt: new Date().toISOString(),
    units: {
      distance: 'km',
      volume: 'L'
    },
    prefs: normalizePrefs(prefs),
    recordsViewMode: recordsViewMode === 'table' ? 'table' : 'cards',
    records: records.map((r) => ({
      id: String(r.id),
      date: String(r.date),
      odometer: Number(r.odometer),
      volume: Number(r.volume),
      totalCost: Number(r.totalCost),
      isFullTank: Boolean(r.isFullTank),
      station: String(r.station || ''),
      notes: String(r.notes || ''),
      fuelType: String(r.fuelType || '')
    }))
  }
  if (vehicle && (vehicle.nickname || vehicle.makeModel || vehicle.type)) {
    payload.vehicle = {
      nickname: String(vehicle.nickname || '').trim(),
      makeModel: String(vehicle.makeModel || '').trim(),
      type: String(vehicle.type || '').trim()
    }
  }
  return payload
}

export function triggerDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportJsonBackup({ records, prefs, recordsViewMode, vehicle }) {
  const payload = buildJsonBackupPayload({ records, prefs, recordsViewMode, vehicle })
  const filename = `fueltrack_backup_${toLocalDateKey(new Date())}.json`
  triggerDownload(JSON.stringify(payload, null, 2), filename, 'application/json;charset=utf-8')
  return { filename, exportedAt: payload.exportedAt }
}

export function buildCsvContent({ records, prefs }) {
  const calcRecords = computeCalculatedRecords(records)
  const distUnit = prefs.distanceUnit
  const volUnit = prefs.volumeUnit
  const curr = prefs.currencySymbol

  const headers = [
    'ID',
    'Date',
    `Odometer (${distUnit})`,
    `Distance Delta (${distUnit})`,
    'Time Interval (Days)',
    `Volume (${volUnit})`,
    `Total Cost (${curr})`,
    `Unit Price (${curr}/${volUnit})`,
    'Is Full Tank',
    'Fuel Efficiency',
    'Efficiency Unit',
    'Fuel Type',
    'Station',
    'Notes'
  ]

  const escapeCsv = (val) => {
    const str = String(val === null || val === undefined ? '' : val)
    return `"${str.replace(/"/g, '""')}"`
  }

  const rows = [headers.map(escapeCsv).join(',')]

  for (const rec of calcRecords) {
    const eff = formatEfficiencyValue(rec, prefs.efficiencyFormat)
    const effVal = eff.value !== undefined ? (prefs.efficiencyFormat === 'MPG' ? eff.value.toFixed(1) : eff.value.toFixed(2)) : eff.text
    const effUnit = eff.unit || ''

    const row = [
      rec.id,
      rec.date,
      distanceToDisplay(rec.odometer, distUnit).toFixed(1),
      distanceToDisplay(rec.deltaOdo || 0, distUnit).toFixed(1),
      rec.daysSinceLast !== null && rec.daysSinceLast !== undefined ? rec.daysSinceLast.toFixed(2) : '',
      volumeToDisplay(rec.volume, volUnit).toFixed(2),
      rec.totalCost.toFixed(2),
      pricePerVolumeToDisplay(rec.unitPrice || 0, volUnit).toFixed(2),
      rec.isFullTank ? 'TRUE' : 'FALSE',
      effVal,
      effUnit,
      rec.fuelType || '',
      rec.station || '',
      rec.notes || ''
    ]

    rows.push(row.map(escapeCsv).join(','))
  }

  return rows.join('\r\n')
}

export function exportCsvBackup({ records, prefs }) {
  const csv = buildCsvContent({ records, prefs })
  const filename = `fueltrack_records_${toLocalDateKey(new Date())}.csv`
  triggerDownload(csv, filename, 'text/csv;charset=utf-8;')
  return filename
}

/**
 * Parse and validate an imported JSON backup string.
 * Supports both v2 structured objects and legacy raw record arrays.
 */
export function parseImportJson(jsonText, existingRecords = []) {
  let parsed
  try {
    parsed = JSON.parse(jsonText)
  } catch {
    throw new Error('The selected file is not valid JSON.')
  }

  let candidateRecords = []
  let importedPrefs = null
  let importedViewMode = null
  let importedVehicle = null
  let schemaVersion = 1
  let sourceUnits = { distance: 'km', volume: 'L' }

  if (Array.isArray(parsed)) {
    candidateRecords = parsed
  } else if (parsed && typeof parsed === 'object' && Array.isArray(parsed.records)) {
    candidateRecords = parsed.records
    schemaVersion = Number(parsed.schemaVersion) || 1
    if (parsed.units && typeof parsed.units === 'object') {
      sourceUnits = {
        distance: parsed.units.distance === 'miles' ? 'miles' : 'km',
        volume: parsed.units.volume === 'gal' ? 'gal' : 'L'
      }
    }
    if (parsed.prefs && typeof parsed.prefs === 'object') {
      importedPrefs = normalizePrefs(parsed.prefs)
    }
    if (parsed.recordsViewMode === 'cards' || parsed.recordsViewMode === 'table') {
      importedViewMode = parsed.recordsViewMode
    }
    if (parsed.vehicle && typeof parsed.vehicle === 'object') {
      importedVehicle = {
        nickname: String(parsed.vehicle.nickname || '').trim(),
        makeModel: String(parsed.vehicle.makeModel || '').trim(),
        type: String(parsed.vehicle.type || '').trim()
      }
    }
  } else {
    throw new Error('Backup format not recognized. Expected a FuelTrack JSON backup or records array.')
  }

  const existingIds = new Set(existingRecords.map((r) => String(r.id)))
  const existingSignatures = new Set(
    existingRecords.map((r) => `${String(r.date).split('T')[0]}|${Math.round(Number(r.odometer))}|${Number(r.totalCost).toFixed(2)}`)
  )

  const validRecords = []
  const invalidRows = []
  let duplicateIdCount = 0
  let likelyDuplicateCount = 0
  const seenImportIds = new Set()

  candidateRecords.forEach((item, index) => {
    if (!item || typeof item !== 'object') {
      invalidRows.push({ index: index + 1, reason: 'Entry is not an object.' })
      return
    }

    const rawOdo = Number(item.odometer)
    const rawVol = Number(item.volume)
    const rawCost = Number(item.totalCost)
    const date = typeof item.date === 'string' ? item.date.trim() : ''

    if (!date) {
      invalidRows.push({ index: index + 1, reason: 'Missing date.' })
      return
    }
    if (!Number.isFinite(rawOdo) || rawOdo < 0) {
      invalidRows.push({ index: index + 1, reason: 'Invalid odometer reading.' })
      return
    }
    if (!Number.isFinite(rawVol) || rawVol <= 0) {
      invalidRows.push({ index: index + 1, reason: 'Fuel volume must be greater than zero.' })
      return
    }
    if (!Number.isFinite(rawCost) || rawCost <= 0) {
      invalidRows.push({ index: index + 1, reason: 'Total cost must be greater than zero.' })
      return
    }

    const odoKm = distanceToCanonical(rawOdo, sourceUnits.distance)
    const volL = volumeToCanonical(rawVol, sourceUnits.volume)
    let id = item.id ? String(item.id) : generateId()
    if (seenImportIds.has(id)) {
      id = generateId()
    }
    seenImportIds.add(id)

    const isExactDuplicate = existingIds.has(id)
    const sig = `${date.split('T')[0]}|${Math.round(odoKm)}|${rawCost.toFixed(2)}`
    const isLikelyDuplicate = !isExactDuplicate && existingSignatures.has(sig)

    if (isExactDuplicate) duplicateIdCount += 1
    if (isLikelyDuplicate) likelyDuplicateCount += 1

    validRecords.push({
      id,
      date,
      odometer: odoKm,
      volume: volL,
      totalCost: rawCost,
      isFullTank: Boolean(item.isFullTank),
      station: String(item.station || '').trim(),
      notes: String(item.notes || '').trim(),
      fuelType: String(item.fuelType || '').trim()
    })
  })

  if (validRecords.length === 0) {
    throw new Error('No valid fuel records were found in this file.')
  }

  return {
    schemaVersion,
    exportedAt: parsed?.exportedAt || null,
    validRecords,
    invalidRows,
    duplicateIdCount,
    likelyDuplicateCount,
    newRecordCount: Math.max(0, validRecords.length - duplicateIdCount),
    prefs: importedPrefs,
    recordsViewMode: importedViewMode,
    vehicle: importedVehicle
  }
}

export function getSampleRecords() {
  return [
    {
      id: 'sample_01',
      date: '2026-09-05T08:30',
      odometer: 44500.0,
      volume: 42.0,
      totalCost: 67.20,
      isFullTank: true,
      station: 'Shell Central',
      notes: 'Baseline full tank — city commute',
      fuelType: 'Petrol'
    },
    {
      id: 'sample_02',
      date: '2026-09-14T17:15',
      odometer: 45020.0,
      volume: 38.5,
      totalCost: 61.60,
      isFullTank: true,
      station: 'BP Highway 1',
      notes: 'Weekend road trip (520 km traveled)',
      fuelType: 'Petrol'
    },
    {
      id: 'sample_03',
      date: '2026-09-22T12:45',
      odometer: 45280.0,
      volume: 18.0,
      totalCost: 29.16,
      isFullTank: false,
      station: 'TotalEnergies',
      notes: 'Quick partial top-up before mountain pass',
      fuelType: 'Petrol'
    },
    {
      id: 'sample_04',
      date: '2026-10-01T09:00',
      odometer: 45710.0,
      volume: 34.2,
      totalCost: 55.40,
      isFullTank: true,
      station: 'Shell Central',
      notes: 'Filled to full (mileage combines previous partial)',
      fuelType: 'Petrol'
    }
  ]
}
