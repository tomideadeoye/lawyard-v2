'use server'

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getAdminClient } from '@/lib/supabase/admin-auth';
import { verifyLawyerAction, rejectLawyerAction, updateLawyerAction, updateArticleAction, deleteArticleAction, updatePodcastAction, deletePodcastAction } from '@/lib/admin/api';
import { IngestError, ingestImage } from '@/lib/media/ingest';
import { publishObjects } from '@/lib/media/publish';
import { headObject, putObject, isConfigured } from '@/lib/media/r2';

/**
 * Ad creatives are the one image an advertiser might legitimately host elsewhere,
 * but a `wp-content` URL is always a leftover: it dies with WordPress and takes
 * a paid banner with it. Refuse it at the door rather than discover it on cutover.
 */
const WORDPRESS_UPLOAD = /^https?:\/\/(www\.)?lawyard\.org\/wp-content\//i;

export async function verifyLawyer(formData: FormData) {
  const id = formData.get('id') as string;
  if (!id) return;
  try {
    await verifyLawyerAction(id);
    revalidatePath('/', 'layout');
  } catch (error) {
    console.error('Failed to verify lawyer:', error);
  }
}

export async function rejectLawyer(formData: FormData) {
  const id = formData.get('id') as string;
  if (!id) return;
  try {
    await rejectLawyerAction(id);
    revalidatePath('/', 'layout');
  } catch (error) {
    console.error('Failed to reject lawyer:', error);
  }
}

export async function updateLawyer(formData: FormData) {
  const id = formData.get('id') as string;
  if (!id) return;
  const name = formData.get('name') as string;
  const role = formData.get('role') as string;
  const location = formData.get('location') as string;
  try {
    await updateLawyerAction(id, { name, role, location });
    revalidatePath('/', 'layout');
  } catch (error) {
    console.error('Failed to update lawyer:', error);
  }
}

export async function toggleArticleStatus(formData: FormData) {
  const id = formData.get('id') as string;
  const status = formData.get('status') as string;
  if (!id || !status) return;
  try {
    await updateArticleAction(id, { status });
    revalidatePath('/', 'layout');
  } catch (error) {
    console.error('Failed to toggle article status:', error);
  }
}

export async function deleteArticle(formData: FormData) {
  const id = formData.get('id') as string;
  if (!id) return redirect('/admin/content');
  try {
    await deleteArticleAction(id);
  } catch (error) {
    console.error('Failed to delete article:', error);
  }
  redirect('/admin/content');
}

export async function togglePodcastStatus(formData: FormData) {
  const id = formData.get('id') as string;
  const status = formData.get('status') as string;
  if (!id || !status) return;
  try {
    await updatePodcastAction(id, { status });
    revalidatePath('/', 'layout');
  } catch (error) {
    console.error('Failed to toggle podcast status:', error);
  }
}

export async function deletePodcast(formData: FormData) {
  const id = formData.get('id') as string;
  if (!id) return redirect('/admin/content?tab=podcasts');
  try {
    await deletePodcastAction(id);
  } catch (error) {
    console.error('Failed to delete podcast:', error);
  }
  redirect('/admin/content?tab=podcasts');
}

export async function approveCorporatePost(formData: FormData) {
  const id = formData.get('id') as string;
  const scheduledDate = formData.get('scheduled_date') as string;
  if (!id) return;
  try {
    const { supabase } = await getAdminClient();
    const { data: article } = await supabase.from('articles').select('title, content, excerpt, featured_image, brand_name').eq('id', id).single();
    if (!article) return;

    const isScheduled = !!scheduledDate;
    const { publishCorporatePostToWordPress } = await import('@/lib/wordpress');
    try {
      await publishCorporatePostToWordPress({
        title: article.title,
        content: article.content,
        excerpt: article.excerpt || '',
        featured_image: article.featured_image,
        status: isScheduled ? 'future' : 'publish',
        ...(isScheduled ? { date_gmt: new Date(scheduledDate).toISOString() } : {}),
      });
    } catch (wpError) {
      console.error('WordPress publish failed:', wpError);
      return;
    }

    const updates: Record<string, any> = { status: 'published', payment_status: 'paid' };
    if (scheduledDate) updates.scheduled_date = scheduledDate;
    await updateArticleAction(id, updates);

    const { sendCorporatePostApproved } = await import('@/lib/api/email');
    const { data: profile } = await supabase.from('articles').select('profiles!inner(email)').eq('id', id).single();
    if (profile) {
      const email = Array.isArray(profile.profiles) ? profile.profiles[0]?.email : (profile.profiles as any)?.email;
      if (email) sendCorporatePostApproved(email, article.brand_name || 'Corporate Post').catch(() => {});
    }

    revalidatePath('/', 'layout');
  } catch (error) {
    console.error('Failed to approve corporate post:', error);
  }
}

export async function rejectCorporatePost(formData: FormData) {
  const id = formData.get('id') as string;
  if (!id) return;
  try {
    await updateArticleAction(id, { status: 'archived' });

    const { sendCorporatePostRejected } = await import('@/lib/api/email');
    const { supabase } = await getAdminClient();
    const { data } = await supabase.from('articles').select('brand_name, profiles!inner(email)').eq('id', id).single();
    if (data) {
      const email = Array.isArray(data.profiles) ? data.profiles[0]?.email : (data.profiles as any)?.email;
      if (email) sendCorporatePostRejected(email, data.brand_name || 'Corporate Post').catch(() => {});
    }

    revalidatePath('/', 'layout');
  } catch (error) {
    console.error('Failed to reject corporate post:', error);
  }
}

export async function createArticle(formData: FormData) {
  const title = formData.get('title') as string;
  const slug = formData.get('slug') as string;
  const content = formData.get('content') as string;
  if (!title || !slug || !content) return;
  const { supabase, user } = await getAdminClient();
  const { error } = await supabase.from('articles').insert([{
    title, slug,
    content,
    excerpt: content.substring(0, 160) + '...',
    author_id: user.id,
    status: 'draft',
  }]);
  if (error) console.error('Failed to create article:', error);
  revalidatePath('/', 'layout');
}

export async function createPodcast(formData: FormData) {
  const title = formData.get('title') as string;
  const media_url = formData.get('media_url') as string;
  const media_type = formData.get('media_type') as string || 'audio';
  const description = formData.get('description') as string || '';
  if (!title || !media_url) return;
  const { supabase, user } = await getAdminClient();
  const { error } = await supabase.from('podcasts').insert([{
    title,
    slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    media_url,
    media_type,
    description,
    author_id: user.id,
    status: 'draft',
  }]);
  if (error) console.error('Failed to create podcast:', error);
  revalidatePath('/', 'layout');
}

export async function createCoupon(formData: FormData) {
  const { supabase } = await getAdminClient();

  const code = (formData.get('code') as string).trim().toUpperCase();
  const discountType = formData.get('discount_type') as string;
  const discountValueRaw = formData.get('discount_value') as string;
  const frequencyDaysRaw = formData.get('frequency_days') as string;
  const maxUsesRaw = formData.get('max_uses') as string;
  const perUserLimitRaw = formData.get('per_user_limit') as string;
  const description = (formData.get('description') as string) || '';

  if (!code || !discountType) return;

  const payload: Record<string, any> = {
    code,
    discount_type: discountType,
    is_active: true,
    description,
  };

  if (discountType === 'percentage') {
    const discountValue = parseInt(discountValueRaw || '0', 10);
    if (!discountValue || discountValue <= 0 || discountValue > 100) return;
    payload.discount_value = discountValue;
  } else {
    payload.discount_value = null;
  }

  if (frequencyDaysRaw) {
    const frequencyDays = parseInt(frequencyDaysRaw, 10);
    if (frequencyDays > 0) payload.frequency_days = frequencyDays;
  }

  if (maxUsesRaw) {
    const maxUses = parseInt(maxUsesRaw, 10);
    if (maxUses > 0) payload.max_uses = maxUses;
  }

  if (perUserLimitRaw) {
    const perUserLimit = parseInt(perUserLimitRaw, 10);
    if (perUserLimit > 0) payload.per_user_limit = perUserLimit;
  }

  const { error } = await supabase.from('coupons').insert([payload]);
  if (error) {
    console.error('Failed to create coupon:', error);
    return;
  }
  revalidatePath('/admin/coupons', 'layout');
}

export async function updateCouponStatus(formData: FormData) {
  const id = formData.get('id') as string;
  const isActive = formData.get('is_active') === 'true';
  const { supabase } = await getAdminClient();

  const { error } = await supabase
    .from('coupons')
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq('id', id);

  if (error) console.error('Failed to update coupon:', error);
  revalidatePath('/admin/coupons', 'layout');
}

export async function updateCoupon(formData: FormData) {
  const { supabase } = await getAdminClient();

  const id = formData.get('id') as string;
  if (!id) return;

  const code = (formData.get('code') as string).trim().toUpperCase();
  const discountType = formData.get('discount_type') as string;
  const discountValueRaw = formData.get('discount_value') as string;
  const frequencyDaysRaw = formData.get('frequency_days') as string;
  const maxUsesRaw = formData.get('max_uses') as string;
  const perUserLimitRaw = formData.get('per_user_limit') as string;
  const description = (formData.get('description') as string) || '';

  if (!code || !discountType) return;

  const payload: Record<string, any> = {
    code,
    discount_type: discountType,
    description,
    updated_at: new Date().toISOString(),
  };

  if (discountType === 'percentage') {
    const discountValue = parseInt(discountValueRaw || '0', 10);
    if (!discountValue || discountValue <= 0 || discountValue > 100) return;
    payload.discount_value = discountValue;
  } else {
    payload.discount_value = null;
  }

  if (frequencyDaysRaw) {
    const frequencyDays = parseInt(frequencyDaysRaw, 10);
    payload.frequency_days = frequencyDays > 0 ? frequencyDays : null;
  } else {
    payload.frequency_days = null;
  }

  if (maxUsesRaw) {
    const maxUses = parseInt(maxUsesRaw, 10);
    payload.max_uses = maxUses > 0 ? maxUses : null;
  } else {
    payload.max_uses = null;
  }

  if (perUserLimitRaw) {
    const perUserLimit = parseInt(perUserLimitRaw, 10);
    payload.per_user_limit = perUserLimit > 0 ? perUserLimit : null;
  } else {
    payload.per_user_limit = null;
  }

  const { error } = await supabase.from('coupons').update(payload).eq('id', id);
  if (error) {
    console.error('Failed to update coupon:', error);
    return;
  }
  revalidatePath('/admin/coupons', 'layout');
}

export async function deleteCoupon(formData: FormData) {
  const id = formData.get('id') as string;
  const { supabase } = await getAdminClient();

  const { error } = await supabase
    .from('coupons')
    .delete()
    .eq('id', id);

  if (error) console.error('Failed to delete coupon:', error);
  revalidatePath('/admin/coupons', 'layout');
}

/** Coerce an optional datetime-local / ISO string into a timestamptz or null. */
function optionalDate(value: FormDataEntryValue | null): string | null {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function optionalInt(value: FormDataEntryValue | null): number | null {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function createAdSlot(formData: FormData) {
  const { supabase } = await getAdminClient();
  const placement = String(formData.get('placement') ?? '');
  const href = String(formData.get('href') ?? '').trim();
  const file = formData.get('image');

  if (!placement || !href) {
    console.error('Ad slot needs a placement and a destination');
    return;
  }

  const common = {
    placement,
    label: String(formData.get('label') ?? '').trim() || 'Advertisement',
    href,
    weight: optionalInt(formData.get('weight')) ?? 0,
    is_active: formData.get('is_active') !== 'false',
    starts_at: optionalDate(formData.get('starts_at')),
    ends_at: optionalDate(formData.get('ends_at')),
  };

  // Upload first, then insert: the row never exists without a usable creative,
  // and the id is generated here so the object can be keyed by it.
  if (file instanceof File && file.size > 0) {
    if (!isConfigured()) redirect('/admin/ads?blocked=nostorage');

    const id = crypto.randomUUID();
    try {
      const { manifest, objects } = await ingestImage({
        bytes: Buffer.from(await file.arrayBuffer()),
        declaredType: file.type,
        alt: String(formData.get('alt') ?? ''),
        target: { kind: 'ad-creative', adId: id },
      });
      await publishObjects(objects, { head: headObject, put: putObject });
      const primary = manifest.variants[0];

      const { error } = await supabase.from('ad_slots').insert({
        ...common,
        id,
        image_url: primary.url,
        image_width: primary.width,
        image_height: primary.height,
        alt: manifest.alt,
      });
      if (error) console.error('Failed to create ad slot:', error);
    } catch (error) {
      if (!(error instanceof IngestError)) console.error('Failed to upload ad creative:', error);
      redirect('/admin/ads?blocked=upload');
    }

    revalidatePath('/admin/ads', 'layout');
    revalidatePath('/', 'layout');
    return;
  }

  const image_url = String(formData.get('image_url') ?? '').trim();
  if (!image_url) {
    console.error('Ad slot needs an image: upload one, or supply a URL');
    redirect('/admin/ads?blocked=noimage');
  }
  if (WORDPRESS_UPLOAD.test(image_url)) {
    redirect('/admin/ads?blocked=hotlink');
  }

  const { error } = await supabase.from('ad_slots').insert({
    ...common,
    image_url,
    alt: String(formData.get('alt') ?? '').trim() || null,
    image_width: optionalInt(formData.get('image_width')),
    image_height: optionalInt(formData.get('image_height')),
  });

  if (error) console.error('Failed to create ad slot:', error);
  revalidatePath('/admin/ads', 'layout');
  revalidatePath('/', 'layout');
}

export async function updateAdSlot(formData: FormData) {
  const id = formData.get('id') as string;
  if (!id) return;
  const { supabase } = await getAdminClient();

  const nextImage = String(formData.get('image_url') ?? '').trim();
  if (WORDPRESS_UPLOAD.test(nextImage)) {
    redirect('/admin/ads?blocked=hotlink');
  }

  const { error } = await supabase
    .from('ad_slots')
    .update({
      label: String(formData.get('label') ?? '').trim() || 'Advertisement',
      image_url: nextImage,
      href: String(formData.get('href') ?? '').trim(),
      alt: String(formData.get('alt') ?? '').trim() || null,
      image_width: optionalInt(formData.get('image_width')),
      image_height: optionalInt(formData.get('image_height')),
      weight: optionalInt(formData.get('weight')) ?? 0,
      starts_at: optionalDate(formData.get('starts_at')),
      ends_at: optionalDate(formData.get('ends_at')),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (error) console.error('Failed to update ad slot:', error);
  revalidatePath('/admin/ads', 'layout');
  revalidatePath('/', 'layout');
}

/**
 * Replace a slot's creative with an uploaded file.
 *
 * This is the write path that keeps a hotlink out of `ad_slots`: the bytes are
 * validated, stripped, converted to WebP and stored under
 * `ads/<ad-id>/creative-<sha1>.webp`, then the row's URL, dimensions and alt are
 * set from the manifest. Returns its errors so the form can show them — a silent
 * failure here is a banner that quietly stops changing.
 */
export async function uploadAdCreative(formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const id = String(formData.get('id') ?? '').trim();
  const file = formData.get('image');

  if (!id) return { ok: false, error: 'Missing ad id' };
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: 'Choose an image first' };
  if (!isConfigured()) return { ok: false, error: 'Media storage is not configured on this environment' };

  const { supabase, user } = await getAdminClient();
  if (!user) return { ok: false, error: 'Not signed in' };

  try {
    const { manifest, objects } = await ingestImage({
      bytes: Buffer.from(await file.arrayBuffer()),
      declaredType: file.type,
      alt: String(formData.get('alt') ?? ''),
      target: { kind: 'ad-creative', adId: id },
    });

    await publishObjects(objects, { head: headObject, put: putObject });
    const primary = manifest.variants[0];

    const { error } = await supabase
      .from('ad_slots')
      .update({
        image_url: primary.url,
        image_width: primary.width,
        image_height: primary.height,
        alt: manifest.alt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (error) return { ok: false, error: error.message };

    revalidatePath('/admin/ads', 'layout');
    revalidatePath('/', 'layout');

    return { ok: true };
  } catch (error) {
    if (error instanceof IngestError) return { ok: false, error: error.message };
    console.error('Failed to upload ad creative:', error);
    return { ok: false, error: 'Could not store the creative' };
  }
}

export async function toggleAdSlot(formData: FormData) {
  const id = formData.get('id') as string;
  if (!id) return;
  const next = formData.get('next') === 'true';
  const { supabase } = await getAdminClient();

  const { error } = await supabase
    .from('ad_slots')
    .update({ is_active: next, updated_at: new Date().toISOString() })
    .eq('id', id);

  if (error) console.error('Failed to toggle ad slot:', error);
  revalidatePath('/admin/ads', 'layout');
  revalidatePath('/', 'layout');
}

export async function deleteAdSlot(formData: FormData) {
  const id = formData.get('id') as string;
  if (!id) return;
  const { supabase } = await getAdminClient();

  const { error } = await supabase.from('ad_slots').delete().eq('id', id);

  if (error) console.error('Failed to delete ad slot:', error);
  revalidatePath('/admin/ads', 'layout');
  revalidatePath('/', 'layout');
}

/**
 * Set what a placement sells for.
 *
 * A placement with no price cannot be sellable: the public form refuses it, and
 * "free" is not a thing we want one blank field away from being offered. Clearing
 * the price therefore switches the slot off in the same write.
 */
export async function updateAdPlacement(formData: FormData) {
  const placement = String(formData.get('placement') ?? '');
  if (!placement) return;
  const { supabase } = await getAdminClient();

  const price = optionalInt(formData.get('price_ngn'));
  const wantsSale = formData.get('is_sellable') !== null;
  const is_sellable = Boolean(price && price > 0 && wantsSale);

  const { error } = await supabase
    .from('ad_placements')
    .update({ price_ngn: price && price > 0 ? price : null, is_sellable, updated_at: new Date().toISOString() })
    .eq('placement', placement);

  if (error) console.error('Failed to update ad placement:', error);
  revalidatePath('/admin/ads', 'layout');
  revalidatePath('/advertise');
}

const FLIGHT_DAYS = 30;

/**
 * Turn a paid submission into a live ad.
 *
 * Refuses an unpaid row — approval is the moment money and creative meet, and
 * skipping the check would publish an ad nobody paid for. The flight starts now,
 * not at payment, so a slow review is Lawyard's cost, not the advertiser's.
 */
export async function approveAdBooking(formData: FormData) {
  const id = String(formData.get('id') ?? '');
  if (!id) return;
  const { supabase } = await getAdminClient();

  const { data: booking, error: readError } = await supabase
    .from('ad_slots')
    .select('id, paid_at, payment_reference')
    .eq('id', id)
    .single();

  if (readError || !booking) {
    console.error('Failed to read ad booking:', readError);
    return;
  }
  if (!booking.paid_at || !booking.payment_reference) {
    console.error('Refusing to approve an unpaid ad booking:', id);
    return;
  }

  const start = new Date();
  const end = new Date(start.getTime() + FLIGHT_DAYS * 24 * 60 * 60 * 1000);

  const { error } = await supabase
    .from('ad_slots')
    .update({
      review_status: 'approved',
      is_active: true,
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
      weight: 50,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (error) console.error('Failed to approve ad booking:', error);
  revalidatePath('/admin/ads', 'layout');
  revalidatePath('/', 'layout');
}

/** Reject keeps the row (and the payment reference) so a refund can be traced. */
export async function rejectAdBooking(formData: FormData) {
  const id = String(formData.get('id') ?? '');
  if (!id) return;
  const { supabase } = await getAdminClient();

  const { error } = await supabase
    .from('ad_slots')
    .update({ review_status: 'rejected', is_active: false, updated_at: new Date().toISOString() })
    .eq('id', id);

  if (error) console.error('Failed to reject ad booking:', error);
  revalidatePath('/admin/ads', 'layout');
  revalidatePath('/', 'layout');
}
