// The gate every value from the sandboxed renderer passes through.
import { describe, it, expect } from 'vitest'
import { validId, asString, asBool, sanitizeInsets } from './validate'

describe('validId', () => {
  it('accepts a positive integer only', () => {
    expect(validId(1)).toBe(true)
    expect(validId(0)).toBe(false)
    expect(validId(-1)).toBe(false)
    expect(validId(1.5)).toBe(false)
    expect(validId('1')).toBe(false)
    expect(validId(NaN)).toBe(false)
  })
})

describe('asString / asBool', () => {
  it('coerce anything else to empty / false', () => {
    expect(asString('x')).toBe('x')
    expect(asString(5)).toBe('')
    expect(asString(null)).toBe('')
    expect(asBool(true)).toBe(true)
    expect(asBool('true')).toBe(false)
    expect(asBool(1)).toBe(false)
  })
})

describe('sanitizeInsets', () => {
  it('passes sane numbers through', () => {
    expect(sanitizeInsets({ top: 78, right: 0, bottom: 26, left: 0 })).toEqual({
      top: 78,
      right: 0,
      bottom: 26,
      left: 0
    })
  })

  it('clamps negatives, huge values and non-numbers to the allowed range', () => {
    expect(sanitizeInsets({ top: -5, right: 1e9, bottom: 'x', left: NaN })).toEqual({
      top: 0,
      right: 10000,
      bottom: 0,
      left: 0
    })
  })

  it('fills in a complete set from nothing at all', () => {
    expect(sanitizeInsets(undefined)).toEqual({ top: 0, right: 0, bottom: 0, left: 0 })
    expect(sanitizeInsets('nonsense')).toEqual({ top: 0, right: 0, bottom: 0, left: 0 })
  })
})
