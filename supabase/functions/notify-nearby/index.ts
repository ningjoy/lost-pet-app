// 4.4 notify-nearby: Web Push to everyone near a newly reported lost pet.
//
// Called by the `notify_nearby` trigger on public.lost_reports (migration
// 20261211120100_notify_nearby_trigger.sql), never by browsers, so JWT checks
// are off (supabase/config.toml) and the x-webhook-secret header is required.
//
// Secrets (`supabase secrets set ...`, or supabase/functions/.env locally):
//   VAPID_KEYS             JSON from `npm run vapid` (same as send-test-push)
//   VAPID_SUBJECT          mailto: contact for push services
//   NOTIFY_WEBHOOK_SECRET  must equal the `notify_nearby_secret` Vault secret
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
//
// Deploy: supabase functions deploy notify-nearby --no-verify-jwt
import { createClient } from 'jsr:@supabase/supabase-js@2';
import * as webpush from 'jsr:@negrel/webpush@0.5.0';
import { createHandler, isExpiredStatus } from './handler.ts';
import { createLoaders } from './loaders.ts';

function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const vapidKeys = await webpush.importVapidKeys(
  JSON.parse(requireEnv('VAPID_KEYS')),
  { extractable: false },
);
const appServer = await webpush.ApplicationServer.new({
  contactInformation:
    Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com',
  vapidKeys,
});

const supabase = createClient(
  requireEnv('SUPABASE_URL'),
  requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
  { auth: { persistSession: false, autoRefreshToken: false } },
);

Deno.serve(
  createHandler({
    secret: requireEnv('NOTIFY_WEBHOOK_SECRET'),
    ...createLoaders(supabase),
    async sendPush(subscription, payload) {
      const subscriber = appServer.subscribe({
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      });
      try {
        await subscriber.pushTextMessage(payload, {});
        return 'sent';
      } catch (err) {
        if (
          err instanceof webpush.PushMessageError &&
          isExpiredStatus(err.response.status)
        ) {
          return 'gone';
        }
        // PushMessageError's message is empty; toString() has the status.
        throw new Error(String(err), { cause: err });
      }
    },
  }),
);
