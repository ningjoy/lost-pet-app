import { describe, expect, test } from 'vitest';
import { errorText } from './errors';

describe('_shared/errors errorText', () => {
  test('uses the error message', () => {
    expect(errorText(new Error('db down'))).toBe('db down');
  });

  test('falls back to toString() for errors with no message', () => {
    // @negrel/webpush's PushMessageError has an empty message.
    const err = new Error('');
    err.toString = () => 'pushing message failed: 403';
    expect(errorText(err)).toBe('pushing message failed: 403');
  });

  test('handles non-Error values', () => {
    expect(errorText('plain')).toBe('plain');
  });
});
