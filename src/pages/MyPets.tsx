import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../components/Button';
import PageHeader from '../components/PageHeader';
import PetPhoto from '../components/PetPhoto';
import Spinner from '../components/Spinner';
import { useAuth } from '../lib/auth-context';
import { listMyPets } from '../lib/pets';
import type { Pet } from '../lib/pets';

const addLinkClass =
  'rounded bg-black px-4 py-3 text-center text-sm font-semibold text-white';

export default function MyPets() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [pets, setPets] = useState<Pet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    listMyPets(userId)
      .then((data) => {
        if (!active) return;
        setPets(data);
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
  }, [userId, attempt]);

  function retry() {
    setLoading(true);
    setAttempt((n) => n + 1);
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="My pets" />

      {loading && <Spinner />}

      {!loading && error && (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-sm text-red-600">{error}</p>
          <Button variant="secondary" onClick={retry}>
            Try again
          </Button>
        </div>
      )}

      {!loading && !error && pets.length === 0 && (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-gray-600">
            You have not added any pets yet. Add one now so you can report it
            lost in seconds if you ever need to.
          </p>
          <Link to="/my-pets/new" className={addLinkClass}>
            Add your first pet
          </Link>
        </div>
      )}

      {!loading && !error && pets.length > 0 && (
        <div className="flex flex-col gap-3">
          <ul className="flex flex-col gap-2">
            {pets.map((pet) => (
              <li key={pet.id}>
                <Link
                  to={`/pets/${pet.id}`}
                  className="flex items-center gap-3 rounded border border-gray-200 p-2"
                >
                  <PetPhoto
                    path={pet.photo_paths[0]}
                    alt={pet.name}
                    className="h-14 w-14 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{pet.name}</p>
                    <p className="truncate text-sm text-gray-600">
                      {[pet.species, pet.breed].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <span aria-hidden="true" className="text-gray-400">
                    ›
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Link to="/my-pets/new" className={addLinkClass}>
            Add a pet
          </Link>
        </div>
      )}
    </div>
  );
}
