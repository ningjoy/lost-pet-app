import { isIosSafariNotInstalled } from '../lib/install';
import { currentPushEnv } from '../lib/push';

export default function InstallBanner() {
  if (!isIosSafariNotInstalled(currentPushEnv())) return null;
  return (
    <section
      aria-label="Install the app"
      className="rounded border border-gray-300 bg-gray-50 p-4"
    >
      <h2 className="font-semibold">Install Lost Pet to get alerts</h2>
      <p className="mt-1 text-sm text-gray-600">
        On iPhone, alerts only work once the app is on your Home Screen.
      </p>
      <ol className="mt-2 list-decimal pl-5 text-sm">
        <li>Tap the Share button in the Safari toolbar.</li>
        <li>Scroll down and tap Add to Home Screen.</li>
        <li>Tap Add, then open Lost Pet from your Home Screen.</li>
      </ol>
    </section>
  );
}
