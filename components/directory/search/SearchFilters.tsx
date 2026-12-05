'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ChevronDown, Search, SlidersHorizontal, Star } from 'lucide-react';
import { Specialty } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface SearchFiltersProps {
  specialties: Specialty[];
}

const RATING_OPTIONS = [3, 4, 4.5];

const PRICE_BANDS = [
  { value: 'cheap', symbol: '₦', label: 'Budget' },
  { value: 'economy', symbol: '₦₦', label: 'Economy' },
  { value: 'moderate', symbol: '₦₦₦', label: 'Premium' },
  { value: 'ultra_high', symbol: '₦₦₦₦', label: 'Enterprise' },
];

const inputClass =
  'w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20';

const labelClass =
  'text-[11px] font-bold uppercase tracking-wider text-muted-foreground';

export default function SearchFilters({ specialties }: SearchFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);

  // Local states sync with the URL.
  const [query, setQuery] = useState(searchParams.get('q') || searchParams.get('query') || '');
  const [location, setLocation] = useState(searchParams.get('location') || '');
  const [specialty, setSpecialty] = useState(searchParams.get('specialty') || 'all');
  const [priceRange, setPriceRange] = useState(searchParams.get('priceRange') || '');
  const [rating, setRating] = useState(searchParams.get('rating') || '');

  // Rating and price describe individual lawyers, so they are hidden when the
  // reader has deliberately narrowed the results to firms.
  const showLawyerFilters = searchParams.get('type') !== 'firms';

  const activeCount = [
    query.trim(),
    location.trim(),
    specialty !== 'all' ? specialty : '',
    showLawyerFilters ? rating : '',
    showLawyerFilters ? priceRange : '',
  ].filter(Boolean).length;

  const handleApply = () => {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (location.trim()) params.set('location', location.trim());
    if (specialty !== 'all') params.set('specialty', specialty);
    if (showLawyerFilters && priceRange) params.set('priceRange', priceRange);
    if (showLawyerFilters && rating) params.set('rating', rating);

    // Keep the reader on the tab they were viewing.
    const type = searchParams.get('type');
    if (type && type !== 'all') params.set('type', type);

    const qs = params.toString();
    setOpen(false);
    router.push(qs ? `/search?${qs}` : '/search');
  };

  const handleReset = () => {
    setOpen(false);
    router.push('/search');
  };

  return (
    <>
      <div className="lg:hidden">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="directory-filters"
          className="flex w-full items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-sm font-semibold text-foreground"
        >
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
            Filters
            {activeCount > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[10px] font-bold text-accent-foreground">
                {activeCount}
              </span>
            )}
          </span>
          <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform', open && 'rotate-180')} />
        </button>
      </div>

      <aside
        id="directory-filters"
        className={cn(
          'rounded-2xl border border-border bg-card p-5 lg:sticky lg:top-24 lg:block lg:h-fit',
          open ? 'block' : 'hidden'
        )}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-sm font-bold tracking-tight text-foreground">Filters</h2>
          {activeCount > 0 && (
            <button
              type="button"
              onClick={handleReset}
              className="text-xs font-semibold text-accent hover:underline"
            >
              Clear all
            </button>
          )}
        </div>

        <div className="space-y-5">
          <div>
            <label htmlFor="filter-q" className={labelClass}>Keyword</label>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
              <input
                id="filter-q"
                type="text"
                placeholder="Name, firm, or keyword"
                className={cn(inputClass, 'pl-9')}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter') handleApply(); }}
              />
            </div>
          </div>

          <div className="border-t border-border/60 pt-5">
            <label htmlFor="filter-location" className={labelClass}>Location</label>
            <input
              id="filter-location"
              type="text"
              placeholder="e.g. Lagos, Abuja"
              className={cn(inputClass, 'mt-2')}
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') handleApply(); }}
            />
          </div>

          <div className="border-t border-border/60 pt-5">
            <label htmlFor="filter-specialty" className={labelClass}>Practice area</label>
            <div className="relative mt-2">
              <select
                id="filter-specialty"
                className={cn(inputClass, 'appearance-none pr-9')}
                value={specialty}
                onChange={(event) => setSpecialty(event.target.value)}
              >
                <option value="all">All practice areas</option>
                {specialties.map((item) => (
                  <option key={item.id} value={item.slug || item.name}>{item.name}</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
            </div>
          </div>

          {showLawyerFilters && (
            <>
              <fieldset className="border-t border-border/60 pt-5">
                <legend className={labelClass}>Minimum rating</legend>
                <div className="mt-2 flex gap-2">
                  {RATING_OPTIONS.map((value) => {
                    const active = rating === value.toString();
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setRating(active ? '' : value.toString())}
                        className={cn(
                          'flex flex-1 items-center justify-center gap-1 rounded-lg border px-2 py-2 text-sm font-semibold transition-colors',
                          active
                            ? 'border-accent bg-accent/10 text-accent'
                            : 'border-border bg-background text-foreground hover:border-accent/40'
                        )}
                      >
                        {value}+
                        <Star className={cn('h-3.5 w-3.5', active ? 'fill-current' : 'text-muted-foreground/60')} />
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Applies to individual lawyers.
                </p>
              </fieldset>

              <fieldset className="border-t border-border/60 pt-5">
                <legend className={labelClass}>Price range</legend>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {PRICE_BANDS.map((band) => {
                    const active = priceRange === band.value;
                    return (
                      <button
                        key={band.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setPriceRange(active ? '' : band.value)}
                        className={cn(
                          'flex flex-col items-center rounded-lg border px-2 py-2 transition-colors',
                          active
                            ? 'border-accent bg-accent/10'
                            : 'border-border bg-background hover:border-accent/40'
                        )}
                      >
                        <span className={cn('text-sm font-bold', active ? 'text-accent' : 'text-foreground')}>
                          {band.symbol}
                        </span>
                        <span className="text-[10px] font-medium text-muted-foreground">
                          {band.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Applies to individual lawyers.
                </p>
              </fieldset>
            </>
          )}
        </div>

        <Button className="mt-6 w-full" onClick={handleApply}>
          Show results
        </Button>

        <button
          type="button"
          onClick={handleReset}
          className="mt-3 w-full text-center text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Reset filters
        </button>
      </aside>
    </>
  );
}
