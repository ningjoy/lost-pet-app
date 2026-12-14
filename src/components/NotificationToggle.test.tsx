import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import NotificationToggle from './NotificationToggle';

const onEnable = vi.fn();
const onDisable = vi.fn();

function renderToggle(initialOn: boolean) {
  render(
    <NotificationToggle
      initialOn={initialOn}
      onEnable={onEnable}
      onDisable={onDisable}
    />,
  );
  return screen.getByRole('switch', { name: 'Notifications' });
}

describe('NotificationToggle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onEnable.mockResolvedValue(undefined);
    onDisable.mockResolvedValue(undefined);
  });
  afterEach(cleanup);

  it('starts off or on to match the saved state', () => {
    expect(renderToggle(false).getAttribute('aria-checked')).toBe('false');
    cleanup();
    expect(renderToggle(true).getAttribute('aria-checked')).toBe('true');
  });

  it('turning on asks for permission and saves, then shows on', async () => {
    const toggle = renderToggle(false);
    fireEvent.click(toggle);
    await waitFor(() =>
      expect(toggle.getAttribute('aria-checked')).toBe('true'),
    );
    expect(onEnable).toHaveBeenCalledTimes(1);
    expect(onDisable).not.toHaveBeenCalled();
  });

  it('turning off deletes the subscription, then shows off', async () => {
    const toggle = renderToggle(true);
    fireEvent.click(toggle);
    await waitFor(() =>
      expect(toggle.getAttribute('aria-checked')).toBe('false'),
    );
    expect(onDisable).toHaveBeenCalledTimes(1);
    expect(onEnable).not.toHaveBeenCalled();
  });

  it('can be turned off and on again', async () => {
    const toggle = renderToggle(true);
    fireEvent.click(toggle);
    await waitFor(() =>
      expect(toggle.getAttribute('aria-checked')).toBe('false'),
    );
    fireEvent.click(toggle);
    await waitFor(() =>
      expect(toggle.getAttribute('aria-checked')).toBe('true'),
    );
    expect(onEnable).toHaveBeenCalledTimes(1);
  });

  it('stays off and explains when permission is denied', async () => {
    onEnable.mockRejectedValue(new Error('Notification permission denied'));
    const toggle = renderToggle(false);
    fireEvent.click(toggle);
    expect((await screen.findByRole('alert')).textContent).toContain('blocked');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
  });

  it('stays on and shows an error when turning off fails', async () => {
    onDisable.mockRejectedValue(new Error('offline'));
    const toggle = renderToggle(true);
    fireEvent.click(toggle);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Something went wrong. Try again.',
    );
    expect(toggle.getAttribute('aria-checked')).toBe('true');
  });
});
