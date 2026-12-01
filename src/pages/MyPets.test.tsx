import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MyPets from './MyPets';
import type { Pet } from '../lib/pets';

const { listMyPets } = vi.hoisted(() => ({ listMyPets: vi.fn() }));

vi.mock('../lib/pets', () => ({
  listMyPets,
  photoUrl: (path: string) => `http://photos.test/${path}`,
}));
vi.mock('../lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: 'u1' } }, loading: false }),
}));

function makePet(overrides: Partial<Pet> = {}): Pet {
  return {
    id: 'p1',
    owner_id: 'u1',
    name: 'Biscuit',
    species: 'Dog',
    breed: 'Golden retriever mix',
    description: null,
    photo_paths: [],
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function renderPage() {
  render(
    <MemoryRouter>
      <MyPets />
    </MemoryRouter>,
  );
}

describe('MyPets', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(cleanup);

  it('invites the owner to add a first pet when there are none', async () => {
    listMyPets.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText('Add your first pet')).toBeTruthy();
  });

  it('lists the pets and links each one to its page', async () => {
    listMyPets.mockResolvedValue([
      makePet(),
      makePet({ id: 'p2', name: 'Luna', species: 'Cat', breed: null }),
    ]);
    renderPage();
    const biscuit = await screen.findByRole('link', { name: /Biscuit/ });
    expect(biscuit.getAttribute('href')).toBe('/pets/p1');
    expect(screen.getByRole('link', { name: /Luna/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Add a pet' })).toBeTruthy();
  });

  it('shows an error with a retry button, then recovers', async () => {
    listMyPets
      .mockRejectedValueOnce(new Error('Could not load your pets.'))
      .mockResolvedValueOnce([makePet()]);
    renderPage();
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not load your pets.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: /Biscuit/ })).toBeTruthy();
  });
});
