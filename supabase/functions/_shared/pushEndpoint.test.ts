import { describe, expect, test } from 'vitest';
import { isPushServiceUrl } from './pushEndpoint';

describe('_shared/pushEndpoint isPushServiceUrl', () => {
  test.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://web.push.apple.com/QGx',
    'https://updates.push.services.mozilla.com/wpush/v2/x',
    'https://wns2-par02p.notify.windows.com/w/?token=x',
  ])('accepts the browser push service %s', (url) => {
    expect(isPushServiceUrl(url)).toBe(true);
  });

  test.each([
    'https://evil.example/push',
    'https://fcm.googleapis.com.evil.example/x', // look-alike suffix
    'http://fcm.googleapis.com/fcm/send/abc', // not https
    'https://169.254.169.254/latest/meta-data', // cloud metadata
    'not a url',
    '',
  ])('rejects %s', (url) => {
    expect(isPushServiceUrl(url)).toBe(false);
  });
});
