import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import ErrorMessage from '../components/ErrorMessage';
import PageHeader from '../components/PageHeader';
import PetForm from '../components/PetForm';
import Spinner from '../components/Spinner';
import { useAuth } from '../lib/auth-context';
import { getPet } from '../lib/pets';
import type { Pet } from '../lib/pets';

export default function EditPet() {
  const { id } = useParams();
  const { session } = useAuth();
  const userId = session?.user.id;
  const [pet, setPet] = useState<Pet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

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

  if (loading) return <Spinner />;
  if (error) {
    return (
      <div className="mx-auto max-w-lg">
        <PageHeader title="Edit pet" backTo="/my-pets" />
        <ErrorMessage message={error} onRetry={retry} />
      </div>
    );
  }
  if (!pet || pet.owner_id !== userId) {
    return (
      <div className="mx-auto max-w-lg">
        <PageHeader title="Edit pet" backTo="/my-pets" />
        <p role="alert" className="text-sm text-red-600">
          We could not find that pet.
        </p>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-lg">
      <PetForm key={pet.id} pet={pet} />
    </div>
  );
}
