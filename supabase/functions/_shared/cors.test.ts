import { describe, expect, test } from 'vitest';
import { corsHeaders, jsonResponse, preflight } from './cors';

describe('_shared/cors', () => {
  test('preflight answers OPTIONS with CORS headers', () => {
    const res = preflight(new Request('http://x', { method: 'OPTIONS' }));
    expect(res?.status).toBe(200);
    expect(res?.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  test('preflight ignores other methods', () => {
    expect(preflight(new Request('http://x', { method: 'POST' }))).toBeNull();
  });

  test('jsonResponse sets status, JSON body and CORS headers', async () => {
    const res = jsonResponse({ ok: true }, 201);
    expect(res.status).toBe(201);
    expect(res.headers.get('Content-Type')).toBe('application/json');
    expect(res.headers.get('Access-Control-Allow-Headers')).toBe(
      corsHeaders['Access-Control-Allow-Headers'],
    );
    expect(await res.json()).toEqual({ ok: true });
  });
});
