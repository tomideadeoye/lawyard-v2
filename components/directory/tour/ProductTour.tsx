'use client';

import { useMemo } from 'react';
import { useTour } from './useTour';
import type { TourOptions, TourStep } from './types';

export interface ProductTourProps extends TourOptions {
  steps: TourStep[];
  /** Called when the tour is finished or skipped. */
  onDone: () => void;
  /** Extra class on the card, for host-level restyling. */
  className?: string;
}

/**
 * Guided spotlight tour.
 *
 * Drop it in, give it steps, mark real elements with the matching `data-tour`
 * targets. Steps whose target is absent are silently skipped, so the same list
 * works across views. Styling comes from `./tour.css` and is themeable via the
 * `--mlt-*` CSS variables.
 *
 *   const steps = [
 *     { target: '[data-tour="readiness"]', title: 'Readiness', body: '…' },
 *     { target: '[data-tour="actions"]',   title: 'Actions',   body: '…' },
 *   ];
 *   {open && <ProductTour steps={steps} seenKey="app.tour.v1" onDone={() => setOpen(false)} />}
 */
export function ProductTour({ steps, onDone, className, ...options }: ProductTourProps) {
  const tour = useTour(steps, { ...options, onDone });

  const card = useMemo(() => {
    if (!tour.rect || typeof window === 'undefined') return null;
    return {
      top: Math.min(tour.rect.bottom + 14, window.innerHeight - 210),
      left: Math.min(
        Math.max(tour.rect.left, 16),
        Math.max(window.innerWidth - 356, 16),
      ),
    };
  }, [tour.rect]);

  if (!tour.step || !tour.rect || !card) return null;

  return (
    <div className="mlt-tour" role="dialog" aria-modal="true" aria-label="Product tour">
      <div
        className="mlt-tour__spotlight"
        style={{
          top: tour.rect.top - 8,
          left: tour.rect.left - 8,
          width: tour.rect.width + 16,
          height: tour.rect.height + 16,
        }}
      />
      <div
        className={`mlt-tour__card ${className ?? ''}`}
        style={{ top: card.top, left: card.left }}
      >
        <span className="mlt-tour__count">
          {tour.index + 1} / {tour.total}
        </span>
        <h3 className="mlt-tour__title">{tour.step.title}</h3>
        <p className="mlt-tour__body">{tour.step.body}</p>
        <div className="mlt-tour__foot">
          <div className="mlt-tour__dots" aria-hidden>
            {tour.steps!.map((_, i) => (
              <span key={i} className={`mlt-tour__dot ${i === tour.index ? 'is-on' : ''}`} />
            ))}
          </div>
          <div className="mlt-tour__buttons">
            <button type="button" className="mlt-btn mlt-btn--ghost" onClick={tour.dismiss}>
              Skip
            </button>
            <button
              type="button"
              className="mlt-btn mlt-btn--ghost"
              onClick={tour.prev}
              disabled={tour.index === 0}
            >
              Back
            </button>
            <button
              type="button"
              className="mlt-btn mlt-btn--primary"
              onClick={() => (tour.isLast ? tour.dismiss() : tour.next())}
            >
              {tour.isLast ? 'Done' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
