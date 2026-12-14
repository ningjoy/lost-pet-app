import { useState } from 'react';

type NotificationToggleProps = {
  initialOn: boolean;
  /** Asks for permission and saves the subscription. Throws if it fails. */
  onEnable: () => Promise<void>;
  /** Deletes the saved subscription. Throws if it fails. */
  onDisable: () => Promise<void>;
};

function friendlyMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  if (/denied/i.test(message)) {
    return 'Notifications are blocked. Allow them in your browser settings, then try again.';
  }
  return 'Something went wrong. Try again.';
}

export default function NotificationToggle({
  initialOn,
  onEnable,
  onDisable,
}: NotificationToggleProps) {
  const [on, setOn] = useState(initialOn);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function toggle() {
    setBusy(true);
    setError('');
    try {
      if (on) {
        await onDisable();
        setOn(false);
      } else {
        await onEnable();
        setOn(true);
      }
    } catch (e) {
      setError(friendlyMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm">
          {on ? 'Alerts are on for this device.' : 'Alerts are off.'}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Notifications"
          disabled={busy}
          onClick={toggle}
          className={`rounded px-4 py-2 text-sm font-semibold disabled:opacity-50 ${
            on ? 'bg-black text-white' : 'border border-gray-300 bg-white'
          }`}
        >
          {on ? 'On' : 'Off'}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
