'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { TERMS } from '@/lib/constants';
import { saveChamber } from '@/app/directory/actions/save-chamber';
import { galleryCapFor, isPaidTier } from '@/lib/directory/publishing';
import FaqEditor from '@/components/directory/forms/listing/FaqEditor';
import GalleryUpload from '@/components/directory/forms/listing/GalleryUpload';
import WorkingHoursEditor from '@/components/directory/forms/listing/WorkingHoursEditor';
import IntroVideoField from '@/components/directory/forms/listing/IntroVideoField';
import MattersEditor, { type MatterDraft } from '@/components/directory/forms/listing/MattersEditor';
import ImageUpload from '@/components/directory/forms/listing/ImageUpload';
import CategoryMultiselect from '@/components/directory/forms/CategoryMultiselect';

interface FormState {
  name: string;
  location: string;
  focus: string;
  description: string;
  image_url: string | null;
  email: string;
  phone: string;
  website: string;
  working_hours: { day: string; hours: string }[];
  faqs: { question: string; answer: string }[];
  gallery_images: string[];
  intro_video_url: string;
  practice_area_ids: string[];
  matters: MatterDraft[];
}

export default function ChamberForm({ initial }: { initial: ChamberData | null }) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>({
    name: initial?.name || '',
    location: initial?.location || '',
    focus: initial?.focus || '',
    description: initial?.description || '',
    image_url: initial?.image_url || null,
    email: initial?.email || '',
    phone: initial?.phone || '',
    website: initial?.website || '',
    working_hours: initial?.working_hours || [],
    faqs: initial?.faqs || [],
    gallery_images: initial?.gallery_images || [],
    intro_video_url: initial?.intro_video_url || '',
    practice_area_ids: initial?.practice_area_ids || [],
    matters: initial?.matters || [],
  });
  const [saving, setSaving] = useState(false);

  const isPremium = isPaidTier(initial?.subscription_tier);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm(prev => ({ ...prev, [key]: value }));
  };

  const [error, setError] = useState<string | null>(null);
  const [draftNotice, setDraftNotice] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    // Validation and the gallery/video caps live in the server action, so the
    // browser can't skip them (D2).
    const result = await saveChamber({ ...form, chamber_id: initial?.id ?? null });

    setSaving(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.blockers?.length) {
      setDraftNotice(
        `Saved as a draft — it is not public yet. Still needed: ${result.blockers.join(', ')}.`
      );
    } else {
      setDraftNotice(null);
    }
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 max-w-2xl">
      <Field label={`${TERMS.firm.singular} Name`}>
        <input value={form.name} onChange={e => update('name', e.target.value)} required className={inputClass} />
      </Field>

      <ImageUpload
        label={`${TERMS.firm.singular} Logo`}
        value={form.image_url}
        onChange={v => update('image_url', v)}
        className="pt-1"
      />
      <p className="-mt-2 text-[11px] text-muted-foreground">
        PNG or JPG, up to 2MB. Square or wide both work — the whole logo is shown, never cropped.
      </p>

      <Field label="Location">
        <input value={form.location} onChange={e => update('location', e.target.value)} className={inputClass} />
      </Field>

      <Field label="Focus Areas">
        <input value={form.focus} onChange={e => update('focus', e.target.value)} placeholder="e.g. Corporate, Energy & Dispute Resolution" className={inputClass} />
        <p className="mt-1 text-[11px] text-muted-foreground">
          A one-line tagline for the page. The practice areas below are what the directory filters on.
        </p>
      </Field>

      <div>
        <label className="text-xs uppercase tracking-wider text-[#a77c5c] font-bold">Practice Areas</label>
        <div className="mt-1">
          <CategoryMultiselect value={form.practice_area_ids} onChange={v => update('practice_area_ids', v)} />
        </div>
      </div>

      <Field label="Description">
        <textarea value={form.description} onChange={e => update('description', e.target.value)} rows={4} className={`${inputClass} resize-y`} />
      </Field>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Field label="Email">
          <input type="email" value={form.email} onChange={e => update('email', e.target.value)} className={inputClass} />
        </Field>
        <Field label="Phone">
          <input type="tel" value={form.phone} onChange={e => update('phone', e.target.value)} className={inputClass} />
        </Field>
        <Field label="Website">
          <input type="url" value={form.website} onChange={e => update('website', e.target.value)} className={inputClass} />
        </Field>
      </div>

      <WorkingHoursEditor value={form.working_hours} onChange={v => update('working_hours', v)} />

      <FaqEditor items={form.faqs} onChange={v => update('faqs', v)} />

      <MattersEditor items={form.matters} onChange={v => update('matters', v)} />

      <GalleryUpload
        value={form.gallery_images}
        onChange={v => update('gallery_images', v)}
        maxImages={galleryCapFor(initial?.subscription_tier, true)}
      />

      <IntroVideoField
        value={form.intro_video_url}
        onChange={v => update('intro_video_url', v)}
        isPremium={isPremium}
      />

      {error && (
        <p className="text-xs font-medium text-destructive">{error}</p>
      )}

      {draftNotice && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-700 dark:text-amber-300">
          {draftNotice}
        </p>
      )}

      <button type="submit" disabled={saving} className="px-6 py-2.5 rounded-lg bg-[#a77c5c] hover:bg-[#906b4e] disabled:opacity-50 text-white text-xs font-bold transition-colors">
        {saving ? 'Saving...' : initial?.id ? `Update ${TERMS.firm.singular}` : `Create ${TERMS.firm.singular}`}
      </button>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-xs uppercase tracking-wider text-[#a77c5c] font-bold">{label}</label>
      {children}
    </div>
  );
}

const inputClass = "w-full mt-1 px-3 py-2 rounded-lg bg-muted/20 border border-border/40 text-sm focus:outline-none focus:ring-1 focus:ring-[#a77c5c]";

interface ChamberData {
  id?: string;
  name: string;
  location?: string;
  focus?: string;
  description?: string;
  email?: string;
  phone?: string;
  website?: string;
  image_url?: string | null;
  subscription_tier?: string;
  working_hours?: { day: string; hours: string }[];
  faqs?: { question: string; answer: string }[];
  gallery_images?: string[];
  intro_video_url?: string;
  practice_area_ids?: string[];
  matters?: MatterDraft[];
}
