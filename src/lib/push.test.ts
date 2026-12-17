import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  currentEndpoint,
  getExistingSubscription,
  getPushSupport,
  notificationPermission,
  renewSubscription,
  requestPushSubscription,
  unsubscribeDevice,
  urlBase64ToUint8Array,
} from './push';

vi.mock('./supabase', () => ({ supabase: {} }));

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const IPAD_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';

describe('urlBase64ToUint8Array', () => {
  test('decodes url-safe base64 without padding', () => {
    // bytes 0xfb 0xff 0xbf -> standard "+/+/" style chars in url-safe form
    expect(Array.from(urlBase64ToUint8Array('-_-_'))).toEqual([
      0xfb, 0xff, 0xbf,
    ]);
    expect(Array.from(urlBase64ToUint8Array('AQ'))).toEqual([1]);
  });
});

describe('getPushSupport', () => {
  const full = { serviceWorker: true, pushManager: true, notification: true };
  const phone = { standalone: false, maxTouchPoints: 5 };

  test('supported when all APIs exist', () => {
    expect(getPushSupport({ ...full, ...phone, userAgent: ANDROID_UA })).toBe(
      'supported',
    );
  });

  test('iPhone in a Safari tab must be installed first', () => {
    expect(
      getPushSupport({
        serviceWorker: true,
        pushManager: false,
        notification: false,
        userAgent: IPHONE_UA,
        standalone: false,
        maxTouchPoints: 0,
      }),
    ).toBe('ios-needs-install');
  });

  test('installed iPhone with APIs is supported', () => {
    expect(
      getPushSupport({
        ...full,
        ...phone,
        userAgent: IPHONE_UA,
        standalone: true,
      }),
    ).toBe('supported');
  });

  test('installed iPhone without APIs (iOS < 16.4) is unsupported', () => {
    expect(
      getPushSupport({
        serviceWorker: true,
        pushManager: false,
        notification: false,
        userAgent: IPHONE_UA,
        standalone: true,
        maxTouchPoints: 0,
      }),
    ).toBe('unsupported');
  });

  test('iPad in a Safari tab (reports as Mac) must be installed first', () => {
    expect(
      getPushSupport({
        serviceWorker: true,
        pushManager: false,
        notification: false,
        userAgent: IPAD_UA,
        standalone: false,
        maxTouchPoints: 5,
      }),
    ).toBe('ios-needs-install');
  });

  test('other browsers without APIs are unsupported', () => {
    expect(
      getPushSupport({
        serviceWorker: false,
        pushManager: false,
        notification: false,
        userAgent: ANDROID_UA,
        standalone: false,
        maxTouchPoints: 0,
      }),
    ).toBe('unsupported');
  });
});

describe('browser subscription helpers', () => {
  afterEach(() => vi.unstubAllGlobals());

  const freshJson = {
    endpoint: 'https://push.example/new',
    keys: { p256dh: 'p', auth: 'a' },
  };

  function stubBrowser(permission: NotificationPermission) {
    const getSubscription = vi.fn().mockResolvedValue(null);
    const subscribe = vi.fn().mockResolvedValue({ toJSON: () => freshJson });
    const requestPermission = vi.fn().mockResolvedValue(permission);
    vi.stubGlobal('Notification', { permission, requestPermission });
    const registration = { pushManager: { getSubscription, subscribe } };
    vi.stubGlobal('navigator', {
      serviceWorker: {
        ready: Promise.resolve(registration),
        getRegistration: vi.fn().mockResolvedValue(registration),
      },
    });
    return { subscribe, getSubscription, requestPermission };
  }

  function existingSub(keyBytes: number[]) {
    const json = { endpoint: 'https://push.example/old', keys: {} };
    return {
      json,
      sub: {
        endpoint: json.endpoint,
        options: { applicationServerKey: new Uint8Array(keyBytes).buffer },
        toJSON: () => json,
        unsubscribe: vi.fn().mockResolvedValue(true),
      },
    };
  }

  describe('requestPushSubscription', () => {
    test('granted: subscribes with the VAPID key and returns it', async () => {
      const { subscribe } = stubBrowser('granted');
      expect(await requestPushSubscription('AQ')).toEqual({
        permission: 'granted',
        subscription: freshJson,
      });
      const opts = subscribe.mock.calls[0][0];
      expect(opts.userVisibleOnly).toBe(true);
      expect(Array.from(opts.applicationServerKey)).toEqual([1]);
    });

    test('reuses an existing subscription made with the same key', async () => {
      const { subscribe, getSubscription } = stubBrowser('granted');
      const { sub, json } = existingSub([1]);
      getSubscription.mockResolvedValue(sub);
      expect(await requestPushSubscription('AQ')).toEqual({
        permission: 'granted',
        subscription: json,
      });
      expect(subscribe).not.toHaveBeenCalled();
      expect(sub.unsubscribe).not.toHaveBeenCalled();
    });

    test('replaces a subscription made with an old key', async () => {
      const { subscribe, getSubscription } = stubBrowser('granted');
      const { sub } = existingSub([9, 9]);
      getSubscription.mockResolvedValue(sub);
      const result = await requestPushSubscription('AQ');
      expect(result).toEqual({
        permission: 'granted',
        subscription: freshJson,
      });
      expect(sub.unsubscribe).toHaveBeenCalled();
      expect(subscribe).toHaveBeenCalled();
    });

    test.each(['denied', 'default'] as const)(
      '%s: returns the answer without subscribing or throwing',
      async (answer) => {
        const { subscribe } = stubBrowser(answer);
        expect(await requestPushSubscription('AQ')).toEqual({
          permission: answer,
        });
        expect(subscribe).not.toHaveBeenCalled();
      },
    );
  });

  describe('getExistingSubscription', () => {
    test('returns a matching subscription without prompting', async () => {
      const { getSubscription, requestPermission } = stubBrowser('granted');
      const { sub, json } = existingSub([1]);
      getSubscription.mockResolvedValue(sub);
      expect(await getExistingSubscription('AQ')).toEqual(json);
      expect(requestPermission).not.toHaveBeenCalled();
    });

    test('ignores a subscription with an old key', async () => {
      const { getSubscription } = stubBrowser('granted');
      getSubscription.mockResolvedValue(existingSub([9]).sub);
      expect(await getExistingSubscription('AQ')).toBeNull();
    });
  });

  test('renewSubscription drops the old subscription and makes a new one', async () => {
    const { getSubscription, subscribe, requestPermission } =
      stubBrowser('granted');
    const { sub } = existingSub([1]);
    getSubscription.mockResolvedValue(sub);
    expect(await renewSubscription('AQ')).toEqual(freshJson);
    expect(sub.unsubscribe).toHaveBeenCalled();
    expect(subscribe).toHaveBeenCalled();
    expect(requestPermission).not.toHaveBeenCalled();
  });

  describe('currentEndpoint / unsubscribeDevice', () => {
    test('return null / do nothing without push support', async () => {
      vi.stubGlobal('navigator', {});
      expect(await currentEndpoint()).toBeNull();
      await expect(unsubscribeDevice()).resolves.toBeUndefined();
    });

    test('do not wait forever when no service worker is registered', async () => {
      // e.g. Firefox private windows: the API exists but registration fails,
      // so serviceWorker.ready never resolves. Sign-out calls these first.
      vi.stubGlobal('navigator', {
        serviceWorker: {
          ready: new Promise(() => {}),
          getRegistration: vi.fn().mockResolvedValue(undefined),
        },
      });
      expect(await currentEndpoint()).toBeNull();
      await expect(unsubscribeDevice()).resolves.toBeUndefined();
      expect(await getExistingSubscription('AQ')).toBeNull();
    });

    test('use the browser subscription when there is one', async () => {
      const { getSubscription } = stubBrowser('granted');
      const { sub } = existingSub([9]);
      getSubscription.mockResolvedValue(sub);
      expect(await currentEndpoint()).toBe('https://push.example/old');
      await unsubscribeDevice();
      expect(sub.unsubscribe).toHaveBeenCalled();
    });
  });

  test('notificationPermission reports unsupported without the API', () => {
    vi.stubGlobal('Notification', undefined);
    expect(notificationPermission()).toBe('unsupported');
    vi.stubGlobal('Notification', { permission: 'denied' });
    expect(notificationPermission()).toBe('denied');
  });
});
