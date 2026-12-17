import { beforeEach, describe, expect, test, vi } from 'vitest';
import * as push from './push';
import * as store from './pushSubscriptions';
import {
  disableAlerts,
  enableAlerts,
  forgetDeviceOnSignOut,
  sendTestAlert,
  syncAlerts,
} from './alerts';

vi.mock('./supabase', () => ({ supabase: {} }));
vi.mock('./push', () => ({
  requestPushSubscription: vi.fn(),
  getExistingSubscription: vi.fn(),
  renewSubscription: vi.fn(),
  currentEndpoint: vi.fn(),
  unsubscribeDevice: vi.fn(),
  notificationPermission: vi.fn(),
  sendTestPush: vi.fn(),
}));
vi.mock('./pushSubscriptions', async (importOriginal) => ({
  SubscriptionTakenError: (await importOriginal<typeof store>())
    .SubscriptionTakenError,
  saveSubscription: vi.fn(),
  removeSubscription: vi.fn(),
}));

const USER = 'user-1';
const KEY = 'AQ';
const sub = { endpoint: 'https://fcm.googleapis.com/a', keys: {} };
const renewed = { endpoint: 'https://fcm.googleapis.com/b', keys: {} };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(store.saveSubscription).mockResolvedValue();
  vi.mocked(store.removeSubscription).mockResolvedValue();
  vi.mocked(push.renewSubscription).mockResolvedValue(renewed);
});

describe('enableAlerts', () => {
  test('saves the subscription when the user allows', async () => {
    vi.mocked(push.requestPushSubscription).mockResolvedValue({
      permission: 'granted',
      subscription: sub,
    });
    expect(await enableAlerts(USER, KEY)).toBe('enabled');
    expect(store.saveSubscription).toHaveBeenCalledWith(USER, sub);
  });

  test('says no: returns denied and saves nothing', async () => {
    vi.mocked(push.requestPushSubscription).mockResolvedValue({
      permission: 'denied',
    });
    expect(await enableAlerts(USER, KEY)).toBe('denied');
    expect(store.saveSubscription).not.toHaveBeenCalled();
  });

  test('closes the prompt: returns dismissed and saves nothing', async () => {
    vi.mocked(push.requestPushSubscription).mockResolvedValue({
      permission: 'default',
    });
    expect(await enableAlerts(USER, KEY)).toBe('dismissed');
    expect(store.saveSubscription).not.toHaveBeenCalled();
  });

  test('device registered to another account: renews and saves the new one', async () => {
    vi.mocked(push.requestPushSubscription).mockResolvedValue({
      permission: 'granted',
      subscription: sub,
    });
    vi.mocked(store.saveSubscription)
      .mockRejectedValueOnce(new store.SubscriptionTakenError())
      .mockResolvedValueOnce();
    expect(await enableAlerts(USER, KEY)).toBe('enabled');
    expect(push.renewSubscription).toHaveBeenCalledWith(KEY);
    expect(store.saveSubscription).toHaveBeenLastCalledWith(USER, renewed);
  });

  test('other save errors propagate', async () => {
    vi.mocked(push.requestPushSubscription).mockResolvedValue({
      permission: 'granted',
      subscription: sub,
    });
    vi.mocked(store.saveSubscription).mockRejectedValue(new Error('down'));
    await expect(enableAlerts(USER, KEY)).rejects.toThrow('down');
    expect(push.renewSubscription).not.toHaveBeenCalled();
  });
});

describe('syncAlerts', () => {
  test('re-saves an existing subscription without prompting', async () => {
    vi.mocked(push.notificationPermission).mockReturnValue('granted');
    vi.mocked(push.getExistingSubscription).mockResolvedValue(sub);
    expect(await syncAlerts(USER, KEY)).toBe(true);
    expect(store.saveSubscription).toHaveBeenCalledWith(USER, sub);
    expect(push.requestPushSubscription).not.toHaveBeenCalled();
  });

  test.each(['default', 'denied', 'unsupported'] as const)(
    'does nothing when permission is %s',
    async (permission) => {
      vi.mocked(push.notificationPermission).mockReturnValue(permission);
      expect(await syncAlerts(USER, KEY)).toBe(false);
      expect(push.getExistingSubscription).not.toHaveBeenCalled();
      expect(store.saveSubscription).not.toHaveBeenCalled();
    },
  );

  test('does nothing when granted but this device has no subscription', async () => {
    vi.mocked(push.notificationPermission).mockReturnValue('granted');
    vi.mocked(push.getExistingSubscription).mockResolvedValue(null);
    expect(await syncAlerts(USER, KEY)).toBe(false);
    expect(store.saveSubscription).not.toHaveBeenCalled();
  });
});

describe('disableAlerts', () => {
  test('removes the row and unsubscribes this device', async () => {
    vi.mocked(push.currentEndpoint).mockResolvedValue(sub.endpoint);
    await disableAlerts();
    expect(store.removeSubscription).toHaveBeenCalledWith(sub.endpoint);
    expect(push.unsubscribeDevice).toHaveBeenCalled();
  });

  test('keeps the device subscribed if the row could not be removed', async () => {
    vi.mocked(push.currentEndpoint).mockResolvedValue(sub.endpoint);
    vi.mocked(store.removeSubscription).mockRejectedValue(new Error('down'));
    await expect(disableAlerts()).rejects.toThrow('down');
    expect(push.unsubscribeDevice).not.toHaveBeenCalled();
  });
});

describe('forgetDeviceOnSignOut', () => {
  test('removes the row for this device but keeps the browser subscription', async () => {
    vi.mocked(push.currentEndpoint).mockResolvedValue(sub.endpoint);
    await forgetDeviceOnSignOut();
    expect(store.removeSubscription).toHaveBeenCalledWith(sub.endpoint);
    expect(push.unsubscribeDevice).not.toHaveBeenCalled();
  });

  test('no subscription on this device: nothing to remove', async () => {
    vi.mocked(push.currentEndpoint).mockResolvedValue(null);
    await forgetDeviceOnSignOut();
    expect(store.removeSubscription).not.toHaveBeenCalled();
  });

  test('never throws, so sign-out always completes', async () => {
    vi.mocked(push.currentEndpoint).mockResolvedValue(sub.endpoint);
    vi.mocked(store.removeSubscription).mockRejectedValue(new Error('offline'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(forgetDeviceOnSignOut()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });
});

describe('sendTestAlert', () => {
  test('sends a test push to this device', async () => {
    vi.mocked(push.getExistingSubscription).mockResolvedValue(sub);
    await sendTestAlert(KEY);
    expect(push.sendTestPush).toHaveBeenCalledWith(sub);
  });

  test('throws if this device is not subscribed', async () => {
    vi.mocked(push.getExistingSubscription).mockResolvedValue(null);
    await expect(sendTestAlert(KEY)).rejects.toThrow(/not subscribed/i);
  });
});
