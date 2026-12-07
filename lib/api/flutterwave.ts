import crypto from 'crypto'

/**
 * Flutterwave, second rail.
 *
 * Paystack cannot take dollars on this account (a live test returns "Currency
 * not supported by merchant"), and Tobi's rule is that a firm outside Nigeria
 * pays the dollar equivalent of the ₦1,000,000 firm plan. Paystack keeps the
 * naira; this collects the dollar side.
 *
 * Nothing here runs until all three keys exist. A half-configured rail must
 * fail closed: an unset secret would otherwise mean an unverified webhook.
 */

// Overridable so the rail can be exercised end to end against a stub. In
// production the variable is unset and this is Flutterwave.
const FLW_API = process.env.FLUTTERWAVE_API_BASE || 'https://api.flutterwave.com/v3'

export const FLUTTERWAVE_CURRENCIES = ['USD', 'GBP', 'CAD', 'EUR'] as const
export type FlutterwaveCurrency = (typeof FLUTTERWAVE_CURRENCIES)[number]

export function isFlutterwaveConfigured(): boolean {
  return Boolean(
    process.env.FLUTTERWAVE_SECRET_KEY &&
      process.env.FLUTTERWAVE_WEBHOOK_HASH &&
      process.env.FLUTTERWAVE_PUBLIC_KEY
  )
}

interface InitializeInput {
  txRef: string
  amount: number
  currency: FlutterwaveCurrency
  email: string
  name?: string
  redirectUrl: string
  title: string
  meta: Record<string, unknown>
}

export interface FlutterwaveInitResponse {
  status: boolean
  message: string
  data?: { link: string }
}

/**
 * Amounts go in as a decimal in the currency's major unit. Flutterwave accepts
 * a string or number; a number is rounded to two places so a converted naira
 * figure cannot arrive as 645.1612903225806.
 */
export function toFlutterwaveAmount(amount: number): number {
  return Math.round(amount * 100) / 100
}

export async function initializeFlutterwavePayment(
  input: InitializeInput
): Promise<FlutterwaveInitResponse> {
  const res = await fetch(`${FLW_API}/payments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.FLUTTERWAVE_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      tx_ref: input.txRef,
      amount: toFlutterwaveAmount(input.amount),
      currency: input.currency,
      redirect_url: input.redirectUrl,
      customer: { email: input.email, name: input.name },
      customizations: { title: input.title, description: input.title },
      meta: input.meta,
    }),
  })

  return res.json()
}

export interface FlutterwaveVerifyResponse {
  status: boolean
  message: string
  data?: {
    id: number
    tx_ref: string
    status: string
    amount: number
    currency: string
    customer?: { email?: string }
  }
}

/**
 * Verify by our own reference rather than the numeric id the webhook carries:
 * the reference is what our transaction row is keyed on, so a mismatch is
 * caught here instead of granting an entitlement against the wrong payment.
 */
export async function verifyFlutterwaveTransaction(
  txRef: string
): Promise<FlutterwaveVerifyResponse> {
  const res = await fetch(
    `${FLW_API}/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`,
    { headers: { Authorization: `Bearer ${process.env.FLUTTERWAVE_SECRET_KEY}` } }
  )

  return res.json()
}

/**
 * v3 sends the secret hash itself in `verif-hash`. Compared in constant time so
 * a wrong guess cannot be timed; a missing header or an unset hash is a refusal,
 * never a pass.
 */
export function isValidFlutterwaveSignature(
  header: string | null,
  secretHash: string | undefined
): boolean {
  if (!header || !secretHash) return false

  const a = Buffer.from(header)
  const b = Buffer.from(secretHash)
  if (a.length !== b.length) return false

  return crypto.timingSafeEqual(a, b)
}
