'use server'

import { createClient, createServiceRoleClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { canBeContacted } from '@/lib/directory/publishing'

export interface ServiceRequestInput {
  lawyerId: string
  clientName: string
  clientEmail: string
  clientPhone?: string
  serviceType: string
  scope: string
  budget?: string
  preferredDate?: string
  message?: string
}

/**
 * Create a structured service request.
 *
 * There is no fee. Lawyard is discovery only: holding a client's money to pass
 * a brief to a lawyer would make the platform an intermediary between them, and
 * the December review ruled that out. The request goes straight to `requested`.
 */
export async function createServiceRequest(input: ServiceRequestInput) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return { error: 'Please sign in to request a service' }

  if (!input.lawyerId || !input.serviceType || !input.scope) {
    return { error: 'Please complete the service type and scope' }
  }
  if (input.lawyerId === user.id) {
    return { error: 'You cannot request a service from your own listing' }
  }

  const { data: owner } = await supabase
    .from('profiles')
    .select('subscription_tier')
    .eq('id', input.lawyerId)
    .maybeSingle()

  if (!canBeContacted(owner?.subscription_tier)) {
    return { error: 'This lawyer is on the Basic listing, which does not include direct contact.' }
  }

  const sbAdmin = createServiceRoleClient()
  const { data: request, error: insertError } = await sbAdmin
    .from('service_requests')
    .insert({
      client_id: user.id,
      lawyer_id: input.lawyerId,
      client_name: input.clientName,
      client_email: input.clientEmail,
      client_phone: input.clientPhone || null,
      service_type: input.serviceType,
      scope: input.scope,
      budget: input.budget || null,
      preferred_date: input.preferredDate || null,
      message: input.message || null,
      status: 'requested',
    })
    .select('id')
    .single()

  if (insertError || !request) {
    return { error: insertError?.message || 'Could not create the service request' }
  }

  revalidatePath('/directory/dashboard/bookings')
  return { ok: true, id: request.id }
}

/**
 * Confirm a legacy paid request. New requests carry no fee, but rows created
 * before the fee was removed still resolve through the verify path.
 */
export async function confirmServiceRequest(reference: string) {
  const sbAdmin = createServiceRoleClient()
  const { data: req } = await sbAdmin
    .from('service_requests')
    .select('id, status')
    .eq('payment_reference', reference)
    .maybeSingle()

  if (!req || req.status !== 'pending_payment') return

  await sbAdmin
    .from('service_requests')
    .update({ status: 'requested', updated_at: new Date().toISOString() })
    .eq('id', req.id)
}

export async function getServiceRequestsForLawyer() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const { data, error } = await supabase
    .from('service_requests')
    .select('*')
    .eq('lawyer_id', user.id)
    .order('created_at', { ascending: false })

  if (error) return { error: error.message }
  return { data: data ?? [] }
}

export async function getServiceRequestsForClient() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const { data, error } = await supabase
    .from('service_requests')
    .select('*, lawyer:lawyers(name, image_url, role)')
    .eq('client_id', user.id)
    .order('created_at', { ascending: false })

  if (error) return { error: error.message }
  return { data: data ?? [] }
}

export async function respondToServiceRequest(
  requestId: string,
  status: 'accepted' | 'declined' | 'completed'
) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const { error } = await supabase
    .from('service_requests')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', requestId)
    .eq('lawyer_id', user.id)

  if (error) return { error: error.message }

  revalidatePath('/dashboard/bookings')
  return { success: true }
}
