import { parsePoint } from './geo';
import { supabase } from './supabase';

export type FeedItem = {
  reportId: string;
  petName: string;
  species: string;
  breed: string | null;
  photoUrl: string | null;
  lastSeenAt: string;
  distanceMiles: number;
};

export type FeedResult =
  { kind: 'no-location' } | { kind: 'ok'; items: FeedItem[] };

const DEFAULT_RADIUS_MILES = 1;

type NearbyReport = {
  id: string;
  pet_id: string;
  last_seen_at: string;
  distance_miles: number;
};

function publicPhotoUrl(path: string | undefined): string | null {
  if (!path) return null;
  return supabase.storage.from('pet-photos').getPublicUrl(path).data.publicUrl;
}

// Open lost reports near the user's home, newest first (reports_near sorts them).
export async function loadFeed(userId: string): Promise<FeedResult> {
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('home_location, alert_radius_miles')
    .eq('id', userId)
    .maybeSingle();
  if (profileError) throw new Error('Could not load your feed.');

  const home = parsePoint(profile?.home_location);
  if (!home) return { kind: 'no-location' };

  const { data: reports, error: reportsError } = await supabase.rpc(
    'reports_near',
    {
      lat: home.lat,
      lng: home.lng,
      radius_miles: profile?.alert_radius_miles ?? DEFAULT_RADIUS_MILES,
    },
  );
  if (reportsError) throw new Error('Could not load your feed.');

  const rows: NearbyReport[] = reports ?? [];
  if (rows.length === 0) return { kind: 'ok', items: [] };

  const { data: pets, error: petsError } = await supabase
    .from('pets')
    .select('id, name, species, breed, photo_paths')
    .in(
      'id',
      rows.map((row) => row.pet_id),
    );
  if (petsError) throw new Error('Could not load your feed.');

  const byId = new Map((pets ?? []).map((pet) => [pet.id, pet]));
  const items: FeedItem[] = [];
  for (const row of rows) {
    const pet = byId.get(row.pet_id);
    if (!pet) continue;
    items.push({
      reportId: row.id,
      petName: pet.name,
      species: pet.species,
      breed: pet.breed,
      photoUrl: publicPhotoUrl(pet.photo_paths[0]),
      lastSeenAt: row.last_seen_at,
      distanceMiles: row.distance_miles,
    });
  }
  return { kind: 'ok', items };
}
