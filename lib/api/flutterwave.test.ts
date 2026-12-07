import { describe, it, expect } from 'vitest'
import {
  isValidFlutterwaveSignature,
  toFlutterwaveAmount,
  isFlutterwaveConfigured,
} from './flutterwave'

describe('Flutterwave webhook signature', () => {
  it('accepts the exact secret hash', () => {
    expect(isValidFlutterwaveSignature('abc123', 'abc123')).toBe(true)
  })

  it('rejects a different hash of the same length', () => {
    expect(isValidFlutterwaveSignature('abc124', 'abc123')).toBe(false)
  })

  it('rejects a hash of a different length without throwing', () => {
    expect(isValidFlutterwaveSignature('abc', 'abc123')).toBe(false)
  })

  it('rejects a missing header', () => {
    expect(isValidFlutterwaveSignature(null, 'abc123')).toBe(false)
  })

  it('rejects when the secret is unset — a half-configured rail must fail closed', () => {
    expect(isValidFlutterwaveSignature('abc123', undefined)).toBe(false)
  })
})

describe('Flutterwave amounts', () => {
  it('rounds a converted naira figure to two decimals', () => {
    expect(toFlutterwaveAmount(645.1612903225806)).toBe(645.16)
  })

  it('leaves a whole number alone', () => {
    expect(toFlutterwaveAmount(645)).toBe(645)
  })
})

describe('Flutterwave configuration', () => {
  it('is not configured without all three keys', () => {
    expect(isFlutterwaveConfigured()).toBe(false)
  })
})
