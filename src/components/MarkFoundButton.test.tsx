import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import MarkFoundButton from './MarkFoundButton';

const api = vi.hoisted(() => ({ markReportFound: vi.fn() }));
vi.mock('../lib/report', () => ({ markReportFound: api.markReportFound }));

const setup = () => {
  const onFound = vi.fn();
  render(<MarkFoundButton reportId="r1" petName="Rex" onFound={onFound} />);
  return onFound;
};

describe('MarkFoundButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.markReportFound.mockResolvedValue(undefined);
  });
  afterEach(cleanup);

  test('asks before closing and does nothing until confirmed', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Mark found' }));
    expect(screen.getByText(/Mark Rex as found/)).toBeTruthy();
    expect(api.markReportFound).not.toHaveBeenCalled();
  });

  test('cancel goes back to the button', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Mark found' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Mark found' })).toBeTruthy();
    expect(api.markReportFound).not.toHaveBeenCalled();
  });

  test('confirming closes the report and tells the page', async () => {
    const onFound = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Mark found' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, mark found' }));
    await waitFor(() => expect(onFound).toHaveBeenCalled());
    expect(api.markReportFound).toHaveBeenCalledWith('r1');
  });

  test('shows an error and does not reload when saving fails', async () => {
    api.markReportFound.mockRejectedValue(new Error('denied'));
    const onFound = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Mark found' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, mark found' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(onFound).not.toHaveBeenCalled();
  });
});
