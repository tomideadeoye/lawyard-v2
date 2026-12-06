import { getLawyers, getChambers, getSpecialties } from '@/lib/directory/api';
import SearchFilters from '@/components/directory/search/SearchFilters';
import { LawyerCard } from '@/components/directory/LawyerCard';
import { FirmCard } from '@/components/directory/FirmCard';
import { Lawyer, Specialty, Chamber } from '@/lib/api';
import { createClient } from '@/lib/supabase/server';
import Link from 'next/link';
import { TERMS } from '@/lib/constants';
import { cn } from '@/lib/utils';
import JsonLd from '@/components/directory/JsonLd';
import { itemListLd } from '@/lib/structured-data';

export const dynamic = 'force-dynamic';

type ResultType = 'all' | 'lawyers' | 'firms';

interface SearchPageProps {
  searchParams: Promise<{
    specialty?: string;
    location?: string;
    query?: string;
    q?: string;
    rating?: string;
    priceRange?: string;
    type?: string;
  }>;
}

export default async function SearchPage(props: SearchPageProps) {
  const searchParams = await props.searchParams;
  const query = searchParams.q || searchParams.query;
  const resultType: ResultType =
    searchParams.type === 'lawyers' || searchParams.type === 'firms'
      ? searchParams.type
      : 'all';

  let specialties: Specialty[] = [];
  let lawyers: Lawyer[] = [];
  let firms: Chamber[] = [];
  let bookmarkedIds: string[] = [];
  let isAuthenticated = false;
  let hasAnyListing = false;

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    isAuthenticated = !!user;
    if (user) {
      const { data: bookmarks } = await supabase
        .from('bookmarks')
        .select('lawyer_id')
        .eq('user_id', user.id);
      bookmarkedIds = bookmarks?.map((bookmark) => bookmark.lawyer_id) ?? [];
    }
  } catch (error) {
    console.error('Failed to fetch bookmarks:', error);
  }

  try {
    const supabase = await createClient();
    const [lawyerCount, chamberCount] = await Promise.all([
      supabase
        .from('lawyers')
        .select('id', { count: 'exact', head: true })
        .eq('verification_status', 'verified'),
      supabase
        .from('chambers')
        .select('id', { count: 'exact', head: true })
        .not('published_at', 'is', null),
    ]);
    hasAnyListing = (lawyerCount.count ?? 0) + (chamberCount.count ?? 0) > 0;
  } catch {
    hasAnyListing = false;
  }

  try {
    [specialties, lawyers, firms] = await Promise.all([
      getSpecialties(),
      getLawyers({
        specialty: searchParams.specialty,
        location: searchParams.location,
        query,
        rating: searchParams.rating ? Number(searchParams.rating) : undefined,
        priceRange: searchParams.priceRange,
      }),
      getChambers({
        query,
        location: searchParams.location,
        specialty: searchParams.specialty,
      }),
    ]);
  } catch (error) {
    console.error('Error fetching search results:', error);
  }

  const visibleLawyers = resultType === 'firms' ? 0 : lawyers.length;
  const visibleFirms = resultType === 'lawyers' ? 0 : firms.length;
  const total = visibleLawyers + visibleFirms;

  const summaryParts: string[] = [];
  if (visibleLawyers > 0) {
    summaryParts.push(
      `${visibleLawyers} ${visibleLawyers === 1 ? TERMS.lawyer.lower : TERMS.lawyer.lowerPlural}`
    );
  }
  if (visibleFirms > 0) {
    summaryParts.push(
      `${visibleFirms} ${visibleFirms === 1 ? TERMS.firm.lower : TERMS.firm.lowerPlural}`
    );
  }
  const summary = summaryParts.length > 0 ? summaryParts.join(' · ') : 'No results';

  const buildTabHref = (type: ResultType) => {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (searchParams.location) params.set('location', searchParams.location);
    if (searchParams.specialty && searchParams.specialty !== 'all') {
      params.set('specialty', searchParams.specialty);
    }
    if (searchParams.rating) params.set('rating', searchParams.rating);
    if (searchParams.priceRange) params.set('priceRange', searchParams.priceRange);
    if (type !== 'all') params.set('type', type);
    const qs = params.toString();
    return qs ? `/search?${qs}` : '/search';
  };

  const tabs: { value: ResultType; label: string; count: number }[] = [
    { value: 'all', label: 'All', count: lawyers.length + firms.length },
    { value: 'lawyers', label: TERMS.lawyer.plural, count: lawyers.length },
    { value: 'firms', label: TERMS.firm.plural, count: firms.length },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <JsonLd
        data={itemListLd(
          query ? `Search results for ${query}` : 'Directory search results',
          [
            ...lawyers.slice(0, 20).map((lawyer) => ({
              name: lawyer.name,
              path: `/lawyer/${lawyer.id}`,
              imageUrl: lawyer.image,
            })),
            ...firms.slice(0, 20).map((firm) => ({
              name: firm.name,
              path: `/chamber/${firm.id}`,
              imageUrl: firm.image,
            })),
          ]
        )}
      />
      <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-8">
        <SearchFilters key={JSON.stringify(searchParams)} specialties={specialties} />

        <main className="min-w-0">
          <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-2xl font-black tracking-tight text-foreground">
                Search the directory
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {summary}{searchParams.location ? ` in ${searchParams.location}` : ''}
              </p>
            </div>

            <nav
              aria-label="Result type"
              className="inline-flex w-fit rounded-xl border border-border bg-muted/30 p-1"
            >
              {tabs.map((tab) => {
                const active = resultType === tab.value;
                return (
                  <Link
                    key={tab.value}
                    href={buildTabHref(tab.value)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold no-underline transition-colors',
                      active
                        ? 'bg-card text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {tab.label}
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                        active ? 'bg-accent/15 text-foreground' : 'bg-muted text-muted-foreground'
                      )}
                    >
                      {tab.count}
                    </span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {visibleFirms > 0 && (
            <section className="mt-8">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                  {TERMS.firm.plural}
                </h2>
                <Link
                  href="/chamber"
                  className="text-xs font-semibold text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-accent"
                >
                  View all {TERMS.firm.lowerPlural} →
                </Link>
              </div>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-4">
                {firms.map((firm) => (
                  <FirmCard
                    key={firm.id}
                    id={firm.id}
                    name={firm.name}
                    focus={firm.focus}
                    location={firm.location}
                    image={firm.image}
                    featured={firm.featured}
                  />
                ))}
              </div>
            </section>
          )}

          {visibleLawyers > 0 && (
            <section className="mt-8">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                  {TERMS.lawyer.plural}
                </h2>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {lawyers.map((lawyer) => (
                  <LawyerCard
                    key={lawyer.id}
                    id={lawyer.id}
                    name={lawyer.name}
                    role={lawyer.role}
                    image={lawyer.image}
                    specialties={lawyer.specialties}
                    rating={lawyer.rating}
                    reviews={lawyer.reviews}
                    location={lawyer.location}
                    experience={lawyer.experience}
                    verified={lawyer.verified}
                    featured={lawyer.featured}
                    isAuthenticated={isAuthenticated}
                    bookmarked={bookmarkedIds.includes(lawyer.id)}
                  />
                ))}
              </div>
            </section>
          )}

          {total === 0 && (
            <div className="mt-10 rounded-2xl border border-dashed border-border bg-muted/10 px-6 py-16 text-center">
              {hasAnyListing ? (
                <>
                  <h2 className="text-lg font-bold text-foreground">
                    {resultType === 'lawyers'
                      ? `No ${TERMS.lawyer.lowerPlural} match those filters`
                      : resultType === 'firms'
                        ? `No ${TERMS.firm.lowerPlural} match those filters`
                        : 'Nothing matches those filters'}
                  </h2>
                  <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                    {resultType === 'lawyers' && firms.length > 0
                      ? `${firms.length} ${firms.length === 1 ? `${TERMS.firm.lower} matches` : `${TERMS.firm.lowerPlural} match`} the directory right now.`
                      : resultType === 'firms' && lawyers.length > 0
                        ? `${lawyers.length} ${lawyers.length === 1 ? `${TERMS.lawyer.lower} matches` : `${TERMS.lawyer.lowerPlural} match`} the directory right now.`
                        : 'Try a broader practice area, another location, or clear the filters to see everything in the directory.'}
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-3">
                    {resultType === 'lawyers' && firms.length > 0 && (
                      <Link
                        href={buildTabHref('firms')}
                        className="rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-accent-foreground hover:bg-accent/90"
                      >
                        View {TERMS.firm.lowerPlural}
                      </Link>
                    )}
                    {resultType === 'firms' && lawyers.length > 0 && (
                      <Link
                        href={buildTabHref('lawyers')}
                        className="rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-accent-foreground hover:bg-accent/90"
                      >
                        View {TERMS.lawyer.lowerPlural}
                      </Link>
                    )}
                    <Link
                      href="/search"
                      className="rounded-lg border border-border px-5 py-2.5 text-sm font-bold text-foreground hover:bg-muted"
                    >
                      Clear filters
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="text-lg font-bold text-foreground">The directory is filling up</h2>
                  <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                    No {TERMS.lawyer.lowerPlural} or {TERMS.firm.lowerPlural} have been listed yet.
                    Add a free listing and appear here from launch day.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-3">
                    <Link
                      href="/add-listing?category=lawyer"
                      className="rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-accent-foreground hover:bg-accent/90"
                    >
                      List yourself
                    </Link>
                    <Link
                      href="/add-listing?category=chamber"
                      className="rounded-lg border border-border px-5 py-2.5 text-sm font-bold text-foreground hover:bg-muted"
                    >
                      List your firm
                    </Link>
                  </div>
                  <p className="mt-4 text-xs text-muted-foreground">
                    Looking for counsel instead?{' '}
                    <Link href="/contact" className="font-semibold text-accent hover:underline">
                      Send us a brief
                    </Link>
                    .
                  </p>
                </>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
