import { NavLink, Outlet } from 'react-router-dom';
import { signOut, useAlertsSync } from '../lib/auth';
import { useAuth } from '../lib/auth-context';

const links = [
  { to: '/', label: 'Feed', end: true },
  { to: '/my-pets', label: 'My pets', end: false },
  { to: '/profile', label: 'Profile', end: false },
  { to: '/settings', label: 'Settings', end: false },
];

/** Sign-out also stops alerts for this account on this device (lib/auth). */
function handleSignOut() {
  signOut().catch((err) => console.warn('Could not sign out', err));
}

export default function Layout() {
  const { session } = useAuth();
  useAlertsSync(session?.user.id, import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '');

  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden w-56 shrink-0 flex-col border-r border-gray-200 p-4 md:flex">
        <p className="mb-6 text-lg font-bold">Lost Pet</p>
        <nav aria-label="Main" className="flex flex-col gap-1">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                `rounded px-3 py-2 text-sm ${isActive ? 'bg-gray-100 font-semibold' : 'text-gray-600'}`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <button
          type="button"
          onClick={handleSignOut}
          className="mt-auto rounded border border-gray-300 px-3 py-2 text-sm"
        >
          Sign out
        </button>
      </aside>

      <main className="flex-1 p-4 pb-20 md:pb-4">
        <div className="mb-2 flex justify-end md:hidden">
          <button
            type="button"
            onClick={handleSignOut}
            className="rounded border border-gray-300 px-3 py-1 text-xs"
          >
            Sign out
          </button>
        </div>
        <Outlet />
      </main>

      <nav
        aria-label="Phone"
        className="fixed inset-x-0 bottom-0 flex border-t border-gray-200 bg-white md:hidden"
      >
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.end}
            className={({ isActive }) =>
              `flex-1 py-3 text-center text-xs ${isActive ? 'font-semibold' : 'text-gray-500'}`
            }
          >
            {link.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
