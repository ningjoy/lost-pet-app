// @vitest-environment node
import { createClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 20000, hookTimeout: 30000 });

// These tests only ever talk to the local Supabase started by `supabase start`.
const url = 'http://127.0.0.1:54321';
const key = import.meta.env.VITE_TEST_SUPABASE_KEY as string | undefined;

const ALICE = '11111111-1111-1111-1111-111111111111';
const BOB = '22222222-2222-2222-2222-222222222222';
const CAROL = '33333333-3333-3333-3333-333333333333';

const BISCUIT = 'aaaaaaaa-0000-0000-0000-000000000001';
const LUNA = 'aaaaaaaa-0000-0000-0000-000000000002';
const PEPPER = 'aaaaaaaa-0000-0000-0000-000000000003';
const MILO = 'aaaaaaaa-0000-0000-0000-000000000004';
const REPORT_BISCUIT = 'bbbbbbbb-0000-0000-0000-000000000001';
const REPORT_LUNA_CLOSED = 'bbbbbbbb-0000-0000-0000-000000000003';

const RLS = /row-level security/;
const POINT = 'SRID=4326;POINT(-88.2 40.1)';

type Client = ReturnType<typeof newClient>;

function newClient() {
  return createClient(url, key as string, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function signIn(email: string) {
  const client = newClient();
  const { error } = await client.auth.signInWithPassword({
    email,
    password: 'password123',
  });
  if (error) throw new Error(`Could not sign in as ${email}: ${error.message}`);
  return client;
}

function col(data: unknown, field: string): unknown[] {
  return ((data ?? []) as Record<string, unknown>[]).map((row) => row[field]);
}

const png = () =>
  new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], {
    type: 'image/png',
  });

describe.skipIf(!key)('database rules (local Supabase)', () => {
  let alice: Client;
  let bob: Client;

  beforeAll(async () => {
    alice = await signIn('alice@example.com');
    bob = await signIn('bob@example.com');
  });

  describe('profiles', () => {
    it('a user reads only their own profile', async () => {
      const { data } = await alice.from('profiles').select('id');
      expect(col(data, 'id')).toEqual([ALICE]);
    });

    it("nobody reads another user's home location", async () => {
      const { data } = await bob
        .from('profiles')
        .select('home_location')
        .eq('id', ALICE);
      expect(data).toEqual([]);
    });

    it('a user edits their own profile', async () => {
      const { data } = await alice
        .from('profiles')
        .update({ display_name: 'Alice Test' })
        .eq('id', ALICE)
        .select('id');
      expect(data).toHaveLength(1);
      await alice
        .from('profiles')
        .update({ display_name: 'Alice' })
        .eq('id', ALICE);
    });

    it("a user cannot edit someone else's profile", async () => {
      const { data } = await alice
        .from('profiles')
        .update({ display_name: 'Hacked' })
        .eq('id', BOB)
        .select('id');
      expect(data).toEqual([]);
    });
  });

  describe('pets', () => {
    it('a user sees their pets and pets with an open report', async () => {
      const { data } = await alice.from('pets').select('name');
      expect(col(data, 'name').sort()).toEqual(['Biscuit', 'Luna', 'Pepper']);
    });

    it('a pet with no open report stays private', async () => {
      const { data } = await bob.from('pets').select('name');
      expect(col(data, 'name').sort()).toEqual(['Biscuit', 'Milo', 'Pepper']);
      const { data: aliceView } = await alice
        .from('pets')
        .select('name')
        .eq('id', MILO);
      expect(aliceView).toEqual([]);
    });

    it("a user cannot rename someone else's pet", async () => {
      const { data } = await alice
        .from('pets')
        .update({ name: 'Hacked' })
        .eq('id', PEPPER)
        .select('id');
      expect(data).toEqual([]);
    });

    it("a user cannot delete someone else's pet", async () => {
      const { data } = await alice
        .from('pets')
        .delete()
        .eq('id', PEPPER)
        .select('id');
      expect(data).toEqual([]);
    });

    it('a user can add and delete their own pet', async () => {
      const { data, error } = await alice
        .from('pets')
        .insert({ owner_id: ALICE, name: 'Test pet', species: 'Dog' })
        .select('id')
        .single();
      expect(error).toBeNull();
      const { data: removed } = await alice
        .from('pets')
        .delete()
        .eq('id', data?.id)
        .select('id');
      expect(removed).toHaveLength(1);
    });

    it('a user cannot add a pet owned by someone else', async () => {
      const { error } = await alice
        .from('pets')
        .insert({ owner_id: BOB, name: 'Stolen', species: 'Cat' });
      expect(error?.message).toMatch(RLS);
    });
  });

  describe('lost reports', () => {
    it('everyone sees open reports, but closed ones stay private', async () => {
      const { data: bobView } = await bob.from('lost_reports').select('id');
      expect(col(bobView, 'id')).toContain(REPORT_BISCUIT);
      expect(col(bobView, 'id')).not.toContain(REPORT_LUNA_CLOSED);
      const { data: aliceView } = await alice.from('lost_reports').select('id');
      expect(col(aliceView, 'id')).toContain(REPORT_LUNA_CLOSED);
    });

    it("a user cannot open a report for someone else's pet", async () => {
      const { error } = await bob.from('lost_reports').insert({
        pet_id: LUNA,
        owner_id: BOB,
        last_seen_location: POINT,
        last_seen_at: new Date().toISOString(),
      });
      expect(error?.message).toMatch(RLS);
    });

    it("a user cannot open a report in someone else's name", async () => {
      const { error } = await alice.from('lost_reports').insert({
        pet_id: MILO,
        owner_id: BOB,
        last_seen_location: POINT,
        last_seen_at: new Date().toISOString(),
      });
      expect(error?.message).toMatch(RLS);
    });

    it('an owner can open and close a report for their own pet', async () => {
      const { data, error } = await alice
        .from('lost_reports')
        .insert({
          pet_id: LUNA,
          owner_id: ALICE,
          last_seen_location: POINT,
          last_seen_at: new Date().toISOString(),
        })
        .select('id')
        .single();
      expect(error).toBeNull();
      const { data: closed } = await alice
        .from('lost_reports')
        .update({ status: 'found', closed_at: new Date().toISOString() })
        .eq('id', data?.id)
        .select('id');
      expect(closed).toHaveLength(1);
    });

    it('a pet cannot have two open reports', async () => {
      const { error } = await alice.from('lost_reports').insert({
        pet_id: BISCUIT,
        owner_id: ALICE,
        last_seen_location: POINT,
        last_seen_at: new Date().toISOString(),
      });
      expect(error?.code).toBe('23505');
    });

    it("a user cannot close someone else's report", async () => {
      const { data } = await bob
        .from('lost_reports')
        .update({ status: 'found' })
        .eq('id', REPORT_BISCUIT)
        .select('id');
      expect(data).toEqual([]);
    });

    it("a report cannot be pointed at someone else's pet", async () => {
      const { error } = await alice
        .from('lost_reports')
        .update({ pet_id: MILO })
        .eq('id', REPORT_BISCUIT);
      expect(error?.message).toMatch(RLS);
    });
  });

  describe('sightings', () => {
    it('anyone signed in reads sightings on an open report', async () => {
      const { data } = await bob
        .from('sightings')
        .select('note')
        .eq('report_id', REPORT_BISCUIT);
      expect(col(data, 'note')).toContain('Near the bus stop on Green St.');
    });

    it('a user cannot post a sighting as someone else', async () => {
      const { error } = await bob.from('sightings').insert({
        report_id: REPORT_BISCUIT,
        reporter_id: CAROL,
        location: POINT,
        seen_at: new Date().toISOString(),
      });
      expect(error?.message).toMatch(RLS);
    });

    it('nobody can post a sighting on a closed report', async () => {
      const { error } = await bob.from('sightings').insert({
        report_id: REPORT_LUNA_CLOSED,
        reporter_id: BOB,
        location: POINT,
        seen_at: new Date().toISOString(),
      });
      expect(error?.message).toMatch(RLS);
    });

    it('a user can post a sighting on an open report', async () => {
      const { error } = await bob.from('sightings').insert({
        report_id: REPORT_BISCUIT,
        reporter_id: BOB,
        location: POINT,
        seen_at: new Date().toISOString(),
        note: `Test sighting ${Date.now()}`,
      });
      expect(error).toBeNull();
    });

    it("only the report's owner can confirm a sighting", async () => {
      const { data: byBob } = await bob
        .from('sightings')
        .update({ status: 'confirmed' })
        .eq('note', 'Ran toward the park.')
        .select('id');
      expect(byBob).toEqual([]);

      const { data: byAlice } = await alice
        .from('sightings')
        .update({ status: 'confirmed' })
        .eq('note', 'Ran toward the park.')
        .select('id');
      expect(byAlice).toHaveLength(1);
      await alice
        .from('sightings')
        .update({ status: 'unconfirmed' })
        .eq('note', 'Ran toward the park.');
    });

    it('an owner can change only the status of a sighting', async () => {
      const { error } = await alice
        .from('sightings')
        .update({ note: 'Edited by the owner' })
        .eq('note', 'Ran toward the park.');
      expect(error?.message).toMatch(/permission denied/);
    });
  });

  describe('push subscriptions', () => {
    it('are private to their owner', async () => {
      const endpoint = `https://push.example/${Date.now()}`;
      const { error } = await alice
        .from('push_subscriptions')
        .insert({ user_id: ALICE, endpoint, p256dh: 'key', auth: 'auth' });
      expect(error).toBeNull();

      const { data: seenByBob } = await bob
        .from('push_subscriptions')
        .select('id')
        .eq('endpoint', endpoint);
      expect(seenByBob).toEqual([]);

      const { data: removed } = await alice
        .from('push_subscriptions')
        .delete()
        .eq('endpoint', endpoint)
        .select('id');
      expect(removed).toHaveLength(1);
    });

    it('a user cannot add a subscription for someone else', async () => {
      const { error } = await alice.from('push_subscriptions').insert({
        user_id: BOB,
        endpoint: `https://push.example/other-${Date.now()}`,
        p256dh: 'key',
        auth: 'auth',
      });
      expect(error?.message).toMatch(RLS);
    });
  });

  describe('photo bucket', () => {
    it('rejects uploads from signed-out users', async () => {
      const { error } = await newClient()
        .storage.from('pet-photos')
        .upload(`${ALICE}/anon-${Date.now()}.png`, png(), {
          contentType: 'image/png',
        });
      expect(error).not.toBeNull();
    });

    it('accepts an upload into the userʼs own folder', async () => {
      const path = `${ALICE}/test-${Date.now()}.png`;
      const { error } = await alice.storage
        .from('pet-photos')
        .upload(path, png(), { contentType: 'image/png' });
      expect(error).toBeNull();
      await alice.storage.from('pet-photos').remove([path]);
    });

    it("rejects an upload into someone else's folder", async () => {
      const { error } = await alice.storage
        .from('pet-photos')
        .upload(`${BOB}/test-${Date.now()}.png`, png(), {
          contentType: 'image/png',
        });
      expect(error?.message).toMatch(RLS);
    });

    it('rejects files that are not images', async () => {
      const { error } = await alice.storage
        .from('pet-photos')
        .upload(
          `${ALICE}/note-${Date.now()}.txt`,
          new Blob(['hello'], { type: 'text/plain' }),
          { contentType: 'text/plain' },
        );
      expect(error).not.toBeNull();
    });
  });

  describe('reports_near', () => {
    // Seeded points from (40.1106, -88.2073): Biscuit about 0.11 mi, Pepper about 1.42 mi.
    const near = (radius: number) =>
      alice.rpc('reports_near', {
        lat: 40.1106,
        lng: -88.2073,
        radius_miles: radius,
      });

    it('returns a report inside the radius with its distance', async () => {
      const { data } = await near(1);
      expect(col(data, 'pet_id')).toEqual([BISCUIT]);
      expect(Number(col(data, 'distance_miles')[0])).toBeCloseTo(0.11, 1);
    });

    it('leaves out reports just beyond the radius', async () => {
      const { data } = await near(1.3);
      expect(col(data, 'pet_id')).toEqual([BISCUIT]);
    });

    it('includes reports just inside a wider radius', async () => {
      const { data } = await near(1.5);
      expect(col(data, 'pet_id').sort()).toEqual([BISCUIT, PEPPER]);
    });

    it('returns nothing when the radius is too small', async () => {
      const { data } = await near(0.05);
      expect(data).toEqual([]);
    });

    it('never returns closed reports', async () => {
      const { data } = await near(5);
      expect(col(data, 'pet_id')).not.toContain(LUNA);
    });
  });
});
