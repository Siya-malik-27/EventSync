import { Suspense, useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { useAuth } from '../features/auth/useAuth';
import { Brand } from '../components/Brand';
import { SiteFooter } from '../components/SiteFooter';
import { buttonStyles } from '../components/ui/button-styles';
import { cn } from '../lib/cn';

function RouteFallback() {
  return (
    <div className="flex min-h-[60svh] items-center justify-center bg-ink-950">
      <div
        role="status"
        className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.2em] text-ivory-400"
      >
        <span className="h-2 w-2 animate-pulse bg-coral-500" aria-hidden="true" />
        Loading
      </div>
    </div>
  );
}

export function AppShell() {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  function closeMenu() {
    setMenuOpen(false);
  }

  async function handleLogout() {
    closeMenu();
    navigate('/');
    await logout();
  }

  const initials = user?.name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex min-h-svh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:bg-coral-500 focus:px-4 focus:py-2 focus:text-sm focus:text-ink-950"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-50 border-b border-ivory-100/10 bg-ink-950">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 sm:px-8">
          <Brand />

          <nav className="hidden items-center gap-6 lg:flex" aria-label="Primary navigation">
            <Link
              to="/events"
              className="font-mono text-[10px] uppercase tracking-[0.18em] text-ivory-300 transition-colors hover:text-coral-400"
            >
              Events
            </Link>
            {user ? (
              <Link
                to="/bookings"
                className="font-mono text-[10px] uppercase tracking-[0.18em] text-ivory-300 transition-colors hover:text-coral-400"
              >
                My bookings
              </Link>
            ) : null}
            {user?.role === 'ORGANIZER' ? (
              <>
                <Link
                  to="/organizer"
                  className="font-mono text-[10px] uppercase tracking-[0.18em] text-coral-400 transition-colors hover:text-coral-500"
                >
                  Dashboard
                </Link>
                <Link
                  to="/organizer/events"
                  className="font-mono text-[10px] uppercase tracking-[0.18em] text-ivory-300 transition-colors hover:text-coral-400"
                >
                  My events
                </Link>
              </>
            ) : null}
            {user?.role === 'ADMIN' ? (
              <>
                <Link
                  to="/admin"
                  className="font-mono text-[10px] uppercase tracking-[0.18em] text-coral-400 transition-colors hover:text-coral-500"
                >
                  Admin
                </Link>
                <Link
                  to="/admin/payment-reviews"
                  className="font-mono text-[10px] uppercase tracking-[0.18em] text-ivory-300 transition-colors hover:text-coral-400"
                >
                  Reviews
                </Link>
              </>
            ) : null}
            {user?.role === 'ORGANIZER' || user?.role === 'ADMIN' ? (
              <Link
                to="/organizer/tickets"
                className="font-mono text-[10px] uppercase tracking-[0.18em] text-ivory-300 transition-colors hover:text-coral-400"
              >
                Door desk
              </Link>
            ) : null}
            <a
              href="/#how"
              className="font-mono text-[10px] uppercase tracking-[0.18em] text-ivory-300 transition-colors hover:text-coral-400"
            >
              How it works
            </a>
            <a
              href="/#ticket"
              className="font-mono text-[10px] uppercase tracking-[0.18em] text-ivory-300 transition-colors hover:text-coral-400"
            >
              Tickets
            </a>
          </nav>

          <div className="hidden items-center gap-3 lg:flex">
            {user ? (
              <>
                <Link
                  to="/account"
                  className="flex items-center gap-2.5 rounded-sm px-1 py-1 transition-opacity hover:opacity-80"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full border border-coral-500/40 bg-coral-500/10 font-mono text-[10px] font-semibold text-coral-400">
                    {initials}
                  </span>
                  <span className="max-w-[110px] truncate font-mono text-[10px] uppercase tracking-[0.14em] text-ivory-300">
                    {user.name.split(' ')[0]}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="font-mono text-[10px] uppercase tracking-[0.16em] text-ivory-400 transition-colors hover:text-coral-400"
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className={buttonStyles({ variant: 'ghost', size: 'sm' })}>
                  Sign in
                </Link>
                <Link to="/register" className={buttonStyles({ size: 'sm' })}>
                  Create account
                  <ArrowUpRight size={14} />
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className="p-2 text-ivory-100 lg:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen((current) => !current)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        <div
          id="mobile-menu"
          className={cn(
            'overflow-hidden border-t border-ivory-100/10 bg-ink-950 transition-[max-height] duration-300 lg:hidden',
            menuOpen ? 'max-h-[720px]' : 'max-h-0',
          )}
        >
          <nav className="space-y-1 px-5 py-5" aria-label="Mobile navigation">
            <Link
              to="/events"
              onClick={closeMenu}
              className="block border-b border-ivory-100/10 py-3 font-mono text-[11px] uppercase tracking-[0.16em] text-ivory-200"
            >
              Events
            </Link>
            {user ? (
              <Link
                to="/bookings"
                onClick={closeMenu}
                className="block border-b border-ivory-100/10 py-3 font-mono text-[11px] uppercase tracking-[0.16em] text-ivory-200"
              >
                My bookings
              </Link>
            ) : null}
            {user?.role === 'ORGANIZER' ? (
              <>
                <Link
                  to="/organizer"
                  onClick={closeMenu}
                  className="block border-b border-ivory-100/10 py-3 font-mono text-[11px] uppercase tracking-[0.16em] text-coral-400"
                >
                  Organizer dashboard
                </Link>
                <Link
                  to="/organizer/events"
                  onClick={closeMenu}
                  className="block border-b border-ivory-100/10 py-3 font-mono text-[11px] uppercase tracking-[0.16em] text-ivory-200"
                >
                  My events
                </Link>
              </>
            ) : null}
            {user?.role === 'ADMIN' ? (
              <>
                <Link
                  to="/admin"
                  onClick={closeMenu}
                  className="block border-b border-ivory-100/10 py-3 font-mono text-[11px] uppercase tracking-[0.16em] text-coral-400"
                >
                  Admin dashboard
                </Link>
                <Link
                  to="/admin/payment-reviews"
                  onClick={closeMenu}
                  className="block border-b border-ivory-100/10 py-3 font-mono text-[11px] uppercase tracking-[0.16em] text-ivory-200"
                >
                  Payment reviews
                </Link>
              </>
            ) : null}
            {user?.role === 'ORGANIZER' || user?.role === 'ADMIN' ? (
              <Link
                to="/organizer/tickets"
                onClick={closeMenu}
                className="block border-b border-ivory-100/10 py-3 font-mono text-[11px] uppercase tracking-[0.16em] text-ivory-200"
              >
                Door desk
              </Link>
            ) : null}
            <a
              href="/#how"
              onClick={closeMenu}
              className="block border-b border-ivory-100/10 py-3 font-mono text-[11px] uppercase tracking-[0.16em] text-ivory-200"
            >
              How it works
            </a>
            <a
              href="/#ticket"
              onClick={closeMenu}
              className="block border-b border-ivory-100/10 py-3 font-mono text-[11px] uppercase tracking-[0.16em] text-ivory-200"
            >
              Tickets
            </a>

            {user ? (
              <div className="flex items-center gap-3 pt-4">
                <Link to="/account" onClick={closeMenu} className={buttonStyles({ size: 'sm' })}>
                  My account
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className={buttonStyles({ variant: 'secondary', size: 'sm' })}
                >
                  Sign out
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3 pt-4">
                <Link to="/login" onClick={closeMenu} className={buttonStyles({ size: 'sm' })}>
                  Sign in
                </Link>
                <Link
                  to="/register"
                  onClick={closeMenu}
                  className={buttonStyles({ variant: 'secondary', size: 'sm' })}
                >
                  Create account
                </Link>
              </div>
            )}
          </nav>
        </div>
      </header>

      <main id="main" className="flex-1">
        <Suspense fallback={<RouteFallback />}>
          <Outlet />
        </Suspense>
      </main>

      <SiteFooter />
    </div>
  );
}
