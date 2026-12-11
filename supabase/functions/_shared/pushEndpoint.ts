// Only ever send Web Push to the browsers' own push services. Endpoints come
// from users (push_subscriptions rows, request bodies), so without this check
// a user could make our functions POST to any URL (SSRF).

const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge, Samsung Internet
  /\.push\.apple\.com$/, // Safari / iOS
  /^updates\.push\.services\.mozilla\.com$/, // Firefox
  /\.notify\.windows\.com$/, // legacy Edge
];

/** True only for an https URL on a known browser push service. */
export function isPushServiceUrl(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === 'https:' &&
      PUSH_HOSTS.some((host) => host.test(url.hostname))
    );
  } catch {
    return false;
  }
}
