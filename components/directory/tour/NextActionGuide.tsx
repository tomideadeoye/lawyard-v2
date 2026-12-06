'use client';

import { useEffect, useRef, useState } from 'react';

export interface NextActionGuideProps {
  /** Label of the action the user should take next, or `null` when done. */
  nextAction: string | null;
  /** Whether that action is currently available. */
  enabled: boolean;
  /** Why it is blocked, when it is. */
  blockedReason?: string | null;
  /** Attribute that carries a hover tip (default `data-guide`). */
  guideAttribute?: string;
  /** Attribute that marks the single primary action (default `data-primary-action`). */
  primaryActionAttribute?: string;
}

/**
 * Hover guidance.
 *
 * Any element carrying the guide attribute (`data-guide`) raises a
 * cursor-following tip when hovered — and simultaneously spotlights the single
 * primary action. The effect: whatever a person idly hovers, the UI redirects
 * their attention to the one thing they should click next.
 */
export function NextActionGuide({
  nextAction,
  enabled,
  blockedReason,
  guideAttribute = 'data-guide',
  primaryActionAttribute = 'data-primary-action',
}: NextActionGuideProps) {
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (frame.current) return;
      frame.current = requestAnimationFrame(() => {
        frame.current = null;
        const el = (e.target as HTMLElement | null)?.closest?.(`[${guideAttribute}]`) as HTMLElement | null;
        if (el) {
          setTip({ text: el.getAttribute(guideAttribute) ?? '', x: e.clientX, y: e.clientY });
        } else {
          setTip((prev) => (prev ? null : prev));
        }
      });
    };
    document.addEventListener('mousemove', onMove);
    return () => {
      document.removeEventListener('mousemove', onMove);
      if (frame.current) cancelAnimationFrame(frame.current);
    };
  }, [guideAttribute]);

  useEffect(() => {
    const el = document.querySelector(`[${primaryActionAttribute}]`) as HTMLElement | null;
    if (!el) return;
    el.classList.toggle('mlt-guide-spotlight', !!tip);
    return () => el.classList.remove('mlt-guide-spotlight');
  }, [tip, primaryActionAttribute]);

  const nudge = nextAction
    ? enabled
      ? `→ Click: ${nextAction}`
      : `→ Unblock: ${blockedReason ?? nextAction}`
    : '→ Complete';

  if (!tip) return null;

  return (
    <div
      className="mlt-guide-tip"
      style={{ left: tip.x + 16, top: tip.y + 18 }}
      role="tooltip"
    >
      <span className="mlt-guide-tip__what">{tip.text}</span>
      <span className={`mlt-guide-tip__next ${enabled ? '' : 'is-blocked'}`}>{nudge}</span>
    </div>
  );
}
