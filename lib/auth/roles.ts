/**
 * Who may enter the newsroom.
 *
 * The role is read from **auth `app_metadata`**, which only the service role can
 * write. It is deliberately not read from `profiles.role`: that column is
 * editable by whoever owns the row, and a role the user can grant themselves is
 * not a role.
 *
 * Three tiers exist, and the difference between them is not cosmetic:
 *
 *   admin  — platform operator. Everything, including money and verification.
 *   writer — newsroom. Writes and submits; cannot publish, cannot delete other
 *            people's work, cannot see billing or payouts.
 *   lawyer / client / chamber — directory accounts. No newsroom access at all.
 *
 * Publishing was previously gated on `role === 'admin'` in several places,
 * which meant a staff writer could only work by being given the keys to
 * coupons, payouts and lawyer verification. This module is the single
 * definition of "staff" so that mistake cannot be reintroduced one call site
 * at a time.
 */

export const STAFF_ROLES = ['admin', 'writer'] as const
export type StaffRole = (typeof STAFF_ROLES)[number]

/** True for anyone who may write for the publication. */
export function isStaffRole(role: string | null | undefined): boolean {
  return role === 'admin' || role === 'writer'
}

/**
 * True only for the platform operator. A writer's post becomes public through
 * review, never by their own hand — the same rule the directory already applies
 * to lawyer content.
 */
export function canPublishWithoutReview(role: string | null | undefined): boolean {
  return role === 'admin'
}

/** True for an account whose home is the newsroom rather than the directory. */
export function isNewsroomAccount(role: string | null | undefined): boolean {
  return role === 'writer'
}
