// @vitest-environment node
// notify-nearby (4.4) against the local Supabase: the service-role-only SQL
// functions, and the handler end to end with push sending mocked.
//
// Run: VITE_TEST_SUPABASE_KEY=<anon key> TEST_SUPABASE_SERVICE_KEY=<service
// role key> npm run test:db   (both keys are printed by `supabase status`)
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createHandler } from '../../../supabase/functions/notify-nearby/handler';
import { createLoaders } from '../../../supabase/functions/notify-nearby/loaders';

vi.setConfig({ testTimeout: 20000, hookTimeout: 30000 });

const url = 'http://127.0.0.1:54321';
const anonKey = import.meta.env.VITE_TEST_SUPABASE_KEY as string | undefined;
// Not VITE_-prefixed, so it can never reach the app bundle; Vitest still
// exposes environment variables on import.meta.env.
const serviceKey = import.meta.env.TEST_SUPABASE_SERVICE_KEY as
  string | undefined;

const ALICE = '11111111-1111-1111-1111-111111111111';
const BOB = '22222222-2222-2222-2222-222222222222';
const CAROL = '33333333-3333-3333-3333-333333333333';
const LUNA = 'aaaaaaaa-0000-0000-0000-000000000002';
const REPORT_BISCUIT = 'bbbbbbbb-0000-0000-0000-000000000001';

// Where Biscuit was last seen. Bob's home is ~0.3 mi away (radius 2: alerted);
// Carol's is ~1.4 mi away (radius 1: not alerted); Alice owns the pets.
const NEAR_BISCUIT = 'SRID=4326;POINT(-88.2090 40.1115)';

const run = `${Date.now()}`;
const endpointFor = (who: string) =>
  `https://fcm.googleapis.com/fcm/send/alerts-test-${run}-${who}`;

const options = { auth: { persistSession: false, autoRefreshToken: false } };
const newClient = (key: string) => createClient(url, key, options);

async function signIn(email: string) {
  const client = newClient(anonKey as string);
  const { error } = await client.auth.signInWithPassword({
    email,
    password: 'password123',
  });
  if (error) throw new Error(`Could not sign in as ${email}: ${error.message}`);
  return client;
}

describe.skipIf(!anonKey || !serviceKey)(
  'notify-nearby data (local Supabase)',
  () => {
    // Created in beforeAll: the describe body also runs when the suite is
    // skipped, and createClient throws without a key.
    let service: ReturnType<typeof newClient>;
    let alice: Awaited<ReturnType<typeof signIn>>;
    const createdReports: string[] = [];

    async function addSubscription(userId: string, who: string) {
      const { error } = await service.from('push_subscriptions').insert({
        user_id: userId,
        endpoint: endpointFor(who),
        p256dh: `p256dh-${who}`,
        auth: `auth-${who}`,
      });
      if (error) throw new Error(error.message);
    }

    beforeAll(async () => {
      service = newClient(serviceKey as string);
      alice = await signIn('alice@example.com');
      await addSubscription(BOB, 'bob');
      await addSubscription(CAROL, 'carol');
    });

    afterAll(async () => {
      await service
        .from('push_subscriptions')
        .delete()
        .like('endpoint', `%alerts-test-${run}-%`);
      if (createdReports.length) {
        await service.from('lost_reports').delete().in('id', createdReports);
      }
    });

    describe('access', () => {
      it('signed-in users cannot call alert_candidates or alert_report', async () => {
        for (const fn of ['alert_candidates', 'alert_report']) {
          const { data, error } = await alice.rpc(fn, {
            p_report_id: REPORT_BISCUIT,
          });
          expect(data).toBeNull();
          expect(error?.message).toMatch(/permission denied/);
        }
      });

      it('anonymous visitors cannot call them either', async () => {
        const { error } = await newClient(anonKey as string).rpc(
          'alert_candidates',
          { p_report_id: REPORT_BISCUIT },
        );
        expect(error?.message).toMatch(/permission denied/);
      });
    });

    describe('loaders', () => {
      const loaders = () => createLoaders(service);

      it('loadReport returns the pet and a plain lat/lng', async () => {
        const report = await loaders().loadReport(REPORT_BISCUIT);
        expect(report).toMatchObject({
          id: REPORT_BISCUIT,
          ownerId: ALICE,
          status: 'open',
          petName: 'Biscuit',
          species: 'Dog',
        });
        expect(report?.location.lat).toBeCloseTo(40.1115, 4);
        expect(report?.location.lng).toBeCloseTo(-88.209, 4);
      });

      it('loadReport returns null for an unknown report', async () => {
        expect(
          await loaders().loadReport('00000000-0000-0000-0000-000000000000'),
        ).toBeNull();
      });

      it('loadCandidates lists nearby users with devices and their subscriptions', async () => {
        const candidates = await loaders().loadCandidates(REPORT_BISCUIT);
        const bob = candidates.find((c) => c.userId === BOB);
        expect(bob?.radiusMiles).toBe(2);
        expect(bob?.home?.lat).toBeCloseTo(40.113, 4);
        expect(bob?.subscriptions).toContainEqual({
          endpoint: endpointFor('bob'),
          p256dh: 'p256dh-bob',
          auth: 'auth-bob',
        });
        expect(candidates.map((c) => c.userId)).toContain(CAROL);
      });

      it('users without a device are not candidates', async () => {
        const candidates = await loaders().loadCandidates(REPORT_BISCUIT);
        expect(candidates.map((c) => c.userId)).not.toContain(ALICE);
      });
    });

    describe('creating a report', () => {
      it('alerts exactly the users in range (push mocked)', async () => {
        // The owner has a device too, to prove she is skipped.
        await addSubscription(ALICE, 'alice');

        const { data: report, error } = await alice
          .from('lost_reports')
          .insert({
            pet_id: LUNA,
            owner_id: ALICE,
            last_seen_location: NEAR_BISCUIT,
            last_seen_at: new Date().toISOString(),
          })
          .select('id')
          .single();
        expect(error).toBeNull();
        createdReports.push(report!.id);

        // Same request the trigger sends (see the trigger migration).
        const sendPush = vi.fn<
          (sub: { endpoint: string }, payload: string) => Promise<'sent'>
        >(async () => 'sent');
        const handler = createHandler({
          secret: 'test-secret',
          ...createLoaders(service),
          sendPush,
        });
        const res = await handler(
          new Request('http://localhost/functions/v1/notify-nearby', {
            method: 'POST',
            headers: { 'x-webhook-secret': 'test-secret' },
            body: JSON.stringify({
              type: 'INSERT',
              table: 'lost_reports',
              record: { id: report!.id },
            }),
          }),
        );

        expect(res.status).toBe(200);
        const endpoints = sendPush.mock.calls.map(([sub]) => sub.endpoint);
        // Only our test devices: other local data may add more users.
        const ours = endpoints.filter((e) => e.includes(`alerts-test-${run}`));
        expect(ours).toEqual([endpointFor('bob')]);
        const [, payload] = sendPush.mock.calls.find(
          ([sub]) => sub.endpoint === endpointFor('bob'),
        )!;
        expect(JSON.parse(payload)).toMatchObject({
          title: 'Lost cat nearby',
          url: `/reports/${report!.id}`,
        });
      });
    });
  },
);
