import type { PushEnv } from './push';

/** True in an iPhone or iPad browser tab (not Chrome, Firefox, or Edge) that is not installed. */
export function isIosSafariNotInstalled(env: PushEnv): boolean {
  const ua = env.userAgent ?? '';
  // iPadOS Safari reports itself as a Mac; touch support gives it away.
  const isIos =
    /iPhone|iPad|iPod/.test(ua) ||
    (/Macintosh/.test(ua) && env.maxTouchPoints > 1);
  const otherBrowser = /CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && !otherBrowser && !env.standalone;
}
