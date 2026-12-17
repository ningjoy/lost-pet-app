import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, test, vi } from 'vitest';
import * as auth from '../lib/auth';
import Layout from './Layout';

vi.mock('../lib/auth', () => ({
  signOut: vi.fn(async () => {}),
  useAlertsSync: vi.fn(),
}));
vi.mock('../lib/auth-context', () => ({
  useAuth: vi.fn(() => ({
    session: { user: { id: 'user-1' } },
    loading: false,
  })),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

function renderLayout() {
  render(
    <MemoryRouter>
      <Layout />
    </MemoryRouter>,
  );
}

test('phone bottom bar links to Settings', () => {
  renderLayout();
  const phoneNav = screen.getByRole('navigation', { name: 'Phone' });
  expect(
    within(phoneNav).getByRole('link', { name: 'Settings' }),
  ).toHaveAttribute('href', '/settings');
});

test('syncs alerts for the signed-in user', () => {
  vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'AQ');
  renderLayout();
  expect(auth.useAlertsSync).toHaveBeenCalledWith('user-1', 'AQ');
});

test('sign out also forgets this device for alerts', () => {
  renderLayout();
  fireEvent.click(screen.getAllByRole('button', { name: 'Sign out' })[0]);
  expect(auth.signOut).toHaveBeenCalled();
});
