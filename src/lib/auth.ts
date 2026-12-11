import { useEffect } from 'react';
import { forgetDeviceOnSignOut, syncAlerts } from './alerts';
import { supabase } from './supabase';

/**
 * Sign out, first removing this device's push subscription. The delete must
 * run while still signed in, because RLS only lets owners delete their rows.
 */
export async function signOut(): Promise<void> {
  await forgetDeviceOnSignOut();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

/**
 * When a user signs in on a device that already allowed alerts, save the
 * subscription for them (no prompt). Mount once, high in the tree.
 */
export function useAlertsSync(userId: string | undefined, vapidKey: string) {
  useEffect(() => {
    if (!userId || !vapidKey) return;
    syncAlerts(userId, vapidKey).catch((err) =>
      console.warn('Could not sync push subscription', err),
    );
  }, [userId, vapidKey]);
}
