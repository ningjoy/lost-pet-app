import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PetPage from './Pet';
import type { Pet } from '../lib/pets';

const { getPet, deletePet } = vi.hoisted(() => ({
  getPet: vi.fn(),
  deletePet: vi.fn(),
}));

vi.mock('../lib/pets', () => ({
  getPet,
  deletePet,
  photoUrl: (path: string) => `http://photos.test/${path}`,
}));
// The lost-report section talks to Supabase; it has its own tests.
vi.mock('../components/LostSection', () => ({ default: () => null }));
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
    description: 'Red collar.',
    photo_paths: ['u1/a.jpg'],
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/pets/p1']}>
      <Routes>
        <Route path="/pets/:id" element={<PetPage />} />
        <Route path="/my-pets" element={<p>My pets page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Pet page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(cleanup);

  it('shows the profile to the owner with Edit and Delete', async () => {
    getPet.mockResolvedValue(makePet());
    renderPage();
    expect(
      await screen.findByRole('heading', { name: 'Biscuit' }),
    ).toBeTruthy();
    expect(screen.getByText('Dog · Golden retriever mix')).toBeTruthy();
    expect(screen.getByText('Red collar.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Edit' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy();
  });

  it('is read-only for someone else’s pet', async () => {
    getPet.mockResolvedValue(makePet({ owner_id: 'someone-else' }));
    renderPage();
    await screen.findByRole('heading', { name: 'Biscuit' });
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('asks for confirmation before deleting, and Cancel changes nothing', async () => {
    getPet.mockResolvedValue(makePet());
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(deletePet).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(deletePet).not.toHaveBeenCalled();
  });

  it('deletes the pet after confirming and returns to the list', async () => {
    const pet = makePet();
    getPet.mockResolvedValue(pet);
    deletePet.mockResolvedValue(undefined);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));
    await waitFor(() => expect(deletePet).toHaveBeenCalledWith(pet));
    expect(await screen.findByText('My pets page')).toBeTruthy();
  });

  it('shows a message when the pet cannot be found', async () => {
    getPet.mockResolvedValue(null);
    renderPage();
    expect((await screen.findByRole('alert')).textContent).toContain(
      'We could not find that pet.',
    );
  });
});
