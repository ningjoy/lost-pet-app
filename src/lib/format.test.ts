import { describe, expect, it } from 'vitest';
import { formatDistance, formatLastSeen } from './format';

const now = new Date(2026, 11, 2, 16, 0);

describe('formatLastSeen', () => {
  it('shows only the time for today', () => {
    const iso = new Date(2026, 11, 2, 13, 15).toISOString();
    expect(formatLastSeen(iso, now)).toMatch(/^1:15\sPM$/);
  });

  it('says Yesterday for the day before', () => {
    const iso = new Date(2026, 11, 1, 18, 15).toISOString();
    expect(formatLastSeen(iso, now)).toMatch(/^Yesterday, 6:15\sPM$/);
  });

  it('shows the date for older reports', () => {
    const iso = new Date(2026, 9, 24, 18, 15).toISOString();
    expect(formatLastSeen(iso, now)).toMatch(/^Oct 24, 6:15\sPM$/);
  });
});

describe('formatDistance', () => {
  it('rounds to one decimal', () => {
    expect(formatDistance(0.11)).toBe('0.1 mi away');
    expect(formatDistance(1.42)).toBe('1.4 mi away');
  });

  it('says less than 0.1 for very close reports', () => {
    expect(formatDistance(0.04)).toBe('Less than 0.1 mi away');
  });
});
