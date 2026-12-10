import {
  corporatePostReceived,
  paymentConfirmation,
  corporatePostApproved,
  corporatePostRejected,
  inquiryNotification,
  threadNotice,
  corporatePostInvoice,
  shopOrderConfirmation,
  adBookingReceipt,
  adminNewSubmission,
} from './email-layout'
import { sendTransactionalEmail } from './brevo'

export async function sendCorporatePostReceived(email: string, brandName: string, tier: string) {
  return sendTransactionalEmail({
    to: [{ email }],
    subject: `Corporate Post Received — ${brandName}`,
    htmlContent: corporatePostReceived({ brandName, tier }),
  })
}

export async function sendPaymentConfirmation(email: string, brandName: string, tier: string) {
  return sendTransactionalEmail({
    to: [{ email }],
    subject: `Payment Confirmed — ${brandName}`,
    htmlContent: paymentConfirmation({ brandName, tier }),
  })
}

export async function sendCorporatePostApproved(email: string, brandName: string) {
  return sendTransactionalEmail({
    to: [{ email }],
    subject: `Corporate Post Published — ${brandName}`,
    htmlContent: corporatePostApproved({ brandName }),
  })
}

export async function sendCorporatePostRejected(email: string, brandName: string) {
  return sendTransactionalEmail({
    to: [{ email }],
    subject: `Corporate Post Update — ${brandName}`,
    htmlContent: corporatePostRejected({ brandName }),
  })
}

export async function sendInquiryNotification(params: {
  lawyerEmail: string
  lawyerName: string
  clientName: string
  clientEmail: string
  clientPhone?: string
  message: string
}) {
  return sendTransactionalEmail({
    to: [{ email: params.lawyerEmail, name: params.lawyerName }],
    subject: `New Consultation Request — ${params.clientName}`,
    htmlContent: inquiryNotification(params),
  })
}

export async function sendThreadNotice(params: {
  toEmail: string
  toName: string
  /** The firm or lawyer the client is talking to — not the recipient. */
  providerName: string
  providerRole: 'firm' | 'lawyer'
  audience: 'provider' | 'client'
  kind: 'new' | 'reply' | 'first'
  threadUrl: string
  unclaimed?: boolean
  /** How many files came with the message; the notice never carries them. */
  attachmentCount?: number
}) {
  const subject =
    params.audience === 'provider'
      ? params.kind === 'new'
        ? params.providerRole === 'firm'
          ? 'New inquiry on your firm page'
          : 'New inquiry on your profile'
        : params.providerRole === 'firm'
          ? 'New reply on your firm page'
          : 'New reply on your profile'
      : params.kind === 'first'
        ? 'Your Lawyard conversation'
        : params.providerRole === 'firm'
          ? 'New reply from the firm'
          : 'New reply on Lawyard'

  return sendTransactionalEmail({
    to: [{ email: params.toEmail, name: params.toName }],
    subject,
    htmlContent: threadNotice({
      audience: params.audience,
      kind: params.kind,
      providerName: params.providerName,
      threadUrl: params.threadUrl,
      unclaimed: params.unclaimed,
      attachmentCount: params.attachmentCount,
    }),
  })
}

export async function sendNewsletter(emails: string[], subject: string, html: string) {
  const results = await Promise.allSettled(
    emails.map(email =>
      sendTransactionalEmail({
        to: [{ email }],
        subject,
        htmlContent: html,
      })
    )
  )

  const sent = results.filter(r => r.status === 'fulfilled').length
  const failed = results.filter(r => r.status === 'rejected').length
  return { sent, failed }
}

export async function sendCorporatePostInvoice(email: string, params: {
  brandName: string
  contactName: string
  tierName: string
  amount: number
  reference: string
}) {
  let attachment: { name: string; content: string } | undefined

  try {
    const { generateInvoicePdf } = await import('@/lib/api/invoice-pdf')
    const pdfBuffer = await generateInvoicePdf(params)
    attachment = {
      name: `invoice-${params.reference}.pdf`,
      content: pdfBuffer.toString('base64'),
    }
  } catch {
    // PDF generation failed — fall back to HTML-only email
  }

  return sendTransactionalEmail({
    to: [{ email }],
    subject: `Invoice — Corporate Post (${params.reference})`,
    htmlContent: corporatePostInvoice(params),
    ...(attachment ? { attachment: [attachment] } : {}),
  } as any)
}

export async function sendAdminNewSubmission(brandName: string, title: string) {
  return sendTransactionalEmail({
    to: [{ email: process.env.ADMIN_EMAIL || 'contact@lawyard.org' }],
    subject: `New Corporate Post Submission — ${brandName}`,
    htmlContent: adminNewSubmission({ brandName, title }),
  })
}

export async function sendAdBookingReceipt(params: {
  email: string
  name: string
  reference: string
  amount: number
  placementLabel: string
  size: string
  reportUrl: string
}) {
  return sendTransactionalEmail({
    to: [{ email: params.email }],
    subject: `Ad booking received — ${params.reference}`,
    htmlContent: adBookingReceipt({
      name: params.name,
      reference: params.reference,
      amount: params.amount,
      placementLabel: params.placementLabel,
      size: params.size,
      reportUrl: params.reportUrl,
    }),
  })
}

export async function sendShopOrderConfirmation(params: {
  email: string
  reference: string
  amount: number
  items: { id: string; title: string; quantity: number }[]
  billingDetails?: { firstName?: string } | null
}) {
  return sendTransactionalEmail({
    to: [{ email: params.email }],
    subject: `Order Confirmed — ${params.reference}`,
    htmlContent: shopOrderConfirmation({
      firstName: params.billingDetails?.firstName,
      reference: params.reference,
      amount: params.amount,
      items: params.items,
    }),
  })
}
