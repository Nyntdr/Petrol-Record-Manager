/**
 * Shared validation rules for FuelTrack Garnus fill-ups, vehicle details, and currency input.
 * Pure functions returning { valid: boolean, errors: Record<string, string> }.
 */

import { distanceToDisplay, formatNumber, volumeToDisplay } from './units.js'

const HAS_CONTROL_CHARS = /[\u0000-\u001F\u007F]/
const DECIMAL_2 = /^\d+(\.\d{1,2})?$/
const DECIMAL_3 = /^\d+(\.\d{1,3})?$/
const DIGITS_ONLY = /^[\s\d]+$/

export const FILLUP_LIMITS = {
  minYear: 1990,
  futureSkewMs: 10 * 60 * 1000,
  maxCost: 1_000_000,
  maxVolumeLiters: 1_000,
  maxOdometerKm: 2_000_000,
  maxStationLength: 80,
  maxFuelTypeLength: 40,
  maxNotesLength: 500
}

export const VEHICLE_LIMITS = {
  minLength: 2,
  maxNickname: 40,
  maxMakeModel: 60,
  maxType: 30
}

export function validateFillupInput({
  date,
  totalCost,
  volume,
  unitPrice = '',
  odometer,
  station = '',
  fuelType = '',
  notes = '',
  distUnit = 'km',
  volUnit = 'L',
  isEditing = false,
  prevRecord = null,
  nextRecord = null,
  allRecordsSorted = [],
  nowMs = Date.now()
}) {
  const errors = {}

  // 1. Date & time
  const dateStr = String(date || '').trim()
  let inputTime = NaN
  if (!dateStr) {
    errors.date = 'Select the date and time of this fill-up.'
  } else {
    const parsed = new Date(dateStr)
    inputTime = parsed.getTime()
    if (!Number.isFinite(inputTime)) {
      errors.date = 'Enter a valid date and time.'
    } else if (parsed.getFullYear() < FILLUP_LIMITS.minYear) {
      errors.date = `Date must be in ${FILLUP_LIMITS.minYear} or later.`
    } else if (inputTime > nowMs + FILLUP_LIMITS.futureSkewMs) {
      errors.date = 'Fill-up date and time cannot be in the future.'
    }
  }

  // 2. Total amount paid
  const costStr = String(totalCost ?? '').trim()
  const costVal = Number(costStr)
  if (!costStr || !Number.isFinite(costVal)) {
    errors.totalCost = 'Enter the total amount paid.'
  } else if (costVal <= 0) {
    errors.totalCost = 'Total amount paid must be greater than zero.'
  } else if (costVal > FILLUP_LIMITS.maxCost) {
    errors.totalCost = 'Amount looks unusually high — please double-check.'
  } else if (!DECIMAL_2.test(costStr)) {
    errors.totalCost = 'Use up to 2 decimal places.'
  }

  // 3. Fuel volume
  const volStr = String(volume ?? '').trim()
  const volVal = Number(volStr)
  const maxVolDisp = volumeToDisplay(FILLUP_LIMITS.maxVolumeLiters, volUnit)
  if (!volStr || !Number.isFinite(volVal)) {
    errors.volume = 'Enter the fuel volume.'
  } else if (volVal <= 0) {
    errors.volume = 'Fuel volume must be greater than zero.'
  } else if (volVal > maxVolDisp) {
    errors.volume = `Volume cannot exceed ${Math.round(maxVolDisp)} ${volUnit} for one fill-up.`
  } else if (!DECIMAL_3.test(volStr)) {
    errors.volume = 'Use up to 3 decimal places.'
  }

  // 4. Optional unit price
  const priceStr = String(unitPrice ?? '').trim()
  if (priceStr) {
    const priceVal = Number(priceStr)
    if (!Number.isFinite(priceVal) || priceVal <= 0) {
      errors.unitPrice = 'Unit price must be greater than zero.'
    } else if (!DECIMAL_3.test(priceStr)) {
      errors.unitPrice = 'Use up to 3 decimal places.'
    } else if (!errors.totalCost && !errors.volume) {
      const expected = volVal * priceVal
      const tolerance = Math.max(1.0, costVal * 0.03)
      if (Math.abs(expected - costVal) > tolerance) {
        errors.unitPrice = 'Unit price does not match total ÷ volume.'
      }
    }
  }

  // 5. Odometer reading (including chronological/neighbor checks)
  const odoStr = String(odometer ?? '').trim()
  const odoVal = Number(odoStr)
  const maxOdoDisp = distanceToDisplay(FILLUP_LIMITS.maxOdometerKm, distUnit)
  if (!odoStr || !Number.isFinite(odoVal) || odoVal < 0) {
    errors.odometer = 'Enter a valid non-negative odometer reading.'
  } else if (odoVal > maxOdoDisp) {
    errors.odometer = 'Odometer reading looks unusually high — please double-check.'
  } else if (isEditing) {
    if (prevRecord) {
      const prevDisp = distanceToDisplay(prevRecord.odometer, distUnit)
      if (odoVal < prevDisp) {
        errors.odometer = `Must be at least ${formatNumber(prevDisp, 1)} ${distUnit} (previous entry).`
      }
    }
    if (!errors.odometer && nextRecord) {
      const nextDisp = distanceToDisplay(nextRecord.odometer, distUnit)
      if (odoVal > nextDisp) {
        errors.odometer = `Must be at most ${formatNumber(nextDisp, 1)} ${distUnit} (next entry).`
      }
    }
  } else if (prevRecord && Number.isFinite(inputTime)) {
    const latestTime = new Date(prevRecord.date).getTime()
    const isEarlier = Number.isFinite(latestTime) && inputTime < latestTime
    if (!isEarlier) {
      const prevDisp = distanceToDisplay(prevRecord.odometer, distUnit)
      if (odoVal <= prevDisp) {
        errors.odometer = `Must be greater than ${formatNumber(prevDisp, 1)} ${distUnit} (or set an earlier date).`
      }
    } else if (allRecordsSorted.length > 0) {
      // Check nearest chronological neighbors for backdated entries
      const byDate = allRecordsSorted
        .slice()
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      let before = null
      let after = null
      for (const rec of byDate) {
        const t = new Date(rec.date).getTime()
        if (!Number.isFinite(t)) continue
        if (t <= inputTime) before = rec
        else if (!after) after = rec
      }
      if (before) {
        const beforeDisp = distanceToDisplay(before.odometer, distUnit)
        if (odoVal < beforeDisp) {
          errors.odometer = `For this date, odometer should be at least ${formatNumber(beforeDisp, 1)} ${distUnit}.`
        }
      }
      if (!errors.odometer && after) {
        const afterDisp = distanceToDisplay(after.odometer, distUnit)
        if (odoVal > afterDisp) {
          errors.odometer = `For this date, odometer should be at most ${formatNumber(afterDisp, 1)} ${distUnit}.`
        }
      }
    }
  }

  // 6. Optional text fields
  const stationStr = String(station ?? '').trim()
  if (stationStr.length > FILLUP_LIMITS.maxStationLength) {
    errors.station = `Keep station name under ${FILLUP_LIMITS.maxStationLength} characters.`
  } else if (HAS_CONTROL_CHARS.test(stationStr)) {
    errors.station = 'Station name contains invalid characters.'
  }

  const fuelTypeStr = String(fuelType ?? '').trim()
  if (fuelTypeStr.length > FILLUP_LIMITS.maxFuelTypeLength) {
    errors.fuelType = `Keep fuel type under ${FILLUP_LIMITS.maxFuelTypeLength} characters.`
  } else if (HAS_CONTROL_CHARS.test(fuelTypeStr)) {
    errors.fuelType = 'Fuel type contains invalid characters.'
  }

  const notesStr = String(notes ?? '')
  if (notesStr.length > FILLUP_LIMITS.maxNotesLength) {
    errors.notes = `Keep notes under ${FILLUP_LIMITS.maxNotesLength} characters.`
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors
  }
}

export function validateVehicleInput({ nickname = '', makeModel = '', type = '' }) {
  const errors = {}

  const nick = String(nickname ?? '').trim()
  if (nick) {
    if (nick.length < VEHICLE_LIMITS.minLength) {
      errors.nickname = `Use at least ${VEHICLE_LIMITS.minLength} characters or leave blank.`
    } else if (nick.length > VEHICLE_LIMITS.maxNickname) {
      errors.nickname = `Keep nickname under ${VEHICLE_LIMITS.maxNickname} characters.`
    } else if (HAS_CONTROL_CHARS.test(nick)) {
      errors.nickname = 'Nickname contains invalid characters.'
    }
  }

  const make = String(makeModel ?? '').trim()
  if (make) {
    if (make.length < VEHICLE_LIMITS.minLength) {
      errors.makeModel = `Use at least ${VEHICLE_LIMITS.minLength} characters or leave blank.`
    } else if (make.length > VEHICLE_LIMITS.maxMakeModel) {
      errors.makeModel = `Keep make / model under ${VEHICLE_LIMITS.maxMakeModel} characters.`
    } else if (HAS_CONTROL_CHARS.test(make)) {
      errors.makeModel = 'Make / model contains invalid characters.'
    }
  }

  const vehType = String(type ?? '').trim()
  if (vehType) {
    if (vehType.length < VEHICLE_LIMITS.minLength) {
      errors.type = `Use at least ${VEHICLE_LIMITS.minLength} characters or leave blank.`
    } else if (vehType.length > VEHICLE_LIMITS.maxType) {
      errors.type = `Keep vehicle type under ${VEHICLE_LIMITS.maxType} characters.`
    } else if (HAS_CONTROL_CHARS.test(vehType)) {
      errors.type = 'Vehicle type contains invalid characters.'
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors
  }
}

export function validateCurrencySymbol(raw) {
  const value = String(raw ?? '').trim()
  if (!value) return 'Enter a currency symbol or code (e.g. $, CHF, NPR).'
  if (value.length > 8) return 'Keep currency symbol to 8 characters or fewer.'
  if (HAS_CONTROL_CHARS.test(value) || DIGITS_ONLY.test(value)) {
    return 'Enter a valid symbol or code, not numbers only.'
  }
  return null
}
