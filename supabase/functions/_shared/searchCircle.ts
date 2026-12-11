// 7.4 Search circle (R13): where to look for a lost pet, from its confirmed
// sightings. Pure code, so it can be tested with known answers and reused by
// update-search-area and the 9.4 accuracy replay.
//
//   center = average of confirmed sightings, newer ones weighted more:
//            weight = 0.5 ^ (hours before the newest sighting / HALF_LIFE_HOURS)
//   radius = speed between the two most recent sightings
//            × hours since the most recent one,
//            kept between MIN_RADIUS_MILES and MAX_RADIUS_MILES
//
// Fewer than two sightings: no circle (there is no speed to work from).
import { distanceMiles } from './geo.ts';

export const HALF_LIFE_HOURS = 6;
export const MIN_RADIUS_MILES = 0.25;
export const MAX_RADIUS_MILES = 3;

const HOUR_MS = 60 * 60 * 1000;

export type ConfirmedSighting = {
  lat: number;
  lng: number;
  /** ISO timestamp of when the pet was seen. */
  seenAt: string;
};

export type SearchCircle = {
  centerLat: number;
  centerLng: number;
  radiusMiles: number;
  sightingCount: number;
  /** The newest sighting's time, so the radius can be recomputed later. */
  latestSeenAt: string;
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function computeSearchCircle(
  sightings: ConfirmedSighting[],
  now: Date,
): SearchCircle | null {
  if (sightings.length < 2) return null;

  const timed = sightings
    .map((s) => ({ ...s, time: Date.parse(s.seenAt) }))
    .sort((a, b) => a.time - b.time);
  const latest = timed[timed.length - 1];
  const previous = timed[timed.length - 2];

  // Center: recency-weighted mean. Plain lat/lng averaging is fine at the
  // few-mile scale of a search.
  let totalWeight = 0;
  let lat = 0;
  let lng = 0;
  for (const s of timed) {
    const weight = 0.5 ** ((latest.time - s.time) / HOUR_MS / HALF_LIFE_HOURS);
    totalWeight += weight;
    lat += s.lat * weight;
    lng += s.lng * weight;
  }

  // Radius: how far the pet could have gone at its recent speed. Two
  // sightings at the same moment give no speed, so the minimum applies.
  const gapHours = (latest.time - previous.time) / HOUR_MS;
  const speedMph =
    gapHours > 0 ? distanceMiles(previous, latest) / gapHours : 0;
  const hoursSince = Math.max(0, (now.getTime() - latest.time) / HOUR_MS);

  return {
    centerLat: lat / totalWeight,
    centerLng: lng / totalWeight,
    radiusMiles: clamp(
      speedMph * hoursSince,
      MIN_RADIUS_MILES,
      MAX_RADIUS_MILES,
    ),
    sightingCount: timed.length,
    latestSeenAt: latest.seenAt,
  };
}
