import { Suspense, useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarDays,
  LayoutDashboard,
  LogOut,
  Menu,
  ScanLine,
  X,
} from 'lucide-react';
import { useAuth } from '../features/auth/useAuth';
import { Brand } from '../components/Brand';
import { SiteFooter } from '../components/SiteFooter';
import { ThemeToggle } from '../components/ThemeToggle';
import { buttonStyles } from '../components/ui/button-styles';
import { cn } from '../lib/cn';

function RouteFallback() {
  return (
    <div className="flex min-h-[60svh] items-center justify-center bg-canvas">
      <div role="status" className="flex items-center gap-3 text-[12px] font-medium text-ink-500">
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-ink-200 border-t-action-hover"
          aria-hidden="true"
        />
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

  const navLinkClass =
    'rounded-full px-3 py-2 text-[13px] font-medium text-ink-600 transition-colors hover:bg-surface-soft hover:text-ink-950';

  return (
    <div className="flex min-h-svh flex-col bg-canvas">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-action focus:px-4 focus:py-2 focus:text-sm focus:text-on-action"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-50 border-b border-line bg-surface">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex items-center gap-8">
            <Brand />
            <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">
              <Link to="/events" className={navLinkClass}>
                Discover
              </Link>
              <a href="/#how" className={navLinkClass}>
                How it works
              </a>
              {user ? (
                <Link to="/bookings" className={navLinkClass}>
                  My bookings
                </Link>
              ) : null}
              {user?.role === 'ORGANIZER' ? (
                <Link to="/organizer" className={navLinkClass}>
                  Organizer
                </Link>
              ) : null}
              {user?.role === 'ADMIN' ? (
                <Link to="/admin" className={navLinkClass}>
                  Admin
                </Link>
              ) : null}
              {user?.role === 'ORGANIZER' || user?.role === 'ADMIN' ? (
                <Link to="/organizer/tickets" className={navLinkClass}>
                  Door desk
                </Link>
              ) : null}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />

            <div className="hidden items-center gap-2 lg:flex">
              {user ? (
                <>
                  <Link
                    to="/account"
                    className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-3 transition-colors hover:border-line-strong"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-action text-[10px] font-bold text-on-action">
                      {initials}
                    </span>
                    <span className="max-w-[110px] truncate text-[12px] font-medium text-ink-800">
                      {user.name.split(' ')[0]}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-surface-soft hover:text-ink-950"
                    aria-label="Sign out"
                    title="Sign out"
                  >
                    <LogOut size={16} />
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
              className="flex h-9 w-9 items-center justify-center rounded-full border border-line text-ink-800 lg:hidden"
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setMenuOpen((current) => !current)}
            >
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        <div
          id="mobile-menu"
          className={cn(
            'overflow-hidden border-t border-line bg-surface transition-[max-height] duration-300 lg:hidden',
            menuOpen ? 'max-h-[760px]' : 'max-h-0',
          )}
        >
          <nav className="space-y-1 px-5 py-4" aria-label="Mobile navigation">
            <Link
              to="/events"
              onClick={closeMenu}
              className="flex items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-medium text-ink-800 hover:bg-surface-soft"
            >
              <CalendarDays size={17} className="text-ink-500" />
              Discover events
            </Link>
            <a
              href="/#how"
              onClick={closeMenu}
              className="flex items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-medium text-ink-800 hover:bg-surface-soft"
            >
              <LayoutDashboard size={17} className="text-ink-500" />
              How it works
            </a>
            {user ? (
              <Link
                to="/bookings"
                onClick={closeMenu}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-medium text-ink-800 hover:bg-surface-soft"
              >
                <CalendarDays size={17} className="text-ink-500" />
                My bookings
              </Link>
            ) : null}
            {user?.role === 'ORGANIZER' ? (
              <Link
                to="/organizer"
                onClick={closeMenu}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-medium text-ink-800 hover:bg-surface-soft"
              >
                <LayoutDashboard size={17} className="text-ink-500" />
                Organizer dashboard
              </Link>
            ) : null}
            {user?.role === 'ADMIN' ? (
              <Link
                to="/admin"
                onClick={closeMenu}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-medium text-ink-800 hover:bg-surface-soft"
              >
                <LayoutDashboard size={17} className="text-ink-500" />
                Admin dashboard
              </Link>
            ) : null}
            {user?.role === 'ORGANIZER' || user?.role === 'ADMIN' ? (
              <Link
                to="/organizer/tickets"
                onClick={closeMenu}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-[14px] font-medium text-ink-800 hover:bg-surface-soft"
              >
                <ScanLine size={17} className="text-ink-500" />
                Door desk
              </Link>
            ) : null}

            <div className="flex items-center gap-3 border-t border-line pt-4">
              {user ? (
                <>
                  <Link
                    to="/account"
                    onClick={closeMenu}
                    className={buttonStyles({ size: 'sm', className: 'flex-1' })}
                  >
                    My account
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className={buttonStyles({ variant: 'secondary', size: 'sm' })}
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={closeMenu}
                    className={buttonStyles({
                      variant: 'secondary',
                      size: 'sm',
                      className: 'flex-1',
                    })}
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/register"
                    onClick={closeMenu}
                    className={buttonStyles({ size: 'sm', className: 'flex-1' })}
                  >
                    Create account
                  </Link>
                </>
              )}
            </div>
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
