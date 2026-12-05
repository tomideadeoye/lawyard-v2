'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { setHours, setMinutes } from 'date-fns';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { RichTextEditor } from '@/components/corporate-posts/rich-text-editor';
import { DatePicker } from '@/components/corporate-posts/date-picker';
import CategoryMultiselect from './CategoryMultiselect';
import { publishArticle } from '@/app/directory/actions/content';
import { uploadArticleImage } from '@/app/directory/actions/upload-article-image';
import { CouponInput } from '@/components/ui/coupon-input';

interface FormState {
  title: string;
  slug: string;
  isCustomSlug: boolean;
  content: string;
  excerpt: string;
  headerImage: string | null;
  categories: string[];
}

const INITIAL_STATE: FormState = {
  title: '',
  slug: '',
  isCustomSlug: false,
  content: '',
  excerpt: '',
  headerImage: null,
  categories: ['general-practice'],
};

function generateSlug(text: string) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

interface PublishArticleFormProps {
  firms?: { id: string; name: string }[];
  defaultFirmId?: string;
}

export default function PublishArticleForm({ firms = [], defaultFirmId = '' }: PublishArticleFormProps) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(INITIAL_STATE);
  const [chamberId, setChamberId] = useState(defaultFirmId);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scheduledDate, setScheduledDate] = useState<Date | undefined>();
  const [timezone, setTimezone] = useState('Africa/Lagos');
  const [scheduleHour, setScheduleHour] = useState(10);
  const [scheduleMinute, setScheduleMinute] = useState(0);
  const [schedulePM, setSchedulePM] = useState(false);
  const [validatedCoupon, setValidatedCoupon] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const STORAGE_KEY = 'lawyard_article_draft'

  // Load draft from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (parsed.form) setForm(parsed.form)
        if (parsed.scheduledDate) setScheduledDate(new Date(parsed.scheduledDate))
        if (parsed.timezone) setTimezone(parsed.timezone)
        if (parsed.scheduleHour) setScheduleHour(parsed.scheduleHour)
        if (parsed.scheduleMinute) setScheduleMinute(parsed.scheduleMinute)
        if (parsed.schedulePM !== undefined) setSchedulePM(parsed.schedulePM)
        if (parsed.validatedCoupon) setValidatedCoupon(parsed.validatedCoupon)
      }
    } catch {}
  }, [])

  // Save draft to localStorage on every change
  const saveDraft = useCallback(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        form,
        scheduledDate: scheduledDate?.toISOString(),
        timezone,
        scheduleHour,
        scheduleMinute,
        schedulePM,
        validatedCoupon,
      }))
    } catch {}
  }, [form, scheduledDate, timezone, scheduleHour, scheduleMinute, schedulePM, validatedCoupon])

  useEffect(() => { saveDraft() }, [saveDraft])

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm(prev => ({ ...prev, [key]: value }));
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.set('title', form.title);
      formData.set('slug', form.slug);
      formData.set('content', form.content);
      formData.set('excerpt', form.excerpt || form.content.substring(0, 160).replace(/<[^>]*>/g, '') + '...');
      formData.set('category', JSON.stringify(form.categories));
      if (scheduledDate) {
        const hour24 = schedulePM ? (scheduleHour === 12 ? 12 : scheduleHour + 12) : (scheduleHour === 12 ? 0 : scheduleHour)
        const withTime = setMinutes(setHours(scheduledDate, hour24), scheduleMinute)
        const offset = timezone === 'Africa/Lagos' ? '+01:00' : '+00:00'
        const y = withTime.getFullYear()
        const m = String(withTime.getMonth() + 1).padStart(2, '0')
        const d = String(withTime.getDate()).padStart(2, '0')
        const hh = String(withTime.getHours()).padStart(2, '0')
        const mm = String(withTime.getMinutes()).padStart(2, '0')
        const ss = String(withTime.getSeconds()).padStart(2, '0')
        formData.set('scheduled_date', `${y}-${m}-${d}T${hh}:${mm}:${ss}${offset}`)
      }
      if (form.headerImage) formData.set('featured_image', form.headerImage);
      if (validatedCoupon) formData.set('coupon_code', validatedCoupon);
      if (chamberId) formData.set('chamber_id', chamberId);
      const result = await publishArticle(formData);
      if ('error' in result) throw new Error(result.error as string);
      return result;
    },
    onSuccess: () => {
      localStorage.removeItem(STORAGE_KEY)
      router.push('/dashboard');
    },
  });

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    update('title', val);
    if (!form.isCustomSlug) {
      update('slug', generateSlug(val));
    }
  };

  const handleSlugChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    update('slug', e.target.value);
    update('isCustomSlug', true);
  };

  const handleHeaderImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('File must be an image');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError('Image must be under 2MB');
      return;
    }

    setUploading(true);
    setError(null);

    const formData = new FormData();
    formData.append('image', file);

    const res = await uploadArticleImage(formData);
    if (res.error) {
      setError(res.error);
    } else if (res.imageUrl) {
      update('headerImage', res.imageUrl);
    }
    setUploading(false);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!form.content.trim()) {
      setError('Article content is required');
      return;
    }

    mutation.mutate();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Header Image */}
      <div className="space-y-2">
        <FieldLabel className="text-xs uppercase tracking-wider text-[#a77c5c] font-bold">
          Header Image
        </FieldLabel>
        <div
          onClick={() => fileInputRef.current?.click()}
          className="relative rounded-xl border-2 border-dashed border-border/60 hover:border-[#a77c5c]/40 transition-colors cursor-pointer overflow-hidden bg-muted/20 min-h-[160px] flex items-center justify-center group"
        >
          {form.headerImage ? (
            <>
              <img src={form.headerImage} alt="Header" className="w-full h-full object-cover absolute inset-0" />
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); update('headerImage', null); }}
                className="relative z-10 px-3 py-1.5 rounded-lg bg-black/60 text-white text-xs font-bold opacity-0 group-hover:opacity-100 transition-opacity"
              >
                Remove
              </button>
            </>
          ) : (
            <div className="text-center p-6">
              <svg className="mx-auto h-8 w-8 text-muted-foreground/50 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
              </svg>
              <p className="text-xs text-muted-foreground/70">{uploading ? 'Uploading...' : 'Click to upload header image'}</p>
              <p className="text-[10px] text-muted-foreground/50 mt-1">PNG, JPG, WebP (max 2MB)</p>
            </div>
          )}
        </div>
        <input ref={fileInputRef} type="file" accept="image/*" onChange={handleHeaderImage} className="hidden" />
      </div>

      {firms.length > 0 && (
        <Field>
          <FieldLabel htmlFor="chamber_id" className="text-xs uppercase tracking-wider text-[#a77c5c] font-bold">
            Publish as
          </FieldLabel>
          <select
            id="chamber_id"
            value={chamberId}
            onChange={(e) => setChamberId(e.target.value)}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-[#a77c5c]"
          >
            <option value="">My own profile</option>
            {firms.map((firm) => (
              <option key={firm.id} value={firm.id}>
                {firm.name}
              </option>
            ))}
          </select>
          <p className="text-[10px] text-muted-foreground/60">
            Choosing a firm publishes the article on that firm&rsquo;s profile as well as your own.
          </p>
        </Field>
      )}

      {/* Title */}
      <Field>
        <FieldLabel htmlFor="title" className="text-xs uppercase tracking-wider text-[#a77c5c] font-bold">
          Article Title
        </FieldLabel>
        <Input
          id="title"
          placeholder="e.g. Legal Engineering in 2026"
          value={form.title}
          onChange={handleTitleChange}
          required
        />
      </Field>

      {/* Slug */}
      <Field>
        <FieldLabel htmlFor="slug" className="text-xs uppercase tracking-wider text-[#a77c5c] font-bold">
          URL Slug
        </FieldLabel>
        <Input
          id="slug"
          placeholder="e.g. legal-engineering-2026"
          value={form.slug}
          onChange={handleSlugChange}
          required
        />
      </Field>

      {/* Practice Areas */}
      <div className="space-y-2">
        <FieldLabel className="text-xs uppercase tracking-wider text-[#a77c5c] font-bold">
          Practice Areas
        </FieldLabel>
        <CategoryMultiselect value={form.categories} onChange={v => update('categories', v)} />
      </div>

      {/* Content */}
      <div className="space-y-2">
        <FieldLabel htmlFor="content" className="text-xs uppercase tracking-wider text-[#a77c5c] font-bold">
          Article Content
        </FieldLabel>
        <RichTextEditor content={form.content} onChange={v => update('content', v)} />
      </div>

      {/* Excerpt */}
      <Field>
        <FieldLabel htmlFor="excerpt" className="text-xs uppercase tracking-wider text-[#a77c5c] font-bold">
          Excerpt (optional)
        </FieldLabel>
        <Textarea
          id="excerpt"
          placeholder="Brief summary for previews..."
          value={form.excerpt}
          onChange={e => update('excerpt', e.target.value)}
          className="min-h-[60px] resize-y"
        />
        <p className="text-[10px] text-muted-foreground/60 mt-1">
          Auto-generated from content if left empty.
        </p>
      </Field>

      {/* Coupon Code (optional — overrides the plan post cap) */}
      <CouponInput
        onValidated={(code) => setValidatedCoupon(code)}
        onClear={() => setValidatedCoupon(null)}
        label="Publishing Code (optional)"
      />

      {/* Schedule */}
      <div className="space-y-2">
        <FieldLabel className="text-xs uppercase tracking-wider text-[#a77c5c] font-bold">
          Schedule Publish
        </FieldLabel>
        <DatePicker
          selected={scheduledDate}
          timezone={timezone}
          hour={scheduleHour}
          minute={scheduleMinute}
          isPM={schedulePM}
          onSelect={setScheduledDate}
          onTimezoneChange={setTimezone}
          onHourChange={setScheduleHour}
          onMinuteChange={setScheduleMinute}
          onPeriodChange={setSchedulePM}
        />
      </div>

      {(error || mutation.isError) && (
        <p className="text-sm text-destructive font-medium bg-destructive/10 p-2.5 rounded border border-destructive/20">
          {error || (mutation.error instanceof Error ? mutation.error.message : 'An error occurred.')}
        </p>
      )}

      <Button type="submit" disabled={mutation.isPending || uploading} className="w-full glow-primary mt-2">
        {mutation.isPending ? 'Submitting for Review...' : 'Submit for Editorial Review'}
      </Button>
    </form>
  );
}
