import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EditPet from './EditPet';
import PetPage from './Pet';
import type { Pet } from '../lib/pets';

const { getPet } = vi.hoisted(() => ({ getPet: vi.fn() }));

vi.mock('../lib/pets', () => ({
  getPet,
  deletePet: vi.fn(),
  createPet: vi.fn(),
  updatePet: vi.fn(),
  uploadPhoto: vi.fn(),
  removePhotos: vi.fn(),
  photoUrl: (path: string) => `http://photos.test/${path}`,
}));
vi.mock('../components/LostSection', () => ({ default: () => null }));
vi.mock('../lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: 'u1' } }, loading: false }),
}));

const pet: Pet = {
  id: 'p1',
  owner_id: 'u1',
  name: 'Biscuit',
  species: 'Dog',
  breed: null,
  description: null,
  photo_paths: [],
  created_at: '2026-01-01T00:00:00Z',
};

describe('load errors offer a retry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(cleanup);

  it('pet page: shows the error, then loads after Try again', async () => {
    getPet
      .mockRejectedValueOnce(new Error('Could not load this pet.'))
      .mockResolvedValueOnce(pet);
    render(
      <MemoryRouter initialEntries={['/pets/p1']}>
        <Routes>
          <Route path="/pets/:id" element={<PetPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not load this pet.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('heading', { name: 'Biscuit' }),
    ).toBeTruthy();
  });

  it('edit page: shows the error, then loads after Try again', async () => {
    getPet
      .mockRejectedValueOnce(new Error('Could not load this pet.'))
      .mockResolvedValueOnce(pet);
    render(
      <MemoryRouter initialEntries={['/my-pets/p1/edit']}>
        <Routes>
          <Route path="/my-pets/:id/edit" element={<EditPet />} />
        </Routes>
      </MemoryRouter>,
    );
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not load this pet.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('heading', { name: 'Edit pet' }),
    ).toBeTruthy();
  });
});
