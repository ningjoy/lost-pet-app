import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Sighting } from '../lib/sighting';
import SightingActions from './SightingActions';

const api = vi.hoisted(() => ({ setSightingStatus: vi.fn() }));
vi.mock('../lib/sighting', () => ({
  setSightingStatus: api.setSightingStatus,
}));

const make = (status: Sighting['status']): Sighting => ({
  id: 's1',
  point: { lat: 40.1, lng: -88.2 },
  seenAt: '2026-01-01T12:00:00Z',
  note: null,
  photoPath: null,
  status,
});

describe('SightingActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.setSightingStatus.mockResolvedValue(undefined);
  });
  afterEach(cleanup);

  test('confirm saves the confirmed status and tells the map', async () => {
    const onChanged = vi.fn();
    render(
      <SightingActions sighting={make('unconfirmed')} onChanged={onChanged} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(api.setSightingStatus).toHaveBeenCalledWith('s1', 'confirmed');
  });

  test('reject saves the rejected status', async () => {
    const onChanged = vi.fn();
    render(
      <SightingActions sighting={make('confirmed')} onChanged={onChanged} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(api.setSightingStatus).toHaveBeenCalledWith('s1', 'rejected');
  });

  test('hides Confirm on an already confirmed sighting', () => {
    render(
      <SightingActions sighting={make('confirmed')} onChanged={vi.fn()} />,
    );
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeTruthy();
  });

  test('shows an error and does not refetch when saving fails', async () => {
    api.setSightingStatus.mockRejectedValue(new Error('denied'));
    const onChanged = vi.fn();
    render(
      <SightingActions sighting={make('unconfirmed')} onChanged={onChanged} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(onChanged).not.toHaveBeenCalled();
  });
});
