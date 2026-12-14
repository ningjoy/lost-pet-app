import { describe, expect, it } from 'vitest';
import { isIosSafariNotInstalled } from './install';
import type { PushEnv } from './push';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.0.0 Mobile/15E148 Safari/604.1';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const MAC_SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';

function env(overrides: Partial<PushEnv>): PushEnv {
  return {
    serviceWorker: true,
    pushManager: false,
    notification: false,
    userAgent: '',
    standalone: false,
    maxTouchPoints: 0,
    ...overrides,
  };
}

describe('isIosSafariNotInstalled', () => {
  it('is true in an iPhone Safari tab', () => {
    expect(
      isIosSafariNotInstalled(
        env({ userAgent: IPHONE_SAFARI, maxTouchPoints: 5 }),
      ),
    ).toBe(true);
  });

  it('is false once the app is installed to the Home Screen', () => {
    expect(
      isIosSafariNotInstalled(
        env({ userAgent: IPHONE_SAFARI, maxTouchPoints: 5, standalone: true }),
      ),
    ).toBe(false);
  });

  it('is false on Android', () => {
    expect(
      isIosSafariNotInstalled(
        env({ userAgent: ANDROID_CHROME, maxTouchPoints: 5 }),
      ),
    ).toBe(false);
  });

  it('is false on a desktop Mac', () => {
    expect(isIosSafariNotInstalled(env({ userAgent: MAC_SAFARI }))).toBe(false);
  });

  it('is false in Chrome on iPhone', () => {
    expect(
      isIosSafariNotInstalled(
        env({ userAgent: IPHONE_CHROME, maxTouchPoints: 5 }),
      ),
    ).toBe(false);
  });

  it('treats iPad Safari, which reports as a Mac, as iOS', () => {
    expect(
      isIosSafariNotInstalled(
        env({ userAgent: MAC_SAFARI, maxTouchPoints: 5 }),
      ),
    ).toBe(true);
  });
});
