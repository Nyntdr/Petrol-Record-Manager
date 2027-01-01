import { describe, expect, it } from 'vitest'
import {
  validateCurrencySymbol,
  validateFillupInput,
  validateVehicleInput
} from '../src/services/validation.js'

const FIXED_NOW = new Date('2027-01-01T12:00:00').getTime()

describe('validateFillupInput', () => {
  it('accepts a valid fill-up', () => {
    const res = validateFillupInput({
      date: '2027-01-01T10:30',
      totalCost: '52.80',
      volume: '33.00',
      unitPrice: '1.60',
      odometer: '45280',
      station: 'Shell Central',
      fuelType: 'Petrol',
      notes: 'City driving',
      nowMs: FIXED_NOW
    })
    expect(res.valid).toBe(true)
    expect(res.errors).toEqual({})
  })

  it('rejects future dates, pre-1990 dates, bad decimals, and mismatched unit price', () => {
    const res = validateFillupInput({
      date: '2027-01-02T10:00',
      totalCost: '52.899',
      volume: '20.1234',
      unitPrice: '5.00',
      odometer: '-10',
      nowMs: FIXED_NOW
    })
    expect(res.valid).toBe(false)
    expect(res.errors.date).toMatch(/future/i)
    expect(res.errors.totalCost).toMatch(/2 decimal/i)
    expect(res.errors.volume).toMatch(/3 decimal/i)
    expect(res.errors.odometer).toMatch(/non-negative/i)

    const pre1990 = validateFillupInput({
      date: '1989-12-31T10:00',
      totalCost: '50',
      volume: '25',
      unitPrice: '2.00',
      odometer: '100',
      nowMs: FIXED_NOW
    })
    expect(pre1990.errors.date).toMatch(/1990/)

    const mismatch = validateFillupInput({
      date: '2027-01-01T10:00',
      totalCost: '50',
      volume: '25',
      unitPrice: '3.50',
      odometer: '100',
      nowMs: FIXED_NOW
    })
    expect(mismatch.errors.unitPrice).toMatch(/match/i)
  })

  it('enforces odometer bounds for new, backdated, and edited entries', () => {
    const prev = { id: '1', date: '2026-12-20T09:00', odometer: 45000 }
    const next = { id: '3', date: '2026-12-30T09:00', odometer: 45600 }

    const tooLowNew = validateFillupInput({
      date: '2027-01-01T10:00',
      totalCost: '40',
      volume: '25',
      odometer: '44900',
      prevRecord: prev,
      nowMs: FIXED_NOW
    })
    expect(tooLowNew.errors.odometer).toMatch(/greater than/i)

    const backdatedOutOfOrder = validateFillupInput({
      date: '2026-12-25T10:00',
      totalCost: '40',
      volume: '25',
      odometer: '45800',
      prevRecord: next,
      allRecordsSorted: [prev, next],
      nowMs: FIXED_NOW
    })
    expect(backdatedOutOfOrder.errors.odometer).toMatch(/at most/i)

    const editTooHigh = validateFillupInput({
      date: '2026-12-25T10:00',
      totalCost: '40',
      volume: '25',
      odometer: '45700',
      isEditing: true,
      prevRecord: prev,
      nextRecord: next,
      nowMs: FIXED_NOW
    })
    expect(editTooHigh.errors.odometer).toMatch(/next entry/i)
  })

  it('rejects overly long optional station, fuel type, and notes', () => {
    const res = validateFillupInput({
      date: '2027-01-01T10:00',
      totalCost: '30',
      volume: '20',
      odometer: '100',
      station: 'x'.repeat(81),
      fuelType: 'y'.repeat(41),
      notes: 'z'.repeat(501),
      nowMs: FIXED_NOW
    })
    expect(res.errors.station).toBeTruthy()
    expect(res.errors.fuelType).toBeTruthy()
    expect(res.errors.notes).toBeTruthy()
  })
})

describe('validateVehicleInput & validateCurrencySymbol', () => {
  it('allows blank optional vehicle fields and validates non-empty ones', () => {
    expect(validateVehicleInput({}).valid).toBe(true)
    expect(validateVehicleInput({ nickname: 'Daily', makeModel: 'Honda Civic', type: 'Sedan' }).valid).toBe(true)

    const bad = validateVehicleInput({ nickname: 'A', makeModel: 'B'.repeat(61), type: 'C' })
    expect(bad.valid).toBe(false)
    expect(bad.errors.nickname).toMatch(/at least 2/i)
    expect(bad.errors.makeModel).toMatch(/under 60/i)
    expect(bad.errors.type).toMatch(/at least 2/i)
  })

  it('validates custom currency symbols', () => {
    expect(validateCurrencySymbol('CHF')).toBeNull()
    expect(validateCurrencySymbol('NPR')).toBeNull()
    expect(validateCurrencySymbol('')).toBeTruthy()
    expect(validateCurrencySymbol('123')).toBeTruthy()
    expect(validateCurrencySymbol('TOOLONGCURR')).toBeTruthy()
  })
})
