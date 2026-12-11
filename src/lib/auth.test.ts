import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import * as alerts from './alerts';
import { signOut, useAlertsSync } from './auth';

const calls: string[] = [];

vi.mock('./supabase', () => ({
  supabase: {
    auth: {
      signOut: vi.fn(async () => {
        calls.push('auth.signOut');
        return { error: null };
      }),
    },
  },
}));
vi.mock('./alerts', () => ({
  forgetDeviceOnSignOut: vi.fn(async () => {
    calls.push('forgetDevice');
  }),
  syncAlerts: vi.fn(),
}));

import { supabase } from './supabase';

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
});

describe('signOut', () => {
  test('removes this device subscription before ending the session', async () => {
    await signOut();
    expect(calls).toEqual(['forgetDevice', 'auth.signOut']);
  });

  test('throws if Supabase sign-out fails', async () => {
    vi.mocked(supabase.auth.signOut).mockResolvedValueOnce({
      error: new Error('nope'),
    } as never);
    await expect(signOut()).rejects.toThrow('nope');
  });
});

describe('useAlertsSync', () => {
  test('syncs alerts for the signed-in user', async () => {
    vi.mocked(alerts.syncAlerts).mockResolvedValue(true);
    renderHook(() => useAlertsSync('user-1', 'AQ'));
    await waitFor(() =>
      expect(alerts.syncAlerts).toHaveBeenCalledWith('user-1', 'AQ'),
    );
  });

  test('does nothing when signed out or without a VAPID key', () => {
    renderHook(() => useAlertsSync(undefined, 'AQ'));
    renderHook(() => useAlertsSync('user-1', ''));
    expect(alerts.syncAlerts).not.toHaveBeenCalled();
  });

  test('swallows sync errors (alerts are best-effort here)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.mocked(alerts.syncAlerts).mockRejectedValue(new Error('offline'));
    renderHook(() => useAlertsSync('user-1', 'AQ'));
    await waitFor(() => expect(warn).toHaveBeenCalled());
  });
});
