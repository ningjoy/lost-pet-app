import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Feed from './Feed';
import type { FeedItem } from '../lib/feed';

const { loadFeed } = vi.hoisted(() => ({ loadFeed: vi.fn() }));

vi.mock('../lib/feed', () => ({ loadFeed }));
vi.mock('../lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: 'u1' } }, loading: false }),
}));

function makeItem(overrides: Partial<FeedItem> = {}): FeedItem {
  return {
    reportId: 'r1',
    petName: 'Biscuit',
    species: 'Dog',
    breed: 'Golden retriever mix',
    photoUrl: null,
    lastSeenAt: new Date().toISOString(),
    distanceMiles: 0.11,
    ...overrides,
  };
}

function renderPage() {
  render(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>,
  );
}

describe('Feed', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(cleanup);

  it('shows a card for each nearby report', async () => {
    loadFeed.mockResolvedValue({
      kind: 'ok',
      items: [
        makeItem(),
        makeItem({
          reportId: 'r2',
          petName: 'Pepper',
          species: 'Cat',
          breed: null,
          distanceMiles: 1.42,
        }),
      ],
    });
    renderPage();
    const biscuit = await screen.findByRole('link', { name: /Biscuit/ });
    expect(biscuit.getAttribute('href')).toBe('/reports/r1');
    expect(screen.getByText('Dog · Golden retriever mix')).toBeTruthy();
    expect(screen.getByText('Cat')).toBeTruthy();
    expect(screen.getAllByText(/Last seen/)).toHaveLength(2);
    expect(screen.getByText('0.1 mi away')).toBeTruthy();
    expect(screen.getByText('1.4 mi away')).toBeTruthy();
  });

  it('asks for a home location when the user has none', async () => {
    loadFeed.mockResolvedValue({ kind: 'no-location' });
    renderPage();
    const link = await screen.findByRole('link', {
      name: 'Set your home location',
    });
    expect(link.getAttribute('href')).toBe('/profile');
  });

  it('says so when no lost pets are nearby', async () => {
    loadFeed.mockResolvedValue({ kind: 'ok', items: [] });
    renderPage();
    expect(
      await screen.findByText('No lost pets near you right now.'),
    ).toBeTruthy();
  });

  it('shows an error with a retry button, then recovers', async () => {
    loadFeed
      .mockRejectedValueOnce(new Error('Could not load your feed.'))
      .mockResolvedValueOnce({ kind: 'ok', items: [makeItem()] });
    renderPage();
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not load your feed.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: /Biscuit/ })).toBeTruthy();
  });
});
