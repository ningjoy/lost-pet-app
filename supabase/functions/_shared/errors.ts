// Error text for logs and JSON error responses in Edge Functions.

/**
 * A readable message for any thrown value. Falls back to toString() because
 * @negrel/webpush's PushMessageError has an empty message; its toString()
 * carries the push service's status ("pushing message failed: 403 ...").
 */
export function errorText(err: unknown): string {
  return (err instanceof Error && err.message) || String(err);
}
