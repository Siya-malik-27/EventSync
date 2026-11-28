import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarDays,
  LayoutDashboard,
  LogOut,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Ticket,
  UserRound,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { buttonStyles } from '../components/ui/button-styles';
import { useAuth } from '../features/auth/useAuth';

const roleLabels: Record<string, string> = {
  CUSTOMER: 'Customer',
  ORGANIZER: 'Organizer',
  ADMIN: 'Admin',
};

export function AccountPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [isSigningOut, setIsSigningOut] = useState(false);

  if (!user) return null;

  const firstName = user.name.split(' ')[0];
  const initials = user.name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const memberSince = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(user.createdAt));
  const isStaff = user.role === 'ORGANIZER' || user.role === 'ADMIN';

  const shortcuts = [
    {
      icon: Ticket,
      title: 'My bookings',
      body: 'Tickets, seat details, and payment status.',
      to: '/bookings',
    },
    {
      icon: CalendarDays,
      title: 'Discover events',
      body: 'Browse live listings by city, category, and date.',
      to: '/events',
    },
    ...(isStaff
      ? [
          {
            icon: LayoutDashboard,
            title: user.role === 'ADMIN' ? 'Admin console' : 'Organizer dashboard',
            body:
              user.role === 'ADMIN'
                ? 'Users, events, payments, and moderation.'
                : 'Your events, analytics, and seat editor.',
            to: user.role === 'ADMIN' ? '/admin' : '/organizer',
          },
          {
            icon: ScanLine,
            title: 'Door desk',
            body: 'Verify and redeem entry codes at the venue.',
            to: '/organizer/tickets',
          },
        ]
      : []),
  ];

  async function handleLogout() {
    setIsSigningOut(true);
    navigate('/');
    try {
      await logout();
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <div className="bg-canvas">
      <section className="border-b border-line bg-surface">
        <div className="mx-auto max-w-7xl px-5 pb-8 pt-10 sm:px-8 sm:pb-10 sm:pt-14">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="eyebrow">Your account</p>
              <h1 className="mt-2 font-display text-[38px] font-extrabold leading-[1] tracking-[-0.05em] text-ink-950 sm:text-[54px]">
                Good to see you, {firstName}.
              </h1>
              <p className="mt-3 max-w-xl text-[13px] leading-6 text-ink-600">
                Everything tied to your EventSync account: bookings, entry passes, and the details
                organizers use to reach you.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link to="/bookings" className={buttonStyles({ size: 'sm' })}>
                My bookings
                <ArrowUpRight size={13} />
              </Link>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleLogout()}
                disabled={isSigningOut}
              >
                <LogOut size={14} />
                {isSigningOut ? 'Signing out…' : 'Sign out'}
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="relative overflow-hidden rounded-3xl bg-night p-6 text-white shadow-[var(--shadow-float)] sm:p-8">
            <div
              className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-volt/20 blur-3xl"
              aria-hidden="true"
            />
            <div className="relative">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-volt font-display text-[18px] font-extrabold text-night">
                    {initials}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium text-white/50">EventSync member</p>
                    <p className="mt-0.5 truncate font-display text-[24px] font-extrabold leading-tight tracking-[-0.03em]">
                      {user.name}
                    </p>
                    <p className="mt-1 truncate text-[11px] text-white/60">{user.email}</p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-white/20 px-2.5 py-1 text-[10px] font-semibold text-white/80">
                  {roleLabels[user.role] ?? user.role}
                </span>
              </div>

              <div className="mt-7 grid gap-x-6 gap-y-5 border-t border-white/15 pt-6 sm:grid-cols-2">
                <div>
                  <p className="text-[10px] font-medium text-white/45">Member since</p>
                  <p className="mt-1 text-[13px] font-semibold">{memberSince}</p>
                </div>
                <div>
                  <p className="text-[10px] font-medium text-white/45">Account status</p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-[13px] font-semibold">
                    <span className="h-1.5 w-1.5 rounded-full bg-volt" aria-hidden="true" />
                    Active
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-[10px] font-medium text-white/45">Email on file</p>
                  <p className="mt-1 break-all text-[13px] font-semibold">{user.email}</p>
                </div>
              </div>

              <div className="mt-7 flex items-start gap-2.5 rounded-xl bg-white/[0.07] px-4 py-3">
                <ShieldCheck size={15} className="mt-0.5 shrink-0 text-glow-strong" />
                <p className="text-[11px] leading-5 text-white/65">
                  Your session is protected with secure cookies and expires automatically. Your
                  password is never stored in the browser.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-5">
            <div className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold text-ink-500">Shortcuts</p>
                  <p className="mt-1 font-display text-[20px] font-bold tracking-[-0.025em] text-ink-950">
                    Where to next?
                  </p>
                </div>
                <Sparkles size={18} className="text-accent-strong" aria-hidden="true" />
              </div>

              <div className="mt-4 divide-y divide-line border-t border-line">
                {shortcuts.map(({ icon: Icon, title, body, to }) => (
                  <Link
                    key={to}
                    to={to}
                    className="group flex items-center gap-3.5 py-3.5 transition-colors hover:text-action-hover"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-wash-soft text-action-hover transition-colors group-hover:bg-action group-hover:text-on-action">
                      <Icon size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold text-ink-900 group-hover:text-action-hover">
                        {title}
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-4 text-ink-500">
                        {body}
                      </span>
                    </span>
                    <ArrowUpRight
                      size={15}
                      className="shrink-0 text-ink-300 transition-colors group-hover:text-action-hover"
                    />
                  </Link>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <p className="inline-flex items-center gap-2 text-[11px] font-semibold text-ink-500">
                <UserRound size={14} className="text-accent-strong" />
                Profile details
              </p>
              <dl className="mt-4 space-y-3 text-[12px]">
                <div className="flex items-center justify-between gap-4 border-b border-line pb-3">
                  <dt className="text-ink-500">Full name</dt>
                  <dd className="text-right font-semibold text-ink-900">{user.name}</dd>
                </div>
                <div className="flex items-center justify-between gap-4 border-b border-line pb-3">
                  <dt className="text-ink-500">Account type</dt>
                  <dd className="text-right font-semibold text-ink-900">
                    {roleLabels[user.role] ?? user.role}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-ink-500">Member since</dt>
                  <dd className="text-right font-semibold text-ink-900">{memberSince}</dd>
                </div>
              </dl>
              <p className="mt-4 text-[10px] leading-4 text-ink-400">
                Need to change your name or email? Contact EventSync support from the address on
                file so we can verify the request.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
