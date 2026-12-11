import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { AlertCandidate, StoredSubscription } from '../_shared/recipients';
import {
  createHandler,
  isExpiredStatus,
  type NotifyDeps,
  type ReportForAlert,
} from './handler';

const SECRET = 'webhook-secret';
const SPOT = { lat: 40.1106, lng: -88.2073 };

const report: ReportForAlert = {
  id: 'report-1',
  ownerId: 'alice',
  status: 'open',
  location: SPOT,
  petName: 'Biscuit',
  species: 'dog',
};

const sub = (name: string): StoredSubscription => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
  p256dh: `p-${name}`,
  auth: `a-${name}`,
});

const candidates: AlertCandidate[] = [
  // owner: never alerted
  {
    userId: 'alice',
    home: SPOT,
    radiusMiles: 5,
    subscriptions: [sub('alice')],
  },
  // ~0.7 mi away, radius 1: alerted on both devices
  {
    userId: 'bob',
    home: { lat: SPOT.lat + 0.01, lng: SPOT.lng },
    radiusMiles: 1,
    subscriptions: [sub('bob-phone'), sub('bob-laptop')],
  },
  // ~3.5 mi away, radius 1: out of range
  {
    userId: 'carol',
    home: { lat: SPOT.lat + 0.05, lng: SPOT.lng },
    radiusMiles: 1,
    subscriptions: [sub('carol')],
  },
];

let deps: NotifyDeps;

beforeEach(() => {
  deps = {
    secret: SECRET,
    loadReport: vi.fn(async () => report),
    loadCandidates: vi.fn(async () => candidates),
    sendPush: vi.fn(async () => 'sent' as const),
    deleteSubscription: vi.fn(async () => {}),
  };
});

function webhook(
  body: unknown,
  {
    secret = SECRET,
    method = 'POST',
  }: { secret?: string; method?: string } = {},
) {
  return new Request('http://localhost/functions/v1/notify-nearby', {
    method,
    headers: { 'content-type': 'application/json', 'x-webhook-secret': secret },
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
}

const insertEvent = {
  type: 'INSERT',
  table: 'lost_reports',
  schema: 'public',
  record: { id: 'report-1', status: 'open' },
  old_record: null,
};

async function call(req: Request) {
  const res = await createHandler(deps)(req);
  return { status: res.status, body: await res.json() };
}

describe('notify-nearby: who gets the push', () => {
  test('sends one push per subscription of each user in range', async () => {
    const { status, body } = await call(webhook(insertEvent));
    expect(status).toBe(200);
    expect(body).toEqual({
      recipients: 1,
      sent: 2,
      expired: 0,
      failed: 0,
      invalid: 0,
    });

    const sent = vi.mocked(deps.sendPush).mock.calls;
    expect(sent.map(([s]) => s.endpoint)).toEqual([
      sub('bob-phone').endpoint,
      sub('bob-laptop').endpoint,
    ]);
    expect(JSON.parse(sent[0][1])).toEqual({
      title: 'Lost dog nearby',
      body: 'Biscuit was reported lost 0.7 mi from your home. Keep an eye out!',
      url: '/reports/report-1',
    });
  });

  test('loads the report and candidates for the inserted id', async () => {
    await call(webhook(insertEvent));
    expect(deps.loadReport).toHaveBeenCalledWith('report-1');
    expect(deps.loadCandidates).toHaveBeenCalledWith('report-1');
  });

  test('nobody in range: sends nothing', async () => {
    vi.mocked(deps.loadCandidates).mockResolvedValue([candidates[2]]);
    const { body } = await call(webhook(insertEvent));
    expect(body).toEqual({
      recipients: 0,
      sent: 0,
      expired: 0,
      failed: 0,
      invalid: 0,
    });
    expect(deps.sendPush).not.toHaveBeenCalled();
  });
});

describe('notify-nearby: closed or unknown reports', () => {
  test('no alerts for a report that is already found', async () => {
    vi.mocked(deps.loadReport).mockResolvedValue({
      ...report,
      status: 'found',
    });
    const { status, body } = await call(webhook(insertEvent));
    expect(status).toBe(200);
    expect(body).toMatchObject({ skipped: 'report is not open' });
    expect(deps.sendPush).not.toHaveBeenCalled();
  });

  test('report deleted before we ran: nothing to send', async () => {
    vi.mocked(deps.loadReport).mockResolvedValue(null);
    const { body } = await call(webhook(insertEvent));
    expect(body).toMatchObject({ skipped: 'report not found' });
    expect(deps.loadCandidates).not.toHaveBeenCalled();
  });

  test('ignores UPDATE and DELETE events', async () => {
    const { body } = await call(webhook({ ...insertEvent, type: 'UPDATE' }));
    expect(body).toMatchObject({ skipped: 'not an insert' });
    expect(deps.loadReport).not.toHaveBeenCalled();
  });
});

describe('notify-nearby: expired and failing subscriptions', () => {
  test('deletes subscriptions the push service says are gone', async () => {
    vi.mocked(deps.sendPush).mockImplementation(async (s) =>
      s.endpoint === sub('bob-laptop').endpoint ? 'gone' : 'sent',
    );
    const { body } = await call(webhook(insertEvent));
    expect(body).toEqual({
      recipients: 1,
      sent: 1,
      expired: 1,
      failed: 0,
      invalid: 0,
    });
    expect(deps.deleteSubscription).toHaveBeenCalledTimes(1);
    expect(deps.deleteSubscription).toHaveBeenCalledWith(
      sub('bob-laptop').endpoint,
    );
  });

  test('one failed send does not stop the others', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(deps.sendPush).mockImplementation(async (s) => {
      if (s.endpoint === sub('bob-phone').endpoint) throw new Error('500');
      return 'sent';
    });
    const { status, body } = await call(webhook(insertEvent));
    expect(status).toBe(200);
    expect(body).toEqual({
      recipients: 1,
      sent: 1,
      expired: 0,
      failed: 1,
      invalid: 0,
    });
    expect(deps.deleteSubscription).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  test('never sends to an endpoint that is not a browser push service', async () => {
    vi.mocked(deps.loadCandidates).mockResolvedValue([
      {
        ...candidates[1],
        subscriptions: [
          sub('bob-phone'),
          { endpoint: 'https://evil.example/hook', p256dh: 'p', auth: 'a' },
        ],
      },
    ]);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { body } = await call(webhook(insertEvent));
    expect(
      vi.mocked(deps.sendPush).mock.calls.map(([s]) => s.endpoint),
    ).toEqual([sub('bob-phone').endpoint]);
    expect(body).toEqual({
      recipients: 1,
      sent: 1,
      expired: 0,
      failed: 0,
      invalid: 1,
    });
    warn.mockRestore();
  });

  test('an expired subscription that cannot be deleted still counts as expired', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(deps.sendPush).mockResolvedValue('gone');
    vi.mocked(deps.deleteSubscription).mockRejectedValue(new Error('db down'));
    const { body } = await call(webhook(insertEvent));
    expect(body).toEqual({
      recipients: 1,
      sent: 0,
      expired: 2,
      failed: 0,
      invalid: 0,
    });
    expect(error).toHaveBeenCalledWith(
      'could not delete expired subscription',
      expect.any(String),
    );
    error.mockRestore();
  });
});

describe('notify-nearby: request checks', () => {
  test('rejects a wrong webhook secret', async () => {
    const { status } = await call(webhook(insertEvent, { secret: 'nope' }));
    expect(status).toBe(401);
    expect(deps.loadReport).not.toHaveBeenCalled();
  });

  test('rejects everything when no secret is configured', async () => {
    deps.secret = '';
    const { status } = await call(webhook(insertEvent, { secret: '' }));
    expect(status).toBe(401);
  });

  test('only accepts POST', async () => {
    const { status } = await call(webhook(null, { method: 'GET' }));
    expect(status).toBe(405);
  });

  test('rejects a body that is not JSON', async () => {
    const req = new Request('http://localhost', {
      method: 'POST',
      headers: { 'x-webhook-secret': SECRET },
      body: 'not json',
    });
    expect((await call(req)).status).toBe(400);
  });

  test('rejects an insert without a record id', async () => {
    const { status } = await call(webhook({ ...insertEvent, record: {} }));
    expect(status).toBe(400);
  });

  test('database errors become a 500', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(deps.loadCandidates).mockRejectedValue(new Error('db down'));
    const { status, body } = await call(webhook(insertEvent));
    expect(status).toBe(500);
    expect(body.error).toMatch(/db down/);
    error.mockRestore();
  });
});

describe('isExpiredStatus', () => {
  test('404 and 410 mean the subscription is gone', () => {
    expect(isExpiredStatus(404)).toBe(true);
    expect(isExpiredStatus(410)).toBe(true);
  });

  test('other failures are not treated as expired', () => {
    for (const status of [400, 401, 403, 413, 429, 500, 503]) {
      expect(isExpiredStatus(status)).toBe(false);
    }
  });
});
