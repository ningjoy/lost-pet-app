// @vitest-environment node
import { createClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 20000, hookTimeout: 30000 });

// Only ever talks to the local Supabase started by `supabase start`.
const url = 'http://127.0.0.1:54321';
const key = import.meta.env.VITE_TEST_SUPABASE_KEY as string | undefined;

const ALICE = '11111111-1111-1111-1111-111111111111';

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

const png = () =>
  new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], {
    type: 'image/png',
  });

describe.skipIf(!key)('pet photo removal (local Supabase)', () => {
  let alice: Client;
  let bob: Client;

  beforeAll(async () => {
    alice = await signIn('alice@example.com');
    bob = await signIn('bob@example.com');
  });

  it('really removes a photo the owner deletes', async () => {
    const path = `${ALICE}/remove-${Date.now()}.png`;
    const bucket = alice.storage.from('pet-photos');
    const { error } = await bucket.upload(path, png(), {
      contentType: 'image/png',
    });
    expect(error).toBeNull();

    const { data: removed } = await bucket.remove([path]);
    expect(removed).toHaveLength(1);

    const { data: left } = await bucket.list(ALICE);
    expect((left ?? []).map((f) => f.name)).not.toContain(path.split('/')[1]);
  });

  it("does not let another user remove someone else's photo", async () => {
    const path = `${ALICE}/keep-${Date.now()}.png`;
    await alice.storage
      .from('pet-photos')
      .upload(path, png(), { contentType: 'image/png' });

    const { data: removedByBob } = await bob.storage
      .from('pet-photos')
      .remove([path]);
    expect(removedByBob ?? []).toHaveLength(0);

    const { data: removedByAlice } = await alice.storage
      .from('pet-photos')
      .remove([path]);
    expect(removedByAlice).toHaveLength(1);
  });
});
