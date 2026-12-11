// Shared request checks for functions called by database triggers
// (notify-nearby, update-search-area). They are not called by browsers, so
// instead of a user JWT they require the shared secret from Vault in the
// x-webhook-secret header.
import { jsonResponse } from './cors.ts';

/**
 * Either the parsed webhook event, or the error response to return as-is.
 * Usage:
 *   const { event, response } = await readWebhook<MyEvent>(req, secret);
 *   if (response) return response;
 */
export type WebhookRead<Event> =
  | { event: Event; response?: undefined }
  | { event?: undefined; response: Response };

/** Constant-time compare, so the secret can't be guessed by timing. */
function sameSecret(given: string, expected: string): boolean {
  if (!expected || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

/** POST only, correct secret, JSON body. An empty secret rejects everything. */
export async function readWebhook<Event>(
  req: Request,
  secret: string,
): Promise<WebhookRead<Event>> {
  if (req.method !== 'POST') {
    return { response: jsonResponse({ error: 'Method not allowed' }, 405) };
  }
  if (!sameSecret(req.headers.get('x-webhook-secret') ?? '', secret)) {
    return { response: jsonResponse({ error: 'Unauthorized' }, 401) };
  }
  try {
    return { event: (await req.json()) as Event };
  } catch {
    return { response: jsonResponse({ error: 'Body must be JSON' }, 400) };
  }
}
