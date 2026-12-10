/**
 * Bank details printed on invoices and invoice emails.
 *
 * These were hard-coded as `GTBank · 0123456789` — a placeholder that reads as a
 * real account, on a document that asks someone to send money. An invoice that
 * names the wrong account is worse than an invoice that names none, so the block
 * is rendered only when the details are configured.
 *
 * Set INVOICE_BANK_NAME, INVOICE_ACCOUNT_NUMBER and optionally
 * INVOICE_COMPANY_NAME; until then invoices simply omit the transfer block.
 */
export type BankDetails = {
  company: string
  bank: string
  account: string
}

export function getBankDetails(): BankDetails | null {
  const bank = process.env.INVOICE_BANK_NAME?.trim()
  const account = process.env.INVOICE_ACCOUNT_NUMBER?.trim()

  if (!bank || !account) return null

  return {
    company: process.env.INVOICE_COMPANY_NAME?.trim() || 'Lawyard',
    bank,
    account,
  }
}
