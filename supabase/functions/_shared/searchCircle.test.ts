import { describe, expect, test } from 'vitest';
import { distanceMiles } from './geo';
import {
  HALF_LIFE_HOURS,
  MAX_RADIUS_MILES,
  MIN_RADIUS_MILES,
  computeSearchCircle,
  type ConfirmedSighting,
} from './searchCircle';

const HOUR = 60 * 60 * 1000;
const T0 = Date.parse('2026-12-01T12:00:00Z');
const at = (hours: number) => new Date(T0 + hours * HOUR).toISOString();

const BASE = { lat: 40.11, lng: -88.21 };
/** A point `miles` north of BASE (1 degree latitude ≈ 69.09 mi). */
const north = (miles: number) => ({
  lat: BASE.lat + miles / 69.09,
  lng: BASE.lng,
});

function sighting(miles: number, hours: number): ConfirmedSighting {
  return { ...north(miles), seenAt: at(hours) };
}

describe('computeSearchCircle: when there is no circle', () => {
  test('no sightings', () => {
    expect(computeSearchCircle([], new Date(at(5)))).toBeNull();
  });

  test('a single sighting (no speed to work from)', () => {
    expect(computeSearchCircle([sighting(0, 0)], new Date(at(5)))).toBeNull();
  });
});

describe('computeSearchCircle: two sightings', () => {
  // 0.5 mi in 1 hour = 0.5 mph. Asked 2 hours after the latest: 1 mi radius.
  const pair = [sighting(0, 0), sighting(0.5, 1)];
  const circle = computeSearchCircle(pair, new Date(at(3)))!;

  test('radius = speed × hours since the latest sighting', () => {
    expect(circle.radiusMiles).toBeCloseTo(1.0, 2);
  });

  test('center is weighted toward the newer sighting', () => {
    // Weights: newest 1, older 0.5^(1/6) ≈ 0.891, so the center sits a bit
    // past halfway, toward the newer point.
    const older = 0.5 ** (1 / HALF_LIFE_HOURS);
    const expectedMiles = (0.5 * 1) / (1 + older);
    const fromBase = distanceMiles(BASE, {
      lat: circle.centerLat,
      lng: circle.centerLng,
    });
    expect(fromBase).toBeCloseTo(expectedMiles, 3);
    expect(fromBase).toBeGreaterThan(0.25);
  });

  test('reports how many sightings it used and the latest time', () => {
    expect(circle.sightingCount).toBe(2);
    expect(circle.latestSeenAt).toBe(at(1));
  });
});

describe('computeSearchCircle: limits', () => {
  test('far apart and long ago: capped at the maximum radius', () => {
    const circle = computeSearchCircle(
      [sighting(0, 0), sighting(5, 1)], // 5 mph
      new Date(at(10)),
    )!;
    expect(circle.radiusMiles).toBe(MAX_RADIUS_MILES);
  });

  test('just seen: kept at the minimum radius', () => {
    const circle = computeSearchCircle(
      [sighting(0, 0), sighting(0.5, 1)],
      new Date(at(1)),
    )!;
    expect(circle.radiusMiles).toBe(MIN_RADIUS_MILES);
  });

  test('a "now" before the latest sighting is treated as no time passed', () => {
    const circle = computeSearchCircle(
      [sighting(0, 0), sighting(0.5, 1)],
      new Date(at(0)),
    )!;
    expect(circle.radiusMiles).toBe(MIN_RADIUS_MILES);
  });

  test('two sightings at the same moment do not divide by zero', () => {
    const circle = computeSearchCircle(
      [sighting(0, 2), sighting(1, 2)],
      new Date(at(4)),
    )!;
    expect(Number.isFinite(circle.radiusMiles)).toBe(true);
    expect(circle.radiusMiles).toBe(MIN_RADIUS_MILES);
    // Same age, same weight: center is the midpoint.
    expect(
      distanceMiles(BASE, { lat: circle.centerLat, lng: circle.centerLng }),
    ).toBeCloseTo(0.5, 3);
  });
});

describe('computeSearchCircle: order and recency', () => {
  test('sightings out of time order give the same circle', () => {
    const now = new Date(at(4));
    const ordered = [sighting(0, 0), sighting(0.3, 1), sighting(0.8, 2)];
    const shuffled = [ordered[2], ordered[0], ordered[1]];
    expect(computeSearchCircle(shuffled, now)).toEqual(
      computeSearchCircle(ordered, now),
    );
  });

  test('speed comes from the two most recent sightings', () => {
    // An old, far-away sighting should not change the speed.
    const recent = [sighting(0, 10), sighting(0.5, 11)];
    const withOld = [sighting(20, 0), ...recent];
    const now = new Date(at(12));
    expect(computeSearchCircle(withOld, now)!.radiusMiles).toBeCloseTo(
      computeSearchCircle(recent, now)!.radiusMiles,
      6,
    );
  });

  test('a much older sighting barely moves the center', () => {
    const circle = computeSearchCircle(
      [sighting(3, 0), sighting(0, 47), sighting(0, 48)],
      new Date(at(49)),
    )!;
    // 48 h old = 8 half-lives: weight 1/256 against ~2 for the new pair.
    expect(
      distanceMiles(BASE, { lat: circle.centerLat, lng: circle.centerLng }),
    ).toBeLessThan(0.01);
  });
});
