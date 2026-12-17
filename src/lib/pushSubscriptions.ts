import { supabase } from './supabase';

/**
 * The endpoint is already saved under another account (e.g. sign-out on this
 * device never reached the server). RLS hides that row, so the upsert fails.
 * The fix is a fresh browser subscription, which gets a new endpoint.
 */
export class SubscriptionTakenError extends Error {
  constructor() {
    super('This device is registered to another account');
    this.name = 'SubscriptionTakenError';
  }
}

// 42501: RLS rejected updating the other user's row; 23505: unique endpoint.
const TAKEN_CODES = new Set(['42501', '23505']);

/** Save (or refresh) this device's subscription for the signed-in user. */
export async function saveSubscription(
  userId: string,
  subscription: PushSubscriptionJSON,
): Promise<void> {
  const { endpoint, keys } = subscription;
  if (!endpoint || !keys?.p256dh || !keys?.auth) {
    throw new Error('Push subscription is incomplete');
  }
  const { error } = await supabase
    .from('push_subscriptions')
    .upsert(
      { user_id: userId, endpoint, p256dh: keys.p256dh, auth: keys.auth },
      { onConflict: 'endpoint' },
    );
  if (error && TAKEN_CODES.has(error.code)) throw new SubscriptionTakenError();
  if (error) throw new Error(error.message);
}

export async function removeSubscription(endpoint: string): Promise<void> {
  const { error } = await supabase
    .from('push_subscriptions')
    .delete()
    .eq('endpoint', endpoint);
  if (error) throw new Error(error.message);
}
