import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PetForm from './PetForm';

const { createPet, uploadPhoto, compressImage } = vi.hoisted(() => ({
  createPet: vi.fn(),
  uploadPhoto: vi.fn(),
  compressImage: vi.fn(),
}));

vi.mock('../lib/pets', () => ({
  createPet,
  uploadPhoto,
  updatePet: vi.fn(),
  removePhotos: vi.fn(),
  photoUrl: (path: string) => `http://photos.test/${path}`,
}));
vi.mock('../lib/image', () => ({ compressImage }));
vi.mock('../lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: 'u1' } }, loading: false }),
}));

function renderForm() {
  render(
    <MemoryRouter initialEntries={['/my-pets/new']}>
      <Routes>
        <Route path="/my-pets/new" element={<PetForm />} />
        <Route path="/pets/:id" element={<p>Pet page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

function fillRequired() {
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Rex' } });
  fireEvent.change(screen.getByLabelText(/^Species/), {
    target: { value: 'Dog' },
  });
}

describe('PetForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn(() => 'blob:preview');
    URL.revokeObjectURL = vi.fn();
    compressImage.mockResolvedValue(new Blob(['small']));
    uploadPhoto.mockResolvedValue('u1/photo.jpg');
    createPet.mockResolvedValue({ id: 'new-pet' });
  });
  afterEach(cleanup);

  it('asks for a name and a species', () => {
    renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alert').textContent).toBe(
      'Enter a name and a species.',
    );
    expect(createPet).not.toHaveBeenCalled();
  });

  it('asks for at least one photo', () => {
    renderForm();
    fillRequired();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alert').textContent).toBe(
      'Add at least one photo.',
    );
    expect(createPet).not.toHaveBeenCalled();
  });

  it('compresses and uploads the photo, then saves the pet', async () => {
    renderForm();
    fillRequired();
    const file = new File(['raw'], 'dog.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText('Choose from library'), {
      target: { files: [file] },
    });
    expect(await screen.findByText('Photos (1 of 5)')).toBeTruthy();
    expect(compressImage).toHaveBeenCalledWith(file);

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(createPet).toHaveBeenCalledWith(
        'u1',
        { name: 'Rex', species: 'Dog', breed: '', description: '' },
        ['u1/photo.jpg'],
      ),
    );
    expect(uploadPhoto).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Pet page')).toBeTruthy();
  });
});
