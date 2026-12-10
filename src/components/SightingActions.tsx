import { useState } from 'react';
import { setSightingStatus } from '../lib/sighting';
import type { Sighting } from '../lib/sighting';
import Button from './Button';

type SightingActionsProps = {
  sighting: Sighting;
  /** Called after the status was saved, so the map can refetch. */
  onChanged: () => void;
};

/** Confirm and Reject buttons for the report owner. Shown inside a map popup. */
export default function SightingActions({
  sighting,
  onChanged,
}: SightingActionsProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  const save = async (status: 'confirmed' | 'rejected') => {
    setSaving(true);
    setError(false);
    try {
      await setSightingStatus(sighting.id, status);
      onChanged();
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-2 flex flex-col gap-2">
      <div className="flex gap-2">
        {sighting.status !== 'confirmed' && (
          <Button disabled={saving} onClick={() => save('confirmed')}>
            Confirm
          </Button>
        )}
        <Button
          variant="secondary"
          disabled={saving}
          onClick={() => save('rejected')}
        >
          Reject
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
