import { describe, it, expect } from 'vitest'
import { planGrantsFeatured, tierForPlan } from './entitlement-grant'
import { TIER_RANK } from './publishing'

describe('tierForPlan', () => {
  it('maps the lawyer tiers to their stored keys', () => {
    expect(tierForPlan('Basic', 'lawyer')).toBe('basic')
    expect(tierForPlan('Premium', 'lawyer')).toBe('premium')
  })

  it('maps the firm plan to premium, not enterprise or free', () => {
    expect(tierForPlan('Premium', 'chamber')).toBe('premium')
    expect(tierForPlan('Enterprise', 'chamber')).toBe('enterprise')
  })

  it('falls back to free for an unknown plan', () => {
    expect(tierForPlan('Mystery', 'lawyer')).toBe('free')
  })
})

describe('planGrantsFeatured', () => {
  it('gives featured placement to Premium and above only', () => {
    expect(planGrantsFeatured('premium')).toBe(true)
    expect(planGrantsFeatured('enterprise')).toBe(true)
  })

  it('does not give featured placement to Basic — paying is not the entitlement', () => {
    expect(planGrantsFeatured('basic')).toBe(false)
    expect(planGrantsFeatured('free')).toBe(false)
  })
})

describe('tier ranking', () => {
  it('ranks Basic above free and below Premium', () => {
    expect(TIER_RANK.basic).toBeGreaterThan(TIER_RANK.free)
    expect(TIER_RANK.premium).toBeGreaterThan(TIER_RANK.basic)
  })

  it('keeps Enterprise at the top', () => {
    const top = Math.max(...Object.values(TIER_RANK))
    expect(TIER_RANK.enterprise).toBe(top)
  })
})
