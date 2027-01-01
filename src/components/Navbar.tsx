import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Guitar,
  ListMusic,
  LogIn,
  LogOut,
  Menu,
  Moon,
  PlusCircle,
  ShieldCheck,
  Sun,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth, type DemoRole } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useOrientation } from '../hooks/useOrientation';

export function Navbar() {
  const { user, loading, isDemoMode, demoRole, setDemoRole, signInWithGoogle, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isOnline = useOnlineStatus();
  const { isCompactLandscape } = useOrientation();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isSongView = location.pathname.startsWith('/song/');
  const compact = isSongView && isCompactLandscape;
  const isAdmin = !loading && Boolean(user?.isAdmin);
  const isSignedIn = !loading && Boolean(user);

  const navLinks = [
    { to: '/', label: 'Songs', icon: Guitar },
    { to: '/playlists', label: 'Playlists', icon: ListMusic },
    ...(isSignedIn ? [{ to: '/add-song', label: 'Add Song', icon: PlusCircle }] : []),
    ...(isAdmin ? [{ to: '/admin', label: 'Admin', icon: ShieldCheck }] : []),
  ];

  const isActive = (to: string) =>
    to === '/'
      ? location.pathname === '/'
      : location.pathname.startsWith(to);

  return (
    <header
      data-app-navbar="true"
      className={`sticky top-0 z-40 border-b border-stone-200/80 dark:border-zinc-800/80 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-md transition-all ${
        compact ? 'py-1' : ''
      }`}
    >
      <div
        className={`safe-x mx-auto flex w-full items-center justify-between sm:px-6 lg:px-8 ${
          isSongView ? 'max-w-none' : 'max-w-[1680px]'
        } ${compact ? 'h-11' : 'h-14'}`}
      >
        {/* Brand */}
        <Link
          to="/"
          className="flex items-center gap-2 font-extrabold tracking-tight text-stone-900 dark:text-zinc-50"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white shadow-sm">
            <Guitar className="h-4.5 w-4.5" />
          </span>
          <span className="text-lg">
            Cord<span className="text-teal-700 dark:text-teal-400">web</span>
          </span>
        </Link>

        {/* Right actions (including desktop nav aligned right) */}
        <div className="ml-auto flex items-center gap-2">
          <nav className="hidden items-center gap-1 md:flex">
            {navLinks.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
                  isActive(to)
                    ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            ))}
          </nav>

          <div className="hidden h-5 w-px bg-stone-200 dark:bg-zinc-800 md:block" />

          {isDemoMode && !compact && (
            <div className="hidden items-center gap-1 rounded-full border border-amber-200 bg-amber-50 p-0.5 text-xs dark:border-amber-900/60 dark:bg-amber-950/40 sm:flex">
              <span className="px-2 font-semibold text-amber-800 dark:text-amber-300">
                Demo:
              </span>
              {(['admin', 'user', 'guest'] as DemoRole[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setDemoRole(role)}
                  className={`rounded-full px-2 py-0.5 font-medium capitalize transition-colors ${
                    demoRole === role
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-amber-800 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900/40'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
          )}

          {!isOnline && (
            <span
              title="You are currently offline"
              className="inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-300"
            >
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Offline</span>
            </span>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            title={theme === 'dark' ? 'Paper Light mode' : 'Stage Dark mode'}
            className="flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-stone-700 transition-colors hover:bg-stone-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Auth control */}
          {user ? (
            <div className="hidden items-center gap-2 md:flex">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName}
                  title={isAdmin ? `${user.displayName} (Admin)` : user.displayName}
                  referrerPolicy="no-referrer"
                  className="h-8.5 w-8.5 rounded-full border border-stone-200 object-cover dark:border-zinc-700"
                />
              ) : (
                <span
                  title={isAdmin ? `${user.displayName} (Admin)` : user.displayName}
                  className="flex h-8.5 w-8.5 items-center justify-center rounded-full border border-teal-600 bg-teal-700 text-xs font-bold text-white"
                >
                  {user.displayName.charAt(0).toUpperCase()}
                </span>
              )}
              <button
                type="button"
                onClick={signOut}
                title="Sign out"
                className="flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-stone-200 text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={signInWithGoogle}
              className="hidden items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 md:flex"
            >
              <LogIn className="h-4 w-4" />
              Sign in
            </button>
          )}

          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle menu"
            className="flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-stone-200 text-stone-700 dark:border-zinc-800 dark:text-zinc-300 md:hidden"
          >
            {mobileOpen ? <X className="h-4.5 w-4.5" /> : <Menu className="h-4.5 w-4.5" />}
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="border-t border-stone-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950 md:hidden">
          <div className="flex flex-col gap-1">
            {navLinks.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${
                  isActive(to)
                    ? 'bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-300'
                    : 'text-stone-700 hover:bg-stone-100 dark:text-zinc-300 dark:hover:bg-zinc-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            ))}
          </div>

          {isDemoMode && (
            <div className="mt-3 flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 p-1 text-xs dark:border-amber-900/60 dark:bg-amber-950/40">
              <span className="px-2 font-semibold text-amber-800 dark:text-amber-300">
                Demo:
              </span>
              {(['admin', 'user', 'guest'] as DemoRole[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setDemoRole(role)}
                  className={`flex-1 rounded-md px-2 py-1 font-medium capitalize ${
                    demoRole === role
                      ? 'bg-amber-600 text-white'
                      : 'text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
          )}

          <div className="mt-3 border-t border-stone-200 pt-3 dark:border-zinc-800">
            {user ? (
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                    {user.displayName}
                    {isAdmin && (
                      <span className="ml-2 rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-teal-800 dark:bg-teal-900/60 dark:text-teal-300">
                        Admin
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-stone-500 dark:text-zinc-400">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    signOut();
                    setMobileOpen(false);
                  }}
                  className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 dark:border-zinc-700 dark:text-zinc-300"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  signInWithGoogle();
                  setMobileOpen(false);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white"
              >
                <LogIn className="h-4 w-4" />
                Sign in with Google
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
