'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  clampIndex,
  isLastIndex,
  markSeen,
  nextIndex,
  prevIndex,
  resolveSteps,
} from './logic';
import type { TourOptions, TourStep } from './types';

export interface TourState {
  /** Resolved steps (targets present). `null` while still resolving. */
  steps: TourStep[] | null;
  /** The current step, or `null` when nothing is showing. */
  step: TourStep | null;
  index: number;
  total: number;
  /** Bounding rect of the current target, or `null` before it is measured. */
  rect: DOMRect | null;
  isLast: boolean;
  next: () => void;
  prev: () => void;
  dismiss: () => void;
}

/**
 * Headless tour state. Handles target resolution (with retry), spotlight
 * measurement, keyboard navigation, and seen-state persistence. `ProductTour`
 * is a thin presentational shell over this — call the hook directly if you
 * want to render your own UI.
 */
export function useTour(steps: readonly TourStep[], options: TourOptions = {}): TourState {
  const {
    seenKey,
    resolveRetries = 8,
    resolveIntervalMs = 100,
    autoScroll = true,
    onDone,
  } = options;

  const [resolved, setResolved] = useState<TourStep[] | null>(null);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);

  // Keep the latest steps + callback without re-running effects on identity
  // change. Written in effects rather than during render, so render stays pure.
  const stepsRef = useRef(steps);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    stepsRef.current = steps;
  }, [steps]);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const stepsKey = useMemo(() => steps.map((s) => s.target).join('|'), [steps]);

  // Resolve which targets exist — retry briefly, since panels mount async.
  useEffect(() => {
    let tries = 0;
    let cancelled = false;
    const find = () => {
      if (cancelled) return;
      const available = resolveSteps(stepsRef.current, (selector) => {
        if (typeof document === 'undefined') return false;
        try {
          const el = document.querySelector(selector) as HTMLElement | null;
          if (!el) return false;
          const box = el.getBoundingClientRect();
          // A hidden target, or one taller than most of the viewport, would
          // make the spotlight a full-screen hole. Skip the step instead.
          return (
            box.width > 0 &&
            box.height > 0 &&
            box.height <= window.innerHeight * 0.72
          );
        } catch {
          return false;
        }
      });
      if (available.length > 0 || tries >= resolveRetries) {
        setResolved(available);
        return;
      }
      tries += 1;
      window.setTimeout(find, resolveIntervalMs);
    };
    find();
    return () => {
      cancelled = true;
    };
  }, [stepsKey, resolveRetries, resolveIntervalMs]);

  // Nothing to show — close without marking as seen.
  useEffect(() => {
    if (resolved && resolved.length === 0) onDoneRef.current?.();
  }, [resolved]);

  const step =
    resolved && resolved.length > 0
      ? resolved[clampIndex(index, resolved.length)]
      : null;

  // Measure + track the current target.
  useLayoutEffect(() => {
    if (!step) {
      setRect(null);
      return;
    }
    const el = document.querySelector(step.target) as HTMLElement | null;
    if (!el) return;
    if (autoScroll) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const measure = () => setRect(el.getBoundingClientRect());
    measure();
    const t = window.setTimeout(measure, 380);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step, autoScroll]);

  // Seen-state persists only on an explicit dismiss.
  const dismiss = useCallback(() => {
    if (seenKey) markSeen(seenKey);
    onDoneRef.current?.();
  }, [seenKey]);

  const next = useCallback(() => {
    setIndex((v) => nextIndex(v, resolved?.length ?? 0));
  }, [resolved]);

  const prev = useCallback(() => {
    setIndex((v) => prevIndex(v, resolved?.length ?? 0));
  }, [resolved]);

  // Keyboard: Esc dismisses, arrows navigate.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismiss();
        return;
      }
      if (!resolved) return;
      if (e.key === 'ArrowRight') setIndex((v) => nextIndex(v, resolved.length));
      if (e.key === 'ArrowLeft') setIndex((v) => prevIndex(v, resolved.length));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dismiss, resolved]);

  return {
    steps: resolved,
    step,
    index,
    total: resolved?.length ?? 0,
    rect,
    isLast: resolved ? isLastIndex(index, resolved.length) : false,
    next,
    prev,
    dismiss,
  };
}
