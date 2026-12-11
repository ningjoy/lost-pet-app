import { supabase } from './supabase';

export type PushSupport = 'supported' | 'ios-needs-install' | 'unsupported';

export type PushEnv = {
  serviceWorker: boolean;
  pushManager: boolean;
  notification: boolean;
  userAgent: string;
  standalone: boolean;
  maxTouchPoints: number;
};

/** Decode a url-safe base64 VAPID key into the bytes PushManager expects. */
export function urlBase64ToUint8Array(
  base64Url: string,
): Uint8Array<ArrayBuffer> {
  const padded = base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4);
  const binary = atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * iOS only exposes Push/Notification APIs to sites installed to the home
 * screen (iOS 16.4+), so a Safari tab needs a different message.
 */
export function getPushSupport(env: PushEnv): PushSupport {
  if (env.serviceWorker && env.pushManager && env.notification) {
    return 'supported';
  }
  // iPadOS Safari reports itself as a Mac; touch support gives it away.
  const isIOS =
    /iPhone|iPad|iPod/.test(env.userAgent) ||
    (/Macintosh/.test(env.userAgent) && env.maxTouchPoints > 1);
  if (isIOS && !env.standalone) return 'ios-needs-install';
  return 'unsupported';
}

export function currentPushEnv(): PushEnv {
  return {
    serviceWorker: 'serviceWorker' in navigator,
    pushManager: 'PushManager' in window,
    notification: 'Notification' in window,
    userAgent: navigator.userAgent,
    standalone:
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
  };
}

function sameBytes(a: ArrayBuffer | null, b: Uint8Array) {
  if (!a || a.byteLength !== b.length) return false;
  const view = new Uint8Array(a);
  return b.every((byte, i) => view[i] === byte);
}

export type PushRequest =
  | { permission: 'granted'; subscription: PushSubscriptionJSON }
  | { permission: 'denied' | 'default' };

function hasPushApi() {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
}

/**
 * For subscribing: waits for the service worker to be active, which a new
 * subscription needs. Only call after the user asked to turn alerts on.
 */
async function activePushManager(): Promise<PushManager> {
  return (await navigator.serviceWorker.ready).pushManager;
}

/**
 * For reading: the push manager if a service worker is registered, else null.
 * Never waits, unlike serviceWorker.ready, which hangs forever when
 * registration failed (e.g. Firefox private windows) and would block sign-out.
 */
async function registeredPushManager(): Promise<PushManager | null> {
  if (!hasPushApi()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return registration?.pushManager ?? null;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  return (await (await registeredPushManager())?.getSubscription()) ?? null;
}

export function notificationPermission():
  NotificationPermission | 'unsupported' {
  return typeof Notification === 'undefined'
    ? 'unsupported'
    : Notification.permission;
}

/**
 * The browser's current subscription, if it was made with this VAPID key.
 * Never prompts, so it is safe to call on page load.
 */
export async function getExistingSubscription(
  vapidPublicKey: string,
): Promise<PushSubscriptionJSON | null> {
  const existing = await currentSubscription();
  const key = urlBase64ToUint8Array(vapidPublicKey);
  return existing && sameBytes(existing.options.applicationServerKey, key)
    ? existing.toJSON()
    : null;
}

/**
 * Ask for permission, then subscribe. Saying no is a normal outcome, not an
 * error. Must be called from a user gesture (iOS requires it).
 */
export async function requestPushSubscription(
  vapidPublicKey: string,
): Promise<PushRequest> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return { permission };
  const existing = await getExistingSubscription(vapidPublicKey);
  return {
    permission,
    subscription: existing ?? (await renewSubscription(vapidPublicKey)),
  };
}

/**
 * Replace this device's subscription with a new one (new endpoint). Used when
 * the old one was made with another VAPID key or belongs to another account.
 * Needs permission already granted; never prompts.
 */
export async function renewSubscription(
  vapidPublicKey: string,
): Promise<PushSubscriptionJSON> {
  const manager = await activePushManager();
  await (await manager.getSubscription())?.unsubscribe();
  const subscription = await manager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
  });
  return subscription.toJSON();
}

/** This device's push endpoint (any VAPID key), or null. */
export async function currentEndpoint(): Promise<string | null> {
  return (await currentSubscription())?.endpoint ?? null;
}

export async function unsubscribeDevice(): Promise<void> {
  await (await currentSubscription())?.unsubscribe();
}

export async function sendTestPush(subscription: PushSubscriptionJSON) {
  const { error } = await supabase.functions.invoke('send-test-push', {
    body: { subscription },
  });
  if (error) throw error;
}
