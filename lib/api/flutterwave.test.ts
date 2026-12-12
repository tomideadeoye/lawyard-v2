import { describe, it, expect } from 'vitest'
import {
  isValidFlutterwaveSignature,
  toFlutterwaveAmount,
  isFlutterwaveConfigured,
  isCurrencySupported,
  initializeFlutterwavePayment,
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

describe('Currencies the rail must refuse', () => {
  it('bars dollars, as instructed', () => {
    expect(isCurrencySupported('USD')).toBe(false)
    expect(isCurrencySupported('usd')).toBe(false)
  })

  it('leaves the other supported currencies alone', () => {
    expect(isCurrencySupported('GBP')).toBe(true)
    expect(isCurrencySupported('CAD')).toBe(true)
    expect(isCurrencySupported('EUR')).toBe(true)
  })

  it('refuses a dollar charge before it touches the network', async () => {
    let called = false
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async () => {
      called = true
      throw new Error('network must not be reached')
    }) as typeof fetch
    try {
      const result = await initializeFlutterwavePayment({
        txRef: 'LWY-TEST',
        amount: 727,
        currency: 'USD',
        email: 'nobody@example.com',
        redirectUrl: 'https://directory.lawyard.org/pricing',
        title: 'Firm plan',
        meta: {},
      })
      expect(result.status).toBe(false)
      expect(result.message).toMatch(/invoice/i)
      expect(called).toBe(false)
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})
