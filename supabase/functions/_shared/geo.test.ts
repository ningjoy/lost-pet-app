import { describe, expect, test } from 'vitest';
import { distanceMiles } from './geo';

describe('_shared/geo distanceMiles', () => {
  test('same point is 0', () => {
    const p = { lat: 40.1106, lng: -88.2073 };
    expect(distanceMiles(p, p)).toBe(0);
  });

  test('one degree of latitude is about 69 miles', () => {
    expect(
      distanceMiles({ lat: 40, lng: -88 }, { lat: 41, lng: -88 }),
    ).toBeCloseTo(69.09, 1);
  });

  test('Urbana to Chicago is about 126 miles (known answer)', () => {
    const urbana = { lat: 40.1106, lng: -88.2073 };
    const chicago = { lat: 41.8781, lng: -87.6298 };
    expect(distanceMiles(urbana, chicago)).toBeCloseTo(125.8, 0);
  });

  test('is symmetric', () => {
    const a = { lat: 40.1, lng: -88.2 };
    const b = { lat: 40.12, lng: -88.25 };
    expect(distanceMiles(a, b)).toBeCloseTo(distanceMiles(b, a), 12);
  });
});
