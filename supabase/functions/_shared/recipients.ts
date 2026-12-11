// 3.4 Who gets alerted: decide which users hear about a lost pet, and what the
// alert says. Pure code (no database), so notify-nearby can unit test it.
import { distanceMiles, type LatLng } from './geo.ts';

/** A stored push subscription (one row of push_subscriptions). */
export type StoredSubscription = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

/** The lost report being announced. */
export type AlertReport = {
  id: string;
  ownerId: string;
  location: LatLng;
  petName: string;
  species: string;
};

/** A user who might be alerted: their home, chosen radius, and devices. */
export type AlertCandidate = {
  userId: string;
  home: LatLng | null;
  radiusMiles: number;
  subscriptions: StoredSubscription[];
};

export type Recipient = {
  userId: string;
  distanceMiles: number;
  subscriptions: StoredSubscription[];
};

/** Push payload, in the shape the service worker's parsePushPayload reads. */
export type AlertPayload = { title: string; body: string; url: string };

// Floating-point slack so a home exactly on the radius counts as inside.
const EDGE_TOLERANCE_MILES = 1e-9;

/**
 * Users whose home is within their own alert radius of the report, nearest
 * first. Skips the pet's owner and anyone with no home or no device to reach.
 */
export function selectRecipients(
  report: AlertReport,
  candidates: AlertCandidate[],
): Recipient[] {
  const recipients: Recipient[] = [];
  for (const c of candidates) {
    if (c.userId === report.ownerId) continue;
    if (!c.home || c.subscriptions.length === 0) continue;
    const distance = distanceMiles(report.location, c.home);
    if (distance > c.radiusMiles + EDGE_TOLERANCE_MILES) continue;
    recipients.push({
      userId: c.userId,
      distanceMiles: distance,
      subscriptions: c.subscriptions,
    });
  }
  return recipients.sort((a, b) => a.distanceMiles - b.distanceMiles);
}

function formatDistance(miles: number): string {
  return miles < 0.1 ? 'less than 0.1 mi' : `${miles.toFixed(1)} mi`;
}

/** The notification a recipient sees. Tapping it opens the report. */
export function buildAlert(
  report: AlertReport,
  distance: number,
): AlertPayload {
  const species = report.species.trim().toLowerCase() || 'pet';
  return {
    title: `Lost ${species} nearby`,
    body: `${report.petName} was reported lost ${formatDistance(distance)} from your home. Keep an eye out!`,
    url: `/reports/${report.id}`,
  };
}
