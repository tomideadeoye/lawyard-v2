'use client'

import { useState } from 'react'
import { useFormStatus } from 'react-dom'
import { Button } from '@/components/ui/button'
import { createInternationalPayment } from '@/app/directory/actions/payments'

function Submit({ label, recommended }: { label: string; recommended: boolean }) {
  const { pending } = useFormStatus()

  return (
    <Button
      type="submit"
      disabled={pending}
      className={`h-11 w-full rounded-lg text-sm font-semibold transition-colors ${
        recommended
          ? 'border border-transparent bg-brand text-brand-foreground hover:bg-brand/90'
          : 'border border-stone-300 bg-transparent text-stone-700 hover:border-brand hover:text-brand-muted dark:border-white/15 dark:text-neutral-300 dark:hover:border-brand-muted'
      }`}
    >
      {pending ? 'Redirecting...' : label}
    </Button>
  )
}

/**
 * The dollar side of the firm plan. Paystack cannot take dollars on this
 * account, so a firm outside Nigeria pays the equivalent through Flutterwave.
 * Hidden entirely when the rail is not configured — an option that errors on
 * click is worse than no option.
 */
export function InternationalPayButton({
  planName,
  chamberId,
  amountUsd,
  currency = 'USD',
  recommended = false,
}: {
  planName: string
  chamberId: string
  amountUsd: number
  currency?: string
  recommended?: boolean
}) {
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      className="w-full space-y-2"
      action={async (formData: FormData) => {
        setError(null)
        const result = await createInternationalPayment(formData)
        if (result.authorization_url) {
          window.location.href = result.authorization_url
          return
        }
        setError(result.error ?? 'Could not start the card payment.')
      }}
    >
      <input type="hidden" name="plan_name" value={planName} />
      <input type="hidden" name="chamber_id" value={chamberId} />
      <input type="hidden" name="currency" value={currency} />
      <Submit
        label={`Pay $${amountUsd.toLocaleString('en-US')} by card`}
        recommended={recommended}
      />
      {error && <p className="text-[11px] leading-relaxed text-red-600">{error}</p>}
    </form>
  )
}
