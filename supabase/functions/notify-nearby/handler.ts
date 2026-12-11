// 4.4 notify-nearby: called by a database trigger when a lost report is
// inserted. Works out who is in range (3.4) and sends each of their devices a
// Web Push. Pure request handling with injected dependencies, so Vitest can
// cover it; index.ts wires in Supabase and the real push sender.
import { jsonResponse as json } from '../_shared/cors.ts';
import {
  buildAlert,
  selectRecipients,
  type AlertCandidate,
  type AlertReport,
  type StoredSubscription,
} from '../_shared/recipients.ts';

export type ReportForAlert = AlertReport & { status: string };

/** 'gone' means the push service says the subscription expired (404/410). */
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

export type NotifySummary = {
  recipients: number;
  sent: number;
  expired: number;
  failed: number;
};

type WebhookEvent = {
  type?: string;
  record?: { id?: unknown } | null;
};

/** Constant-time string compare, so the secret can't be guessed by timing. */
function sameSecret(given: string, expected: string): boolean {
  if (!expected || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

function errorText(err: unknown) {
  return (err instanceof Error && err.message) || String(err);
}

async function notify(
  deps: NotifyDeps,
  report: ReportForAlert,
): Promise<NotifySummary> {
  const recipients = selectRecipients(
    report,
    await deps.loadCandidates(report.id),
  );
  const sends = recipients.flatMap((recipient) => {
    const payload = JSON.stringify(buildAlert(report, recipient.distanceMiles));
    return recipient.subscriptions.map(async (subscription) => {
      const result = await deps.sendPush(subscription, payload);
      if (result === 'gone') {
        await deps.deleteSubscription(subscription.endpoint);
      }
      return result;
    });
  });

  const summary = {
    recipients: recipients.length,
    sent: 0,
    expired: 0,
    failed: 0,
  };
  for (const outcome of await Promise.allSettled(sends)) {
    if (outcome.status === 'rejected') {
      summary.failed++;
      console.error('push failed', errorText(outcome.reason));
    } else if (outcome.value === 'gone') {
      summary.expired++;
    } else {
      summary.sent++;
    }
  }
  return summary;
}

export function createHandler(deps: NotifyDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== 'POST') {
      return json({ error: 'Method not allowed' }, 405);
    }
    if (!sameSecret(req.headers.get('x-webhook-secret') ?? '', deps.secret)) {
      return json({ error: 'Unauthorized' }, 401);
    }

    let event: WebhookEvent;
    try {
      event = await req.json();
    } catch {
      return json({ error: 'Body must be JSON' }, 400);
    }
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

      const summary = await notify(deps, report);
      console.log('notify-nearby', reportId, JSON.stringify(summary));
      return json(summary);
    } catch (err) {
      const message = errorText(err);
      console.error('notify-nearby failed', reportId, message);
      return json({ error: message }, 500);
    }
  };
}
