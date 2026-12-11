import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { ConfirmedSighting } from '../_shared/searchCircle';
import { createHandler, type SearchAreaDeps } from './handler';

const SECRET = 'webhook-secret';
const NOW = new Date('2026-12-01T15:00:00Z');
const REPORT = 'report-1';

// 0.5 mi apart (north), one hour apart: 0.5 mph. At NOW, 2 h after the
// latest sighting, the radius is 1 mi.
const twoSightings: ConfirmedSighting[] = [
  { lat: 40.11, lng: -88.21, seenAt: '2026-12-01T12:00:00Z' },
  { lat: 40.11 + 0.5 / 69.09, lng: -88.21, seenAt: '2026-12-01T13:00:00Z' },
];

let deps: SearchAreaDeps;

beforeEach(() => {
  deps = {
    secret: SECRET,
    now: () => NOW,
    loadConfirmedSightings: vi.fn(async () => twoSightings),
    saveCircle: vi.fn(async () => {}),
  };
});

type Row = { id?: string; report_id?: string; status?: string };

function event(type: string, record: Row | null, oldRecord: Row | null) {
  return {
    type,
    table: 'sightings',
    schema: 'public',
    record,
    old_record: oldRecord,
  };
}

const confirmed = event(
  'UPDATE',
  { id: 's2', report_id: REPORT, status: 'confirmed' },
  { id: 's2', report_id: REPORT, status: 'unconfirmed' },
);

function request(body: unknown, secret = SECRET, method = 'POST') {
  return new Request('http://localhost/functions/v1/update-search-area', {
    method,
    headers: { 'content-type': 'application/json', 'x-webhook-secret': secret },
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
}

async function call(req: Request) {
  const res = await createHandler(deps)(req);
  return { status: res.status, body: await res.json() };
}

describe('update-search-area: recomputing the circle', () => {
  test('confirming a second sighting saves a circle', async () => {
    const { status, body } = await call(request(confirmed));
    expect(status).toBe(200);
    expect(deps.loadConfirmedSightings).toHaveBeenCalledWith(REPORT);
    const [reportId, circle] = vi.mocked(deps.saveCircle).mock.calls[0];
    expect(reportId).toBe(REPORT);
    expect(circle?.radiusMiles).toBeCloseTo(1, 2);
    expect(circle?.sightingCount).toBe(2);
    expect(body).toMatchObject({ reportId: REPORT, saved: 'circle' });
  });

  test('confirming the first sighting saves "no circle"', async () => {
    vi.mocked(deps.loadConfirmedSightings).mockResolvedValue([twoSightings[0]]);
    const { body } = await call(request(confirmed));
    expect(deps.saveCircle).toHaveBeenCalledWith(REPORT, null);
    expect(body).toMatchObject({ saved: 'none' });
  });

  test('un-confirming (confirmed → rejected) recomputes too', async () => {
    vi.mocked(deps.loadConfirmedSightings).mockResolvedValue([twoSightings[0]]);
    await call(
      request(
        event(
          'UPDATE',
          { id: 's2', report_id: REPORT, status: 'rejected' },
          { id: 's2', report_id: REPORT, status: 'confirmed' },
        ),
      ),
    );
    expect(deps.saveCircle).toHaveBeenCalledWith(REPORT, null);
  });

  test('deleting a confirmed sighting recomputes', async () => {
    await call(
      request(
        event('DELETE', null, {
          id: 's2',
          report_id: REPORT,
          status: 'confirmed',
        }),
      ),
    );
    expect(deps.loadConfirmedSightings).toHaveBeenCalledWith(REPORT);
    expect(deps.saveCircle).toHaveBeenCalled();
  });

  test('uses the injected clock for the radius', async () => {
    deps.now = () => new Date('2026-12-01T14:00:00Z'); // 1 h after latest
    await call(request(confirmed));
    const [, circle] = vi.mocked(deps.saveCircle).mock.calls[0];
    expect(circle?.radiusMiles).toBeCloseTo(0.5, 2);
  });
});

describe('update-search-area: events that do not change the circle', () => {
  test('a new unconfirmed sighting is ignored', async () => {
    const { body } = await call(
      request(
        event(
          'INSERT',
          { id: 's3', report_id: REPORT, status: 'unconfirmed' },
          null,
        ),
      ),
    );
    expect(body).toMatchObject({ skipped: 'no confirmed sighting changed' });
    expect(deps.loadConfirmedSightings).not.toHaveBeenCalled();
    expect(deps.saveCircle).not.toHaveBeenCalled();
  });

  test('unconfirmed → rejected is ignored', async () => {
    await call(
      request(
        event(
          'UPDATE',
          { id: 's3', report_id: REPORT, status: 'rejected' },
          { id: 's3', report_id: REPORT, status: 'unconfirmed' },
        ),
      ),
    );
    expect(deps.saveCircle).not.toHaveBeenCalled();
  });

  test('events from other tables are ignored', async () => {
    const { body } = await call(
      request({ ...confirmed, table: 'lost_reports' }),
    );
    expect(body).toMatchObject({ skipped: 'not a sightings event' });
    expect(deps.saveCircle).not.toHaveBeenCalled();
  });
});

describe('update-search-area: request checks', () => {
  test('rejects a wrong secret', async () => {
    expect((await call(request(confirmed, 'nope'))).status).toBe(401);
    expect(deps.saveCircle).not.toHaveBeenCalled();
  });

  test('rejects everything when no secret is configured', async () => {
    deps.secret = '';
    expect((await call(request(confirmed, ''))).status).toBe(401);
  });

  test('only accepts POST', async () => {
    expect((await call(request(null, SECRET, 'GET'))).status).toBe(405);
  });

  test('rejects a body that is not JSON', async () => {
    const req = new Request('http://localhost', {
      method: 'POST',
      headers: { 'x-webhook-secret': SECRET },
      body: 'nope',
    });
    expect((await call(req)).status).toBe(400);
  });

  test('rejects a confirmed sighting without a report id', async () => {
    const { status } = await call(
      request(event('UPDATE', { id: 's2', status: 'confirmed' }, null)),
    );
    expect(status).toBe(400);
  });

  test('database errors become a 500', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(deps.saveCircle).mockRejectedValue(new Error('db down'));
    const { status, body } = await call(request(confirmed));
    expect(status).toBe(500);
    expect(body.error).toMatch(/db down/);
    error.mockRestore();
  });
});
