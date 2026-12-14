import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Button from '../components/Button';
import ErrorMessage from '../components/ErrorMessage';
import LostSection from '../components/LostSection';
import PageHeader from '../components/PageHeader';
import PetPhoto from '../components/PetPhoto';
import Spinner from '../components/Spinner';
import { useAuth } from '../lib/auth-context';
import { deletePet, getPet } from '../lib/pets';
import type { Pet as PetRow } from '../lib/pets';

export default function Pet() {
  const { id } = useParams();
  const { session } = useAuth();
  const userId = session?.user.id;
  const navigate = useNavigate();

  const [pet, setPet] = useState<PetRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    if (!id) return;
    let active = true;
    getPet(id)
      .then((data) => {
        if (!active) return;
        setPet(data);
        setError('');
        setLoading(false);
      })
      .catch((e: Error) => {
        if (!active) return;
        setError(e.message);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, attempt]);

  function retry() {
    setLoading(true);
    setAttempt((n) => n + 1);
  }

  async function handleDelete() {
    if (!pet) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await deletePet(pet);
      navigate('/my-pets');
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : 'Could not delete.');
      setDeleting(false);
    }
  }

  if (loading) return <Spinner />;

  if (error) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Pet" backTo="/my-pets" />
        <ErrorMessage message={error} onRetry={retry} />
      </div>
    );
  }

  if (!pet) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Pet" backTo="/my-pets" />
        <p role="alert" className="text-sm text-red-600">
          We could not find that pet.
        </p>
      </div>
    );
  }

  const isOwner = pet.owner_id === userId;
  const [firstPhoto, ...otherPhotos] = pet.photo_paths;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={pet.name} backTo={isOwner ? '/my-pets' : '/'} />

      <div className="flex flex-col gap-4">
        <PetPhoto
          path={firstPhoto}
          alt={pet.name}
          className="aspect-video w-full"
        />
        {otherPhotos.length > 0 && (
          <ul className="grid grid-cols-4 gap-2">
            {otherPhotos.map((path) => (
              <li key={path}>
                <PetPhoto
                  path={path}
                  alt={`${pet.name} photo`}
                  className="aspect-square w-full"
                />
              </li>
            ))}
          </ul>
        )}

        <div>
          <p className="font-semibold">
            {[pet.species, pet.breed].filter(Boolean).join(' · ')}
          </p>
          {pet.description && (
            <p className="mt-1 text-sm text-gray-600">{pet.description}</p>
          )}
        </div>

        {isOwner && (
          <div className="flex gap-2">
            <Link
              to={`/my-pets/${pet.id}/edit`}
              className="flex-1 rounded border border-gray-300 px-4 py-3 text-center text-sm font-semibold"
            >
              Edit
            </Link>
            {!confirming && (
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => setConfirming(true)}
              >
                Delete
              </Button>
            )}
          </div>
        )}

        {isOwner && confirming && (
          <div
            role="alertdialog"
            aria-label="Confirm delete"
            className="flex flex-col gap-3 rounded border border-gray-300 p-3"
          >
            <p className="text-sm">
              Delete {pet.name}? This also removes its photos and any lost
              report, and it cannot be undone.
            </p>
            {deleteError && (
              <p role="alert" className="text-sm text-red-600">
                {deleteError}
              </p>
            )}
            <div className="flex gap-2">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  setConfirming(false);
                  setDeleteError('');
                }}
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? 'Deleting…' : 'Yes, delete'}
              </Button>
            </div>
          </div>
        )}

        <LostSection petId={pet.id} ownerId={pet.owner_id} />
      </div>
    </div>
  );
}
