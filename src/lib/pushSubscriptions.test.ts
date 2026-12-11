import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  SubscriptionTakenError,
  removeSubscription,
  saveSubscription,
} from './pushSubscriptions';

const upsert = vi.fn();
const eq = vi.fn();
const del = vi.fn(() => ({ eq }));
const from = vi.fn<(table: string) => unknown>(() => ({
  upsert,
  delete: del,
}));
vi.mock('./supabase', () => ({ supabase: { from: (t: string) => from(t) } }));

const USER = '11111111-1111-1111-1111-111111111111';
const sub: PushSubscriptionJSON = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
  keys: { p256dh: 'P256', auth: 'AUTH' },
};

beforeEach(() => {
  vi.clearAllMocks();
  upsert.mockResolvedValue({ error: null });
  eq.mockResolvedValue({ error: null });
});

describe('saveSubscription', () => {
  test('upserts the row for this user, keyed by endpoint', async () => {
    await saveSubscription(USER, sub);
    expect(from).toHaveBeenCalledWith('push_subscriptions');
    expect(upsert).toHaveBeenCalledWith(
      {
        user_id: USER,
        endpoint: sub.endpoint,
        p256dh: 'P256',
        auth: 'AUTH',
      },
      { onConflict: 'endpoint' },
    );
  });

  test('rejects a subscription without keys', async () => {
    await expect(
      saveSubscription(USER, { endpoint: sub.endpoint }),
    ).rejects.toThrow(/incomplete/i);
    expect(upsert).not.toHaveBeenCalled();
  });

  test.each(['42501', '23505'])(
    'reports an endpoint owned by another account (%s) as SubscriptionTakenError',
    async (code) => {
      upsert.mockResolvedValue({ error: { code, message: 'rls' } });
      await expect(saveSubscription(USER, sub)).rejects.toBeInstanceOf(
        SubscriptionTakenError,
      );
    },
  );

  test('passes other database errors through', async () => {
    upsert.mockResolvedValue({ error: { code: '08006', message: 'down' } });
    await expect(saveSubscription(USER, sub)).rejects.toThrow('down');
  });
});

describe('removeSubscription', () => {
  test('deletes the row for this endpoint', async () => {
    await removeSubscription(sub.endpoint!);
    expect(from).toHaveBeenCalledWith('push_subscriptions');
    expect(eq).toHaveBeenCalledWith('endpoint', sub.endpoint);
  });

  test('throws on a database error', async () => {
    eq.mockResolvedValue({ error: { code: '08006', message: 'down' } });
    await expect(removeSubscription(sub.endpoint!)).rejects.toThrow('down');
  });
});
