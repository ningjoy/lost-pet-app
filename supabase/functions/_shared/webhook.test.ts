import { describe, expect, test } from 'vitest';
import { readWebhook } from './webhook';

const SECRET = 'webhook-secret';

function request(
  body: string | undefined,
  { secret = SECRET, method = 'POST' } = {},
) {
  return new Request('http://localhost/functions/v1/x', {
    method,
    headers: { 'x-webhook-secret': secret },
    body,
  });
}

describe('_shared/webhook readWebhook', () => {
  test('returns the parsed event for a valid request', async () => {
    const result = await readWebhook(request('{"type":"INSERT"}'), SECRET);
    expect(result).toEqual({ event: { type: 'INSERT' } });
  });

  test('only accepts POST', async () => {
    const result = await readWebhook(
      request(undefined, { method: 'GET' }),
      SECRET,
    );
    expect(result.response?.status).toBe(405);
  });

  test('rejects a wrong secret', async () => {
    const result = await readWebhook(request('{}', { secret: 'nope' }), SECRET);
    expect(result.response?.status).toBe(401);
  });

  test('rejects everything when no secret is configured', async () => {
    const result = await readWebhook(request('{}', { secret: '' }), '');
    expect(result.response?.status).toBe(401);
  });

  test('rejects a body that is not JSON', async () => {
    const result = await readWebhook(request('not json'), SECRET);
    expect(result.response?.status).toBe(400);
  });
});
