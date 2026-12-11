import { Link } from 'react-router-dom';

export default function Settings() {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-4">
      <h1 className="text-xl font-bold">Settings</h1>

      <Link
        to="/alerts"
        className="flex items-center justify-between rounded border border-gray-200 p-4"
      >
        <span className="font-semibold">Alerts</span>
        <span aria-hidden="true">›</span>
      </Link>
    </div>
  );
}
