// @vitest-environment node
// update-search-area (7.4) against the local Supabase: the service-role-only
// confirmed_sightings query, and the handler with saving mocked (the circle
// columns arrive with 7.1, #47).
//
// Run: VITE_TEST_SUPABASE_KEY=<anon key> TEST_SUPABASE_SERVICE_KEY=<service
// role key> npm run test:db   (both keys are printed by `supabase status`)
import { createClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createHandler } from '../../../supabase/functions/update-search-area/handler';
import { createLoaders } from '../../../supabase/functions/update-search-area/loaders';

vi.setConfig({ testTimeout: 20000, hookTimeout: 30000 });

const url = 'http://127.0.0.1:54321';
const anonKey = import.meta.env.VITE_TEST_SUPABASE_KEY as string | undefined;
// Not VITE_-prefixed, so it can never reach the app bundle; Vitest still
// exposes environment variables on import.meta.env.
const serviceKey = import.meta.env.TEST_SUPABASE_SERVICE_KEY as
  string | undefined;

// Seeded: Biscuit's report has one confirmed, one unconfirmed and one
// rejected sighting.
const REPORT_BISCUIT = 'bbbbbbbb-0000-0000-0000-000000000001';

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const newClient = (key: string) => createClient(url, key, options);

describe.skipIf(!anonKey || !serviceKey)(
  'update-search-area data (local Supabase)',
  () => {
    let service: ReturnType<typeof newClient>;

    beforeAll(() => {
      service = newClient(serviceKey as string);
    });

    it('signed-in users cannot call confirmed_sightings', async () => {
      const alice = newClient(anonKey as string);
      await alice.auth.signInWithPassword({
        email: 'alice@example.com',
        password: 'password123',
      });
      const { error } = await alice.rpc('confirmed_sightings', {
        p_report_id: REPORT_BISCUIT,
      });
      expect(error?.message).toMatch(/permission denied/);
    });

    it('returns only confirmed sightings, with lat/lng and time', async () => {
      const sightings =
        await createLoaders(service).loadConfirmedSightings(REPORT_BISCUIT);
      expect(sightings).toHaveLength(1);
      expect(sightings[0].lat).toBeCloseTo(40.1122, 4);
      expect(sightings[0].lng).toBeCloseTo(-88.2105, 4);
      expect(Number.isNaN(Date.parse(sightings[0].seenAt))).toBe(false);
    });

    it('one confirmed sighting: the handler saves "no circle"', async () => {
      const saveCircle = vi.fn(async () => {});
      const handler = createHandler({
        secret: 's',
        now: () => new Date(),
        ...createLoaders(service),
        saveCircle,
      });
      const res = await handler(
        new Request('http://localhost', {
          method: 'POST',
          headers: { 'x-webhook-secret': 's' },
          body: JSON.stringify({
            type: 'UPDATE',
            table: 'sightings',
            record: { report_id: REPORT_BISCUIT, status: 'confirmed' },
            old_record: { report_id: REPORT_BISCUIT, status: 'unconfirmed' },
          }),
        }),
      );
      expect(res.status).toBe(200);
      expect(saveCircle).toHaveBeenCalledWith(REPORT_BISCUIT, null);
    });
  },
);
