import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  CalendarPlus,
  LayoutDashboard,
  ScanLine,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../auth/useAuth';
import { buttonStyles } from '../../components/ui/button-styles';
import { cn } from '../../lib/cn';

const links = [
  { to: '/organizer', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/organizer/events', label: 'Events', icon: CalendarDays },
  { to: '/organizer/tickets', label: 'Door desk', icon: ScanLine },
];

type OrganizerLayoutProps = {
  eyebrow?: string;
  title: ReactNode;
  description?: string;
  actions?: ReactNode;
  backTo?: string | null;
  backLabel?: string;
  secondaryTo?: string;
  secondaryLabel?: string;
  children: ReactNode;
};

export function OrganizerLayout({
  eyebrow = 'Organizer desk',
  title,
  description,
  actions,
  backTo = '/organizer',
  backLabel = 'Organizer desk',
  secondaryTo = '/events',
  secondaryLabel = 'Customer view',
  children,
}: OrganizerLayoutProps) {
  const { user } = useAuth();
  const initials = user?.name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-[calc(100svh-72px)] bg-canvas">
      <div className="mx-auto max-w-[1480px] px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
        <div className="lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-8">
          <aside className="lg:sticky lg:top-[96px] lg:h-fit">
            <div className="rounded-2xl border border-line bg-surface p-3 shadow-[var(--shadow-card)]">
              <div className="flex items-center gap-3 px-2 py-2">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-action text-[12px] font-bold text-on-action">
                  {initials || 'OR'}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-ink-950">
                    {user?.name ?? 'Organizer'}
                  </p>
                  <p className="truncate text-[10px] text-ink-500">Organizer workspace</p>
                </div>
              </div>

              <nav
                className="no-scrollbar mt-2 flex gap-1 overflow-x-auto border-t border-line pt-2 lg:flex-col"
                aria-label="Organizer sections"
              >
                {links.map(({ to, label, icon: Icon, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      cn(
                        'flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-[12px] font-semibold transition-colors',
                        isActive
                          ? 'bg-action text-on-action'
                          : 'text-ink-600 hover:bg-surface-soft hover:text-ink-950',
                      )
                    }
                  >
                    <Icon size={15} aria-hidden="true" />
                    {label}
                  </NavLink>
                ))}
                <Link
                  to="/events"
                  className="flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-[12px] font-semibold text-ink-600 transition-colors hover:bg-surface-soft hover:text-ink-950 lg:hidden"
                >
                  <ArrowUpRight size={15} aria-hidden="true" />
                  Customer view
                </Link>
              </nav>

              <div className="mt-2 border-t border-line pt-2">
                <Link
                  to="/organizer/events/new"
                  className={buttonStyles({ size: 'sm', className: 'w-full' })}
                >
                  <CalendarPlus size={14} />
                  Create event
                </Link>
              </div>

              <Link
                to="/events"
                className="mt-1 hidden items-center gap-2 rounded-xl px-3 py-2.5 text-[12px] font-semibold text-ink-500 transition-colors hover:bg-surface-soft hover:text-ink-950 lg:flex"
              >
                <ArrowUpRight size={14} />
                Customer view
              </Link>
            </div>

            <div className="mt-4 hidden rounded-2xl bg-night p-5 text-white lg:block">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-glow-strong">
                <ShieldCheck size={15} />
              </span>
              <p className="mt-3 font-display text-[15px] font-bold leading-snug">
                Your numbers, live
              </p>
              <p className="mt-1.5 text-[11px] leading-5 text-white/55">
                Revenue, bookings, and door activity update as they happen across every event you
                run.
              </p>
            </div>
          </aside>

          <div className="mt-5 min-w-0 lg:mt-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {backTo ? (
                <Link
                  to={backTo}
                  className="inline-flex items-center gap-2 text-[11px] font-medium text-ink-500 transition-colors hover:text-action-hover"
                >
                  <ArrowLeft size={13} />
                  {backLabel}
                </Link>
              ) : (
                <p className="inline-flex items-center gap-2 text-[11px] font-medium text-ink-500">
                  <ShieldCheck size={13} className="text-accent-strong" />
                  Organizer workspace
                </p>
              )}
              <Link
                to={secondaryTo}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-500 transition-colors hover:text-action-hover"
              >
                {secondaryLabel}
                <ArrowUpRight size={12} />
              </Link>
            </div>

            <div className="mt-4 flex flex-col gap-5 border-b border-line pb-6 md:flex-row md:items-end md:justify-between">
              <div className="min-w-0">
                <p className="eyebrow">{eyebrow}</p>
                <h1 className="mt-2 max-w-3xl font-display text-[clamp(1.9rem,3.6vw,2.9rem)] font-extrabold leading-[1.04] tracking-[-0.045em] text-ink-950">
                  {title}
                </h1>
                {description ? (
                  <p className="mt-2.5 max-w-2xl text-[12px] leading-6 text-ink-500">
                    {description}
                  </p>
                ) : null}
              </div>
              {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
            </div>

            <div className="mt-6">{children}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
