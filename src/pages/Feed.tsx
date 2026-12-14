import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../components/Button';
import FeedCard from '../components/FeedCard';
import PageHeader from '../components/PageHeader';
import Spinner from '../components/Spinner';
import { useAuth } from '../lib/auth-context';
import { loadFeed } from '../lib/feed';
import type { FeedResult } from '../lib/feed';

export default function Feed() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [result, setResult] = useState<FeedResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadFeed(userId)
      .then((data) => {
        if (!active) return;
        setResult(data);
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
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Feed" />

      {loading && <Spinner />}

      {!loading && error && (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-sm text-red-600">{error}</p>
          <Button variant="secondary" onClick={retry}>
            Try again
          </Button>
        </div>
      )}

      {!loading && !error && result?.kind === 'no-location' && (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-gray-600">
            Add where you live and how far you want to look, and lost pets
            nearby will show up here.
          </p>
          <Link
            to="/profile"
            className="rounded bg-black px-4 py-3 text-center text-sm font-semibold text-white"
          >
            Set your home location
          </Link>
        </div>
      )}

      {!loading &&
        !error &&
        result?.kind === 'ok' &&
        result.items.length === 0 && (
          <p className="text-sm text-gray-600">
            No lost pets near you right now.
          </p>
        )}

      {!loading &&
        !error &&
        result?.kind === 'ok' &&
        result.items.length > 0 && (
          <ul className="grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(16rem,20rem))]">
            {result.items.map((item) => (
              <li key={item.reportId}>
                <FeedCard item={item} />
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
