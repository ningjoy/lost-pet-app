import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from './Button';
import PageHeader from './PageHeader';
import TextInput from './TextInput';
import { useAuth } from '../lib/auth-context';
import { compressImage } from '../lib/image';
import {
  createPet,
  photoUrl,
  removePhotos,
  updatePet,
  uploadPhoto,
} from '../lib/pets';
import type { Pet } from '../lib/pets';

const MAX_PHOTOS = 5;

type NewPhoto = { id: string; blob: Blob; url: string };

const pickerClass =
  'cursor-pointer rounded border border-gray-300 px-4 py-3 text-center text-sm font-semibold';

export default function PetForm({ pet }: { pet?: Pet }) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const navigate = useNavigate();

  const [name, setName] = useState(pet?.name ?? '');
  const [species, setSpecies] = useState(pet?.species ?? '');
  const [breed, setBreed] = useState(pet?.breed ?? '');
  const [description, setDescription] = useState(pet?.description ?? '');
  const [kept, setKept] = useState<string[]>(pet?.photo_paths ?? []);
  const [added, setAdded] = useState<NewPhoto[]>([]);
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const photoCount = kept.length + added.length;

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;
    setError('');
    setProcessing(true);
    try {
      const room = MAX_PHOTOS - photoCount;
      const next: NewPhoto[] = [];
      for (const file of files.slice(0, room)) {
        const blob = await compressImage(file);
        next.push({
          id: crypto.randomUUID(),
          blob,
          url: URL.createObjectURL(blob),
        });
      }
      setAdded((current) => [...current, ...next]);
      if (files.length > room) {
        setError(`You can add up to ${MAX_PHOTOS} photos.`);
      }
    } catch {
      setError('Could not process that photo. Try a different one.');
    } finally {
      setProcessing(false);
    }
  }

  function removeNew(id: string) {
    setAdded((current) => {
      const gone = current.find((photo) => photo.id === id);
      if (gone) URL.revokeObjectURL(gone.url);
      return current.filter((photo) => photo.id !== id);
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!userId) return;
    if (!name.trim()) {
      setError('Enter a name.');
      return;
    }
    if (!species.trim()) {
      setError('Enter a species, such as Dog or Cat.');
      return;
    }
    if (photoCount === 0) {
      setError('Add at least one photo.');
      return;
    }
    setError('');
    setSubmitting(true);
    const uploaded: string[] = [];
    try {
      for (const photo of added) {
        uploaded.push(await uploadPhoto(userId, photo.blob));
      }
      const paths = [...kept, ...uploaded];
      const input = { name, species, breed, description };
      if (pet) {
        await updatePet(pet.id, input, paths);
        await removePhotos(pet.photo_paths.filter((p) => !kept.includes(p)));
        navigate(`/pets/${pet.id}`);
      } else {
        const created = await createPet(userId, input, paths);
        navigate(`/pets/${created.id}`);
      }
    } catch (e) {
      await removePhotos(uploaded);
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      setSubmitting(false);
    }
  }

  return (
    <div>
      <PageHeader
        title={pet ? 'Edit pet' : 'Add a pet'}
        backTo={pet ? `/pets/${pet.id}` : '/my-pets'}
      />
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <TextInput
          label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <TextInput
          label="Species (for example Dog or Cat)"
          value={species}
          onChange={(e) => setSpecies(e.target.value)}
        />
        <TextInput
          label="Breed (optional)"
          value={breed}
          onChange={(e) => setBreed(e.target.value)}
        />
        <div className="flex flex-col gap-1">
          <label htmlFor="pet-description" className="text-sm font-medium">
            Description (optional)
          </label>
          <textarea
            id="pet-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="rounded border border-gray-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">
            Photos ({photoCount} of {MAX_PHOTOS})
          </p>
          {photoCount > 0 && (
            <ul className="grid grid-cols-3 gap-2">
              {kept.map((path) => (
                <li key={path} className="flex flex-col gap-1">
                  <img
                    src={photoUrl(path)}
                    alt=""
                    className="aspect-square rounded object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setKept(kept.filter((p) => p !== path))}
                    className="text-xs underline"
                  >
                    Remove
                  </button>
                </li>
              ))}
              {added.map((photo) => (
                <li key={photo.id} className="flex flex-col gap-1">
                  <img
                    src={photo.url}
                    alt=""
                    className="aspect-square rounded object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeNew(photo.id)}
                    className="text-xs underline"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="grid grid-cols-2 gap-2">
            <label className={pickerClass}>
              Take a photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFiles}
                className="sr-only"
              />
            </label>
            <label className={pickerClass}>
              Choose from library
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handleFiles}
                className="sr-only"
              />
            </label>
          </div>
          {processing && (
            <p className="text-sm text-gray-600">Preparing photo…</p>
          )}
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <Button type="submit" disabled={submitting || processing}>
          {submitting ? 'Saving…' : 'Save'}
        </Button>
      </form>
    </div>
  );
}
