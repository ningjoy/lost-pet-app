import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import * as alerts from '../lib/alerts';
import * as authContext from '../lib/auth-context';
import * as push from '../lib/push';
import Alerts from './Alerts';

vi.mock('../lib/push', () => ({
  currentPushEnv: vi.fn(() => ({})),
  getPushSupport: vi.fn(),
  notificationPermission: vi.fn(),
}));
vi.mock('../lib/auth-context', () => ({ useAuth: vi.fn() }));
vi.mock('../lib/alerts', () => ({
  enableAlerts: vi.fn(),
  syncAlerts: vi.fn(),
  disableAlerts: vi.fn(),
  sendTestAlert: vi.fn(),
}));

const signedIn = {
  session: { user: { id: 'user-1' } },
  loading: false,
} as unknown as ReturnType<typeof authContext.useAuth>;

function renderPage() {
  return render(
    <MemoryRouter>
      <Alerts />
    </MemoryRouter>,
  );
}

const turnOn = () => screen.getByRole('button', { name: /turn on alerts/i });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'AQ');
  vi.mocked(push.getPushSupport).mockReturnValue('supported');
  vi.mocked(push.notificationPermission).mockReturnValue('default');
  vi.mocked(authContext.useAuth).mockReturnValue(signedIn);
  vi.mocked(alerts.syncAlerts).mockResolvedValue(false);
});

describe('Alerts screen: before asking', () => {
  test('explains alerts before asking for permission', async () => {
    renderPage();
    expect(await screen.findByText(/lost near your home/i)).toBeInTheDocument();
    expect(turnOn()).toBeEnabled();
    expect(screen.getByRole('link', { name: /not now/i })).toHaveAttribute(
      'href',
      '/',
    );
    // Nothing is requested until the user taps the button.
    expect(alerts.enableAlerts).not.toHaveBeenCalled();
  });

  test('iPhone in Safari: explains installing first', () => {
    vi.mocked(push.getPushSupport).mockReturnValue('ios-needs-install');
    renderPage();
    expect(screen.getByText(/Add to Home Screen/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('unsupported browser: says so, no button', () => {
    vi.mocked(push.getPushSupport).mockReturnValue('unsupported');
    renderPage();
    expect(screen.getByText(/doesn.t support/i)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('missing VAPID key: configuration message', () => {
    vi.stubEnv('VITE_VAPID_PUBLIC_KEY', '');
    renderPage();
    expect(screen.getByText(/not configured/i)).toBeInTheDocument();
  });

  test('already on (synced on load): shows the on state', async () => {
    vi.mocked(push.notificationPermission).mockReturnValue('granted');
    vi.mocked(alerts.syncAlerts).mockResolvedValue(true);
    renderPage();
    expect(await screen.findByText(/alerts are on/i)).toBeInTheDocument();
    expect(alerts.syncAlerts).toHaveBeenCalledWith('user-1', 'AQ');
  });
});

describe('Alerts screen: asking', () => {
  test('allow: saves and shows the on state', async () => {
    vi.mocked(alerts.enableAlerts).mockResolvedValue('enabled');
    renderPage();
    fireEvent.click(turnOn());
    expect(await screen.findByText(/alerts are on/i)).toBeInTheDocument();
    expect(alerts.enableAlerts).toHaveBeenCalledWith('user-1', 'AQ');
  });

  test('deny: explains how to unblock, app keeps working', async () => {
    vi.mocked(alerts.enableAlerts).mockResolvedValue('denied');
    renderPage();
    fireEvent.click(turnOn());
    expect(await screen.findByText(/alerts are blocked/i)).toBeInTheDocument();
    expect(screen.getByText(/browser settings/i)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /back to the feed/i }),
    ).toHaveAttribute('href', '/');
    expect(screen.queryByRole('button', { name: /turn on/i })).toBeNull();
  });

  test('already blocked before asking: shows the blocked state', () => {
    vi.mocked(push.notificationPermission).mockReturnValue('denied');
    renderPage();
    expect(screen.getByText(/alerts are blocked/i)).toBeInTheDocument();
  });

  test('dismissed prompt: stays on the explanation with a gentle note', async () => {
    vi.mocked(alerts.enableAlerts).mockResolvedValue('dismissed');
    renderPage();
    fireEvent.click(turnOn());
    expect(await screen.findByRole('status')).toHaveTextContent(/any time/i);
    expect(turnOn()).toBeEnabled();
  });

  test('error while saving: shows it and lets the user retry', async () => {
    vi.mocked(alerts.enableAlerts).mockRejectedValue(new Error('offline'));
    renderPage();
    fireEvent.click(turnOn());
    expect(await screen.findByRole('status')).toHaveTextContent(
      /couldn.t turn on alerts: offline/i,
    );
    expect(turnOn()).toBeEnabled();
  });
});

describe('Alerts screen: when on', () => {
  beforeEach(() => {
    vi.mocked(push.notificationPermission).mockReturnValue('granted');
    vi.mocked(alerts.syncAlerts).mockResolvedValue(true);
  });

  test('send a test alert', async () => {
    vi.mocked(alerts.sendTestAlert).mockResolvedValue();
    renderPage();
    fireEvent.click(
      await screen.findByRole('button', { name: /send a test alert/i }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(/sent/i);
    expect(alerts.sendTestAlert).toHaveBeenCalledWith('AQ');
  });

  test('turn off returns to the explanation', async () => {
    vi.mocked(alerts.disableAlerts).mockResolvedValue();
    renderPage();
    fireEvent.click(
      await screen.findByRole('button', { name: /turn off alerts/i }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(/turned off/i);
    expect(turnOn()).toBeEnabled();
  });
});
