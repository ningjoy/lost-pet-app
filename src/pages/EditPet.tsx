import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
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

  useEffect(() => {
    if (!id) return;
    let active = true;
    getPet(id)
      .then((data) => {
        if (!active) return;
        setPet(data);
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
  }, [id]);

  if (loading) return <Spinner />;
  if (error || !pet || pet.owner_id !== userId) {
    return (
      <div className="mx-auto max-w-lg">
        <PageHeader title="Edit pet" backTo="/my-pets" />
        <p role="alert" className="text-sm text-red-600">
          {error || 'We could not find that pet.'}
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
