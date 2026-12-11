import { describe, expect, test } from 'vitest';
import { distanceMiles } from './geo';
import {
  buildAlert,
  selectRecipients,
  type AlertCandidate,
  type AlertReport,
} from './recipients';

const REPORT_SPOT = { lat: 40.1106, lng: -88.2073 };

const report: AlertReport = {
  id: 'report-1',
  ownerId: 'owner',
  location: REPORT_SPOT,
  petName: 'Biscuit',
  species: 'dog',
};

const sub = (n: number) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${n}`,
  p256dh: `p256dh-${n}`,
  auth: `auth-${n}`,
});

/** About 0.69 miles north of the report per 0.01 degree. */
function candidate(
  userId: string,
  latOffset: number,
  radiusMiles: number,
  subscriptions = [sub(1)],
): AlertCandidate {
  return {
    userId,
    home: { lat: REPORT_SPOT.lat + latOffset, lng: REPORT_SPOT.lng },
    radiusMiles,
    subscriptions,
  };
}

describe('selectRecipients', () => {
  test('includes a user whose home is inside their radius', () => {
    const result = selectRecipients(report, [candidate('near', 0.01, 1)]);
    expect(result).toHaveLength(1);
    expect(result[0].userId).toBe('near');
    expect(result[0].distanceMiles).toBeCloseTo(0.69, 2);
    expect(result[0].subscriptions).toEqual([sub(1)]);
  });

  test('skips a user whose home is outside their radius', () => {
    expect(selectRecipients(report, [candidate('far', 0.05, 1)])).toEqual([]);
  });

  test('uses each user’s own radius', () => {
    // Same spot (about 3.5 mi away): only the 5-mile user hears about it.
    const result = selectRecipients(report, [
      candidate('small', 0.05, 1),
      candidate('big', 0.05, 5),
    ]);
    expect(result.map((r) => r.userId)).toEqual(['big']);
  });

  test('a home exactly on the edge of the radius is included', () => {
    const edge = candidate('edge', 0.02, 0);
    edge.radiusMiles = distanceMiles(report.location, edge.home!);
    expect(selectRecipients(report, [edge]).map((r) => r.userId)).toEqual([
      'edge',
    ]);
  });

  test('just past the edge is excluded', () => {
    const past = candidate('past', 0.02, 0);
    past.radiusMiles = distanceMiles(report.location, past.home!) - 0.001;
    expect(selectRecipients(report, [past])).toEqual([]);
  });

  test('never alerts the pet’s owner', () => {
    const owner = candidate('owner', 0, 5);
    expect(selectRecipients(report, [owner])).toEqual([]);
  });

  test('skips a user with no push subscription', () => {
    const noDevice = candidate('no-device', 0.01, 1, []);
    expect(selectRecipients(report, [noDevice])).toEqual([]);
  });

  test('skips a user with no home location', () => {
    const homeless: AlertCandidate = { ...candidate('x', 0, 5), home: null };
    expect(selectRecipients(report, [homeless])).toEqual([]);
  });

  test('keeps every device of a user and sorts nearest first', () => {
    const result = selectRecipients(report, [
      candidate('further', 0.02, 5, [sub(2)]),
      candidate('closer', 0.01, 5, [sub(3), sub(4)]),
    ]);
    expect(result.map((r) => r.userId)).toEqual(['closer', 'further']);
    expect(result[0].subscriptions).toEqual([sub(3), sub(4)]);
  });
});

describe('buildAlert', () => {
  test('names the pet, species and distance, and links to the report', () => {
    expect(buildAlert(report, 0.6912)).toEqual({
      title: 'Lost dog nearby',
      body: 'Biscuit was reported lost 0.7 mi from your home. Keep an eye out!',
      url: '/reports/report-1',
    });
  });

  test('very close reports say "less than 0.1 mi"', () => {
    expect(buildAlert(report, 0.03).body).toContain('less than 0.1 mi');
  });

  test('lower-cases the species in the title', () => {
    expect(buildAlert({ ...report, species: 'Cat' }, 1).title).toBe(
      'Lost cat nearby',
    );
  });

  test('falls back to "pet" when species is blank', () => {
    expect(buildAlert({ ...report, species: '  ' }, 1).title).toBe(
      'Lost pet nearby',
    );
  });
});
