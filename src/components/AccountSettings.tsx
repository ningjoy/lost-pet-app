import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth-context';
import { supabase } from '../lib/supabase';
import Button from './Button';
import Spinner from './Spinner';
import TextInput from './TextInput';

type LoadState = 'loading' | 'ready' | 'error';
type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export default function AccountSettings() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [name, setName] = useState('');
  const [load, setLoad] = useState<LoadState>('loading');
  const [save, setSave] = useState<SaveState>('idle');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    supabase
      .from('profiles')
      .select('display_name')
      .eq('id', userId)
      .maybeSingle()
      .then(
        ({ data, error }) => {
          if (!active) return;
          if (error) {
            setLoad('error');
            return;
          }
          setName(data?.display_name ?? '');
          setLoad('ready');
        },
        () => {
          if (active) setLoad('error');
        },
      );
    return () => {
      active = false;
    };
  }, [userId, attempt]);

  function retry() {
    setLoad('loading');
    setAttempt((n) => n + 1);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!userId) return;
    setSave('saving');
    let saved = false;
    try {
      // An update that matches no row returns no error, so ask for the row back.
      const { data, error } = await supabase
        .from('profiles')
        .update({ display_name: name.trim() || null })
        .eq('id', userId)
        .select('id');
      saved = !error && !!data && data.length > 0;
    } catch {
      // A thrown request is a failed save.
    }
    setSave(saved ? 'saved' : 'error');
  }

  return (
    <div className="flex flex-col gap-4">
      {load === 'loading' && <Spinner />}

      {load === 'error' && (
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-sm text-red-600">
            Could not load your account.
          </p>
          <Button variant="secondary" onClick={retry}>
            Try again
          </Button>
        </div>
      )}

      {load === 'ready' && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <TextInput
            label="Display name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setSave('idle');
            }}
          />
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={save === 'saving'}>
              Save
            </Button>
            {save === 'saved' && (
              <span role="status" className="text-sm">
                Saved
              </span>
            )}
            {save === 'error' && (
              <span role="alert" className="text-sm text-red-600">
                Could not save
              </span>
            )}
          </div>
        </form>
      )}

      <Link to="/profile" className="text-sm font-semibold underline">
        Home location and alert radius
      </Link>
    </div>
  );
}
