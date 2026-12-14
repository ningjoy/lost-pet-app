import { useState } from 'react';
import { markReportFound } from '../lib/report';
import Button from './Button';

type MarkFoundButtonProps = {
  reportId: string;
  petName: string;
  /** Called after the report was closed, so the page can reload it. */
  onFound: () => void;
};

/** Owner-only: closes the search. Asks once, since it cannot be undone from the app. */
export default function MarkFoundButton({
  reportId,
  petName,
  onFound,
}: MarkFoundButtonProps) {
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  const confirm = async () => {
    setSaving(true);
    setError(false);
    try {
      await markReportFound(reportId);
      onFound();
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };

  if (!asking) {
    return <Button onClick={() => setAsking(true)}>Mark found</Button>;
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        Mark {petName} as found? This closes the search and stops new sightings.
      </p>
      <div className="flex gap-3">
        <Button disabled={saving} onClick={confirm}>
          {saving ? 'Saving…' : 'Yes, mark found'}
        </Button>
        <Button
          variant="secondary"
          disabled={saving}
          onClick={() => setAsking(false)}
        >
          Cancel
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          Could not save. Try again.
        </p>
      )}
    </div>
  );
}
