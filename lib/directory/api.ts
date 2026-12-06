import { createClient } from '@/lib/supabase/server';
import specialtiesData from '@/data/specialties.json';
import { Lawyer, Chamber, Specialty } from '@/lib/api';

const slugToName = new Map(specialtiesData.map(s => [s.slug, s.name]));

interface RawSpecialtyRelation {
  specialty?: { name?: string } | null;
  name?: string;
}

function parseSpecialtyNames(raw: unknown): string[] {
  if (!raw || !Array.isArray(raw)) return ['General Practice'];
  const names = (raw as RawSpecialtyRelation[])
    .map((s) => s.specialty?.name || s.name)
    .filter(Boolean) as string[];
  return names.length > 0 ? names : ['General Practice'];
}

interface RawSpecialty {
  id: string;
  name: string;
  slug: string;
  lawyer_count?: { count: number }[] | { count: number } | number | null;
}

export async function getSpecialties(): Promise<Specialty[]> {
  const supabase = await createClient();

  const { data: specialties, error } = await supabase
    .from('specialties')
    .select(`
      id,
      name,
      slug,
      lawyer_count:lawyer_specialties(count)
    `);

  if (error) {
    console.error('Error fetching specialties:', error);
    return [];
  }

  return (specialties as unknown as RawSpecialty[]).map((s) => {
    const countValue = Array.isArray(s.lawyer_count)
      ? s.lawyer_count[0]?.count
      : (typeof s.lawyer_count === 'object' && s.lawyer_count !== null ? (s.lawyer_count as { count: number }).count : (s.lawyer_count || 0));

    return {
      id: s.id,
      name: s.name,
      slug: s.slug,
      count: Number(countValue) || 0,
    };
  });
}

export async function getLawyers(options: {
  featured?: boolean;
  specialty?: string;
  location?: string;
  query?: string;
  rating?: number;
  priceRange?: string;
} = {}): Promise<Lawyer[]> {
  const supabase = await createClient();

  let query = supabase
    .from('lawyers')
    .select(`
      *,
      specialties:lawyer_specialties(
        years_experience,
        overview,
        specialty:specialties(name, slug)
      )
    `)
    // Only verified listings are public: a pending profile is a draft until an
    // administrator has reviewed it.
    .eq('verification_status', 'verified')
    .order('is_featured', { ascending: false })
    .order('rating', { ascending: false });

  if (options.featured) query = query.eq('is_featured', true);
  if (options.location) query = query.ilike('location', `%${options.location}%`);
  if (options.rating) query = query.gte('rating', options.rating);
  if (options.priceRange) query = query.eq('price_range', options.priceRange);

  if (options.query) {
    const term = options.query.replace(/[%,()]/g, ' ').trim();
    if (term) query = query.or(`name.ilike.%${term}%,bio.ilike.%${term}%`);
  }

  const { data: lawyers, error } = await query;

  if (error) {
    console.error('Error fetching lawyers:', {
      message: error.message,
      details: error.details,
      hint: error.hint,
      code: error.code,
    });
    return [];
  }

  let rawData = (lawyers as Record<string, unknown>[])

  if (options.featured) {
    const ids = rawData.map((l) => l.id as string)
    if (ids.length > 0) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, subscription_expires_at, subscription_tier')
        .in('id', ids)

      const profileMap = new Map((profiles || []).map((p) => [p.id, p]))

      rawData = rawData.filter((l) => {
        const p = profileMap.get(l.id as string)
        if (!p) return false
        const expiresAt = p.subscription_expires_at as string | null
        if (!expiresAt) return p.subscription_tier !== 'free'
        return new Date(expiresAt) > new Date()
      })
    }
  }

  let formattedData = rawData.map((l) => {
    const allSpecs = parseSpecialtyNames(l.specialties);
    const image = (l.image_url as string) || '';
    const practiceAreas = (Array.isArray(l.specialties) ? l.specialties as Array<Record<string, any>> : []).map((entry) => ({
      name: entry.specialty?.name || entry.name || '',
      slug: entry.specialty?.slug || undefined,
      years: entry.years_experience == null ? null : Number(entry.years_experience),
      overview: entry.overview || null,
    })).filter((area) => area.name);

    return {
      ...l,
      id: l.id as string,
      name: l.name as string,
      role: l.role as string,
      location: l.location as string,
      experience: Array.isArray(l.experience) ? ((l.experience as string[])[0] || '10+ years') : ((l.experience as string) || '10+ years'),
      priceRange: (l.price_range as string) || '₦₦₦',
      image,
      featured: (l.is_featured as boolean) || false,
      specialty: allSpecs[0],
      specialties: allSpecs,
      reviews: (l.reviews_count as number) || 0,
      rating: Number(l.rating) || 0,
      verified: (l.verification_status as string) === 'verified',
      practiceAreas,
    } as Lawyer;
  });

  if (options.specialty && options.specialty !== 'all') {
    const targetSlug = options.specialty.toLowerCase();
    const targetName = slugToName.get(targetSlug) || options.specialty;
    formattedData = formattedData.filter((l) =>
      l.specialties.some((s: string) => s.toLowerCase().includes(targetName.toLowerCase()))
    );

    // A client searching an area is looking for depth in that area, not a long
    // career elsewhere: ten years in energy does not outrank five in litigation
    // when the search is litigation. Unstated years rank below any stated one.
    const yearsInArea = (lawyer: Lawyer) => {
      const area = lawyer.practiceAreas?.find(
        (entry) =>
          (entry.slug && entry.slug.toLowerCase() === targetSlug) ||
          entry.name.toLowerCase() === targetName.toLowerCase()
      );
      return area?.years ?? -1;
    };

    formattedData.sort((a, b) => yearsInArea(b) - yearsInArea(a) || b.rating - a.rating);
  }

  return formattedData;
}

export async function getLawyerById(id: string): Promise<Lawyer | null> {
  const supabase = await createClient();

  const { data: lawyer, error } = await supabase
    .from('lawyers')
    .select(`
      *,
      specialties:lawyer_specialties(
        specialty:specialties(name)
      )
    `)
    .eq('id', id)
    .single();

  if (error || !lawyer) {
    console.error('Error fetching lawyer by ID:', error || 'Lawyer not found');
    return null;
  }

  const allSpecs = parseSpecialtyNames(lawyer.specialties);

  return {
    ...lawyer,
    image: lawyer.image_url || '',
    featured: lawyer.is_featured || false,
    specialty: allSpecs[0],
    specialties: allSpecs,
    reviews: lawyer.reviews_count || 0,
    rating: Number(lawyer.rating) || 0,
    experience: Array.isArray(lawyer.experience) ? (lawyer.experience[0] || '10+ years') : (lawyer.experience || '10+ years'),
    priceRange: '₦₦₦',
    verified: (lawyer.verification_status as string) === 'verified',
  } as Lawyer;
}

export async function getChambers(options: {
  featured?: boolean;
  query?: string;
  location?: string;
  specialty?: string;
} = {}): Promise<Chamber[]> {
  const supabase = await createClient();

  // Draft firm pages stay out of the index until they meet the publish bar.
  // The filter degrades to "show all" if the column has not been migrated yet,
  // so a deployment ahead of a migration cannot blank the directory.
  const gatedQuery = () =>
    supabase.from('chambers').select('*').not('published_at', 'is', null).order('is_featured', { ascending: false });
  const plainQuery = () => supabase.from('chambers').select('*').order('is_featured', { ascending: false });

  let query = gatedQuery();

  if (options.featured) {
    query = query
      .eq('is_featured', true)
      .eq('subscription_status', 'active')
      .or('subscription_expires_at.is.null,subscription_expires_at.gt.' + new Date().toISOString());
  }

  if (options.location) {
    query = query.ilike('location', `%${options.location}%`);
  }

  if (options.query) {
    const term = options.query.replace(/[%,()]/g, ' ').trim();
    if (term) {
      query = query.or(`name.ilike.%${term}%,focus.ilike.%${term}%,description.ilike.%${term}%`);
    }
  }

  let { data: chambers, error } = await query;

  if (error && /published_at/i.test(error.message)) {
    console.warn('chambers.published_at is missing — apply 20261121000004_chamber_publish_gate.sql');
    ({ data: chambers, error } = await plainQuery());
  }

  if (error) {
    console.error('Error fetching chambers:', error);
    return [];
  }

  let formattedData = (chambers as Record<string, unknown>[]).map((c) => {
    return {
      ...c,
      id: c.id as string,
      name: c.name as string,
      image: (c.image_url as string) || '',
      featured: (c.is_featured as boolean) || false,
      rating: 4.8,
      type: 'Law Practice',
    } as Chamber;
  });

  if (options.specialty && options.specialty !== 'all' && formattedData.length > 0) {
    const targetName = (slugToName.get(options.specialty.toLowerCase()) || options.specialty).toLowerCase();
    const chamberIds = formattedData.map((chamber) => chamber.id);

    // Prefer the canonical practice-area relation. The tagline is free text
    // ("Corporate, Energy & Dispute Resolution"), so matching it alone misses
    // "Corporate Law"; the relation is what the firm actually selected.
    const { data: specialtyLinks, error: specialtyError } = await supabase
      .from('chamber_specialties')
      .select('chamber_id, specialty:specialties(name, slug)')
      .in('chamber_id', chamberIds);

    if (!specialtyError) {
      const namesByChamber = new Map<string, string[]>();
      for (const link of specialtyLinks ?? []) {
        const specialty = Array.isArray(link.specialty) ? link.specialty[0] : link.specialty;
        if (!specialty?.name) continue;
        const names = namesByChamber.get(link.chamber_id) ?? [];
        names.push(specialty.name);
        namesByChamber.set(link.chamber_id, names);
      }

      formattedData = formattedData.filter((chamber) => {
        const names = namesByChamber.get(chamber.id) ?? [];
        if (names.some((name) => name.toLowerCase().includes(targetName))) return true;
        const row = chamber as unknown as Record<string, unknown>;
        return `${chamber.focus ?? ''} ${row.description ?? ''}`.toLowerCase().includes(targetName);
      });
    } else {
      formattedData = formattedData.filter((chamber) => {
        const row = chamber as unknown as Record<string, unknown>;
        return `${chamber.focus ?? ''} ${row.description ?? ''}`.toLowerCase().includes(targetName);
      });
    }
  }

  if (options.featured) {
    return formattedData.filter(c => c.featured);
  }

  return formattedData;
}

/**
 * A firm page is readable by direct link even while it is a draft, so the firm
 * can share it and search engines are told not to index it (the page sets
 * `noindex`). Listing surfaces — search, homepage, sitemap — filter drafts out
 * via `published_at`, so a draft is not discoverable, only reachable.
 */
export async function getChamberById(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('chambers')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    console.error('Error fetching chamber by ID:', error.message);
    return null;
  }

  return data ?? null;
}

export async function getArticles(options: { authorId?: string; limit?: number } = {}) {
  const supabase = await createClient();
  let query = supabase.from('articles').select('*, author:profiles(full_name)').eq('status', 'published').order('created_at', { ascending: false });
  if (options.authorId) query = query.eq('author_id', options.authorId);
  if (options.limit) query = query.limit(options.limit);
  const { data } = await query;
  return data || [];
}

export async function getPodcasts(options: { authorId?: string; limit?: number } = {}) {
  const supabase = await createClient();
  let query = supabase.from('podcasts').select('*, author:profiles(full_name)').eq('status', 'published').order('created_at', { ascending: false });
  if (options.authorId) query = query.eq('author_id', options.authorId);
  if (options.limit) query = query.limit(options.limit);
  const { data } = await query;
  return data || [];
}
