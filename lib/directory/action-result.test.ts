import { describe, expect, it } from 'vitest';
import { failure, messageOf, unwrap } from './action-result';

describe('action results', () => {
  it('passes a success through', () => {
    expect(unwrap({ ok: true })).toEqual({ ok: true });
  });

  it('turns a returned failure into the caller error', () => {
    expect(() => unwrap(failure('This PDF contains scripts.'))).toThrow(
      'This PDF contains scripts.'
    );
  });

  it('reads a message off an unknown throwable, with a fallback', () => {
    expect(messageOf(new Error('blocked'), 'fallback')).toBe('blocked');
    expect(messageOf('nope', 'fallback')).toBe('fallback');
    expect(messageOf(new Error(''), 'fallback')).toBe('fallback');
  });
});
