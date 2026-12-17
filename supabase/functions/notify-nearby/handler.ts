// 4.4 notify-nearby: called by a database trigger when a lost report is
// inserted. Works out who is in range (3.4) and sends each of their devices a
// Web Push. Pure request handling with injected dependencies, so Vitest can
// cover it; index.ts wires in Supabase and the real push sender.
import { jsonResponse as json } from '../_shared/cors.ts';
import { isPushServiceUrl } from '../_shared/pushEndpoint.ts';
import {
  buildAlert,
  selectRecipients,
  type AlertCandidate,
  type AlertReport,
  type StoredSubscription,
} from '../_shared/recipients.ts';
import { errorText } from '../_shared/errors.ts';
import { readWebhook } from '../_shared/webhook.ts';

export type ReportForAlert = AlertReport & { status: string };

/** 'gone' means the push service says the subscription expired. */
export type SendResult = 'sent' | 'gone';

/** Push services answer 404 or 410 for a subscription that no longer exists. */
export function isExpiredStatus(status: number): boolean {
  return status === 404 || status === 410;
}

export type NotifyDeps = {
  /** Shared secret the trigger sends in the x-webhook-secret header. */
  secret: string;
  loadReport: (reportId: string) => Promise<ReportForAlert | null>;
  loadCandidates: (reportId: string) => Promise<AlertCandidate[]>;
  sendPush: (
    subscription: StoredSubscription,
    payload: string,
  ) => Promise<SendResult>;
  deleteSubscription: (endpoint: string) => Promise<void>;
};

/** What happened to one device's push. */
type Outcome = 'sent' | 'expired' | 'failed' | 'invalid';

export type NotifySummary = { recipients: number } & Record<Outcome, number>;

type WebhookEvent = {
  type?: string;
  record?: { id?: unknown } | null;
} | null;

/** Push to one device. Never throws: every problem becomes an outcome. */
async function deliver(
  deps: NotifyDeps,
  subscription: StoredSubscription,
  payload: string,
): Promise<Outcome> {
  if (!isPushServiceUrl(subscription.endpoint)) {
    console.warn('skipping endpoint that is not a browser push service');
    return 'invalid';
  }

  let result: SendResult;
  try {
    result = await deps.sendPush(subscription, payload);
  } catch (err) {
    console.error('push failed', errorText(err));
    return 'failed';
  }
  if (result === 'sent') return 'sent';

  // Expired: remove it so we stop trying. If that fails, it is retried and
  // removed on the next alert, so the push still counts as expired.
  try {
    await deps.deleteSubscription(subscription.endpoint);
  } catch (err) {
    console.error('could not delete expired subscription', errorText(err));
  }
  return 'expired';
}

/** Send the alert to every device of every user in range, in parallel. */
async function alertRecipients(
  deps: NotifyDeps,
  report: ReportForAlert,
): Promise<NotifySummary> {
  const candidates = await deps.loadCandidates(report.id);
  const recipients = selectRecipients(report, candidates);

  const deliveries = recipients.flatMap((recipient) => {
    const alert = buildAlert(report, recipient.distanceMiles);
    const payload = JSON.stringify(alert);
    return recipient.subscriptions.map((subscription) =>
      deliver(deps, subscription, payload),
    );
  });

  const summary: NotifySummary = {
    recipients: recipients.length,
    sent: 0,
    expired: 0,
    failed: 0,
    invalid: 0,
  };
  for (const outcome of await Promise.all(deliveries)) summary[outcome]++;
  return summary;
}

export function createHandler(deps: NotifyDeps) {
  return async (req: Request): Promise<Response> => {
    const { event, response } = await readWebhook<WebhookEvent>(
      req,
      deps.secret,
    );
    if (response) return response;

    if (event?.type !== 'INSERT') return json({ skipped: 'not an insert' });
    const reportId = event.record?.id;
    if (typeof reportId !== 'string' || !reportId) {
      return json({ error: 'Missing record id' }, 400);
    }

    try {
      const report = await deps.loadReport(reportId);
      if (!report) return json({ skipped: 'report not found' });
      if (report.status !== 'open') {
        return json({ skipped: 'report is not open' });
      }

      const summary = await alertRecipients(deps, report);
      console.log('notify-nearby', reportId, JSON.stringify(summary));
      return json(summary);
    } catch (err) {
      const message = errorText(err);
      console.error('notify-nearby failed', reportId, message);
      return json({ error: message }, 500);
    }
  };
}
