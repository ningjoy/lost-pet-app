// 7.4 update-search-area: recompute a report's search circle whenever the set
// of confirmed sightings changes. Called by the sightings webhook from 7.1
// (#47). Pure request handling with injected dependencies, so Vitest covers
// it; index.ts (added with #47's columns) wires in Supabase.
import { jsonResponse as json } from '../_shared/cors.ts';
import { errorText } from '../_shared/errors.ts';
import {
  computeSearchCircle,
  type ConfirmedSighting,
  type SearchCircle,
} from '../_shared/searchCircle.ts';
import { readWebhook } from '../_shared/webhook.ts';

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
} | null;

const isConfirmed = (row: SightingRow | undefined) =>
  row?.status === 'confirmed';

export function createHandler(deps: SearchAreaDeps) {
  return async (req: Request): Promise<Response> => {
    const { event, response } = await readWebhook<WebhookEvent>(
      req,
      deps.secret,
    );
    if (response) return response;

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
