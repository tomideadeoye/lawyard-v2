'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { galleryCapFor } from '@/lib/directory/publishing';
import { resolveListingEntitlement } from '@/lib/directory/entitlements';

export interface ListingFormData {
  name: string;
  role?: string;
  location?: string;
  brief_bio?: string;
  bio?: string;
  age?: number;
  gender?: string;
  enrollment_number?: string;
  enrollment_number_tx?: string;
  education?: string[];
  organization_memberships?: string[];
  publications?: string[];
  awards?: string[];
  volunteer_pro_bono?: string[];
  image_url?: string | null;
  intro_video_url?: string;
  gallery_images?: string[];
  email?: string;
  phone?: string;
  website?: string;
  zip_code?: string;
  address?: string;
  social_links?: { platform: string; url: string }[];
  chamber_id?: string;
  price_range?: string;
  hide_price?: boolean;
  hide_contact_form?: boolean;
  listing_type?: string;
  faqs?: { question: string; answer: string }[];
  working_hours?: any;
  specialties?: string[];
  practiceAreas?: { id: string; years?: number; overview?: string }[];
}

export async function submitLawyerListing(data: ListingFormData) {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return { error: 'Not authenticated' };
  }

  const {
    specialties,
    practiceAreas,
    social_links,
    faqs,
    gallery_images,
    working_hours,
    chamber_id,
    ...lawyerFields
  } = data;

  try {
    // Enforce the plan gallery cap server-side (C10). A firm seat counts: the
    // entitlement is the better of the lawyer's own plan and the firm's plan.
    const entitlement = await resolveListingEntitlement(supabase, user.id);
    const isFirm = Boolean(entitlement.chamberId);
    const galleryCap = galleryCapFor(entitlement.tier, isFirm);

    // The firm link is owned by the membership table, not by this form. A lawyer
    // who holds an active seat keeps it; a lawyer with no seat cannot acquire one
    // by posting a chamber_id from the browser.
    const { data: existing } = await supabase
      .from('lawyers')
      .select('chamber_id, verification_status')
      .eq('id', user.id)
      .maybeSingle();

    const existingLink = existing?.chamber_id ?? null;
    const requestedLink = chamber_id && chamber_id === entitlement.chamberId ? chamber_id : null;
    const chamberLink = existingLink ?? requestedLink;

    const verified = existing?.verification_status === 'verified';

    const { error: upsertError } = await supabase
      .from('lawyers')
      .upsert({
        id: user.id,
        ...lawyerFields,
        chamber_id: chamberLink,
        social_links: social_links ?? [],
        faqs: faqs ?? [],
        gallery_images: (gallery_images ?? []).slice(0, galleryCap),
        working_hours: working_hours ?? [],
        // Editing a listing must not silently revoke a verification an admin
        // already granted — pending is the state of a new or rejected listing.
        verification_status: verified ? 'verified' : 'pending',
      });

    if (upsertError) throw upsertError;

    // A lawyer lists at most three practice areas, each with the years spent in
    // that area and a short account of the work. The fallback covers older
    // clients that still send a bare id list.
    const areas: { id: string; years?: number; overview?: string }[] = (practiceAreas && practiceAreas.length > 0
      ? practiceAreas
      : (specialties ?? []).map((id) => ({ id }))
    )
      .filter((area) => area.id)
      .slice(0, 3);

    if (areas.length > 0) {
      const seen = new Set<string>();
      for (const area of areas) {
        if (seen.has(area.id)) throw new Error('Each practice area can only be listed once.');
        seen.add(area.id);

        if (area.years != null) {
          const years = Number(area.years);
          if (!Number.isInteger(years) || years < 0 || years > 70) {
            throw new Error('Years of experience must be a whole number between 0 and 70.');
          }
        }
        if (area.overview && area.overview.length > 600) {
          throw new Error('The practice-area overview is limited to 600 characters.');
        }
      }

      await supabase
        .from('lawyer_specialties')
        .delete()
        .eq('lawyer_id', user.id);

      const { error: specError } = await supabase
        .from('lawyer_specialties')
        .insert(areas.map((area) => ({
          lawyer_id: user.id,
          specialty_id: area.id,
          years_experience: area.years != null ? Number(area.years) : null,
          overview: area.overview?.trim() || null,
        })));

      if (specError) throw specError;
    }

    await supabase
      .from('profiles')
      .update({ role: 'lawyer' })
      .eq('id', user.id);

    revalidatePath('/directory/dashboard');
    revalidatePath('/directory/lawyer/[id]');

    return { success: true };
  } catch (err) {
    // PostgrestError and similar are plain objects, not Error instances, so
    // `instanceof Error` hid the real cause from the logs. Log the detail, show
    // the person something honest but readable.
    const detail = err as { message?: string; details?: string; hint?: string; code?: string };
    console.error('Listing submit error:', detail?.code, detail?.message, detail?.details, detail?.hint);
    return {
      error: 'We could not save your listing. Please try again — if it keeps failing, contact support.',
    };
  }
}
