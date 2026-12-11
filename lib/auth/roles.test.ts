import { describe, expect, it } from 'vitest'
import { canPublishWithoutReview, isNewsroomAccount, isStaffRole } from './roles'

describe('newsroom roles', () => {
  it('admits admin and writer to the newsroom, and nobody else', () => {
    expect(isStaffRole('admin')).toBe(true)
    expect(isStaffRole('writer')).toBe(true)
    for (const role of ['lawyer', 'client', 'chamber', '', null, undefined]) {
      expect(isStaffRole(role)).toBe(false)
    }
  })

  it('reserves direct publication for the platform operator', () => {
    expect(canPublishWithoutReview('admin')).toBe(true)
    expect(canPublishWithoutReview('writer')).toBe(false)
  })

  it('identifies accounts whose home is the newsroom', () => {
    expect(isNewsroomAccount('writer')).toBe(true)
    expect(isNewsroomAccount('admin')).toBe(false)
    expect(isNewsroomAccount('lawyer')).toBe(false)
  })
})
