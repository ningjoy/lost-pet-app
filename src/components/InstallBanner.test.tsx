import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import InstallBanner from './InstallBanner';
import type { PushEnv } from '../lib/push';

const { currentPushEnv } = vi.hoisted(() => ({ currentPushEnv: vi.fn() }));

vi.mock('../lib/push', () => ({ currentPushEnv }));

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';

function setEnv(overrides: Partial<PushEnv>) {
  currentPushEnv.mockReturnValue({
    serviceWorker: true,
    pushManager: false,
    notification: false,
    userAgent: '',
    standalone: false,
    maxTouchPoints: 0,
    ...overrides,
  });
}

describe('InstallBanner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(cleanup);

  it('shows the steps in iPhone Safari when not installed', () => {
    setEnv({ userAgent: IPHONE_SAFARI, maxTouchPoints: 5 });
    render(<InstallBanner />);
    expect(screen.getByText('Install Lost Pet to get alerts')).toBeTruthy();
    expect(screen.getByText(/Add to Home Screen/)).toBeTruthy();
  });

  it('is hidden in the installed app', () => {
    setEnv({ userAgent: IPHONE_SAFARI, maxTouchPoints: 5, standalone: true });
    render(<InstallBanner />);
    expect(screen.queryByText('Install Lost Pet to get alerts')).toBeNull();
  });

  it('is hidden on Android', () => {
    setEnv({ userAgent: ANDROID_CHROME, maxTouchPoints: 5 });
    render(<InstallBanner />);
    expect(screen.queryByText('Install Lost Pet to get alerts')).toBeNull();
  });

  it('is hidden on desktop', () => {
    setEnv({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' });
    render(<InstallBanner />);
    expect(screen.queryByText('Install Lost Pet to get alerts')).toBeNull();
  });
});
