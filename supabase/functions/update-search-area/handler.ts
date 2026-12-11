// 7.4 update-search-area: recompute a report's search circle whenever the set
// of confirmed sightings changes. Called by the sightings webhook from 7.1
// (#47). Pure request handling with injected dependencies, so Vitest covers
// it; index.ts (added with #47's columns) wires in Supabase.
import { jsonResponse as json } from '../_shared/cors.ts';
import {
  computeSearchCircle,
  type ConfirmedSighting,
  type SearchCircle,
} from '../_shared/searchCircle.ts';

export type SearchAreaDeps = {
  /** Shared secret the webhook sends in the x-webhook-secret header. */
  secret: string;
  now: () => Date;
  loadConfirmedSightings: (reportId: string) => Promise<ConfirmedSighting[]>;
  /** Save the circle on the report; null clears it (fewer than 2 sightings). */
  saveCircle: (reportId: string, circle: SearchCircle | null) => Promise<void>;
};

type SightingRow = { report_id?: unknown; status?: unknown } | null;

type WebhookEvent = {
  type?: string;
  table?: string;
  record?: SightingRow;
  old_record?: SightingRow;
};

/** Constant-time string compare, so the secret can't be guessed by timing. */
function sameSecret(given: string, expected: string): boolean {
  if (!expected || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

const isConfirmed = (row: SightingRow | undefined) =>
  row?.status === 'confirmed';

function errorText(err: unknown) {
  return (err instanceof Error && err.message) || String(err);
}

export function createHandler(deps: SearchAreaDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== 'POST') {
      return json({ error: 'Method not allowed' }, 405);
    }
    if (!sameSecret(req.headers.get('x-webhook-secret') ?? '', deps.secret)) {
      return json({ error: 'Unauthorized' }, 401);
    }

    let event: WebhookEvent;
    try {
      event = await req.json();
    } catch {
      return json({ error: 'Body must be JSON' }, 400);
    }
    if (event?.table !== 'sightings') {
      return json({ skipped: 'not a sightings event' });
    }
    // Only a sighting entering or leaving "confirmed" moves the circle.
    if (!isConfirmed(event.record) && !isConfirmed(event.old_record)) {
      return json({ skipped: 'no confirmed sighting changed' });
    }
    const reportId = event.record?.report_id ?? event.old_record?.report_id;
    if (typeof reportId !== 'string' || !reportId) {
      return json({ error: 'Missing report id' }, 400);
    }

    try {
      const sightings = await deps.loadConfirmedSightings(reportId);
      const circle = computeSearchCircle(sightings, deps.now());
      await deps.saveCircle(reportId, circle);
      return json({ reportId, saved: circle ? 'circle' : 'none', circle });
    } catch (err) {
      const message = errorText(err);
      console.error('update-search-area failed', reportId, message);
      return json({ error: message }, 500);
    }
  };
}
