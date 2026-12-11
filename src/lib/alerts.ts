// What the app does with alerts, combining the browser (push.ts) and the
// database (pushSubscriptions.ts). UI code should only need this module.
import {
  currentEndpoint,
  getExistingSubscription,
  notificationPermission,
  renewSubscription,
  requestPushSubscription,
  sendTestPush,
  unsubscribeDevice,
} from './push';
import {
  SubscriptionTakenError,
  removeSubscription,
  saveSubscription,
} from './pushSubscriptions';

export type EnableResult = 'enabled' | 'denied' | 'dismissed';

async function save(
  userId: string,
  subscription: PushSubscriptionJSON,
  vapidKey: string,
) {
  try {
    await saveSubscription(userId, subscription);
  } catch (err) {
    if (!(err instanceof SubscriptionTakenError)) throw err;
    // Still registered to someone else: get a new endpoint for this user.
    await saveSubscription(userId, await renewSubscription(vapidKey));
  }
}

/** Ask permission and save the subscription. Call from a button tap. */
export async function enableAlerts(
  userId: string,
  vapidKey: string,
): Promise<EnableResult> {
  const result = await requestPushSubscription(vapidKey);
  if (result.permission !== 'granted') {
    return result.permission === 'denied' ? 'denied' : 'dismissed';
  }
  await save(userId, result.subscription, vapidKey);
  return 'enabled';
}

/**
 * After sign-in: if this device already allowed alerts, save its subscription
 * for the user. Never prompts. Returns whether alerts are on.
 */
export async function syncAlerts(
  userId: string,
  vapidKey: string,
): Promise<boolean> {
  if (notificationPermission() !== 'granted') return false;
  const subscription = await getExistingSubscription(vapidKey);
  if (!subscription) return false;
  await save(userId, subscription, vapidKey);
  return true;
}

/** "Turn off alerts" on this device. */
export async function disableAlerts(): Promise<void> {
  const endpoint = await currentEndpoint();
  // Remove the row first; if that fails, the device stays consistent.
  if (endpoint) await removeSubscription(endpoint);
  await unsubscribeDevice();
}

/**
 * Before sign-out: stop alerts for this account on this device. The browser
 * subscription is kept so the next sign-in can reuse it without a prompt.
 * Never throws, so sign-out always completes.
 */
export async function forgetDeviceOnSignOut(): Promise<void> {
  try {
    const endpoint = await currentEndpoint();
    if (endpoint) await removeSubscription(endpoint);
  } catch (err) {
    console.warn('Could not remove push subscription on sign-out', err);
  }
}

/** Send this device a test alert (via the send-test-push function). */
export async function sendTestAlert(vapidKey: string): Promise<void> {
  const subscription = await getExistingSubscription(vapidKey);
  if (!subscription) throw new Error('This device is not subscribed');
  await sendTestPush(subscription);
}
