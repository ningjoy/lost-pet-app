import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Button from '../components/Button';
import PageHeader from '../components/PageHeader';
import {
  disableAlerts,
  enableAlerts,
  sendTestAlert,
  syncAlerts,
} from '../lib/alerts';
import { useAuth } from '../lib/auth-context';
import {
  currentPushEnv,
  getPushSupport,
  notificationPermission,
} from '../lib/push';

export default function Alerts() {
  return (
    <div className="flex max-w-md flex-col gap-4">
      <PageHeader title="Alerts" backTo="/settings" />
      <AlertsGate />
    </div>
  );
}

/** Everything that must be true before we can offer alerts at all. */
function AlertsGate() {
  const vapidKey: string = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '';
  const { session } = useAuth();
  const support = getPushSupport(currentPushEnv());

  if (support === 'ios-needs-install') {
    return (
      <Text>
        On iPhone, alerts only work from the installed app. Tap Share → Add to
        Home Screen, then open Lost Pet from your home screen.
      </Text>
    );
  }
  if (support === 'unsupported') {
    return (
      <Text>
        This browser doesn&apos;t support alerts. You can still use everything
        else in the app.
      </Text>
    );
  }
  if (!vapidKey) {
    return (
      <p className="text-sm text-red-600">
        Alerts are not configured (VITE_VAPID_PUBLIC_KEY).
      </p>
    );
  }
  // ProtectedRoute guarantees a session; this only satisfies the types.
  if (!session) return null;
  return <AlertsSetup userId={session.user.id} vapidKey={vapidKey} />;
}

type View = 'ask' | 'on' | 'blocked';

function initialView(): View {
  return notificationPermission() === 'denied' ? 'blocked' : 'ask';
}

function AlertsSetup({
  userId,
  vapidKey,
}: {
  userId: string;
  vapidKey: string;
}) {
  const [view, setView] = useState<View>(initialView);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  // Allowed on an earlier visit? Make sure the row exists and show "on".
  useEffect(() => {
    syncAlerts(userId, vapidKey)
      .then((on) => on && setView('on'))
      .catch(() => {});
  }, [userId, vapidKey]);

  async function run(action: () => Promise<void>, failure: string) {
    setBusy(true);
    setStatus('');
    try {
      await action();
    } catch (err) {
      setStatus(`${failure}: ${err instanceof Error ? err.message : err}`);
    } finally {
      setBusy(false);
    }
  }

  const turnOn = () =>
    run(async () => {
      const result = await enableAlerts(userId, vapidKey);
      if (result === 'enabled') setView('on');
      if (result === 'denied') setView('blocked');
      if (result === 'dismissed') {
        setStatus('No problem. You can turn alerts on any time.');
      }
    }, "Couldn't turn on alerts");

  const turnOff = () =>
    run(async () => {
      await disableAlerts();
      setView('ask');
      setStatus('Alerts turned off for this device.');
    }, "Couldn't turn off alerts");

  const test = () =>
    run(async () => {
      await sendTestAlert(vapidKey);
      setStatus('Test alert sent. It should arrive in a few seconds.');
    }, "Couldn't send a test alert");

  return (
    <>
      {view === 'ask' && (
        <>
          <Text>
            Get a notification when a pet is reported lost near your home, and
            when someone reports seeing your lost pet.
          </Text>
          <Text>
            We only send alerts for these events, and you can turn them off at
            any time.
          </Text>
          <Button disabled={busy} onClick={turnOn}>
            Turn on alerts
          </Button>
          <Link to="/" className="py-2 text-center text-sm text-gray-600">
            Not now
          </Link>
        </>
      )}

      {view === 'blocked' && (
        <>
          <Text>
            <strong>Alerts are blocked</strong> for this site. To get alerts,
            allow notifications for Lost Pet in your browser settings (on a
            phone: the app&apos;s notification settings), then come back here.
          </Text>
          <Link to="/" className="py-2 text-center text-sm text-gray-600">
            Back to the feed
          </Link>
        </>
      )}

      {view === 'on' && (
        <>
          <Text>
            <strong>Alerts are on</strong> for this device.
          </Text>
          <Button variant="secondary" disabled={busy} onClick={test}>
            Send a test alert
          </Button>
          <Button variant="secondary" disabled={busy} onClick={turnOff}>
            Turn off alerts
          </Button>
        </>
      )}

      {status && <Status>{status}</Status>}
    </>
  );
}

function Text({ children }: { children: ReactNode }) {
  return <p className="text-sm text-gray-700">{children}</p>;
}

function Status({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="text-sm">
      {children}
    </p>
  );
}
