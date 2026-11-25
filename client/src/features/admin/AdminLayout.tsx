import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ArrowUpRight, ScanLine, ShieldCheck } from 'lucide-react';
import { cn } from '../../lib/cn';

const adminLinks = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/users', label: 'Users' },
  { to: '/admin/events', label: 'Events' },
  { to: '/admin/bookings', label: 'Bookings' },
  { to: '/admin/payment-reviews', label: 'Payment reviews' },
];

export function AdminLayout({
  title,
  description,
  actions,
  children,
}: {
  title: ReactNode;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="paper-noise min-h-[calc(100svh-5rem)] bg-paper-100 text-ink-950">
      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <p className="inline-flex items-center gap-2 font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-ink-950/55">
            <ShieldCheck size={13} className="text-coral-600" aria-hidden="true" />
            Admin control
          </p>
          <div className="flex items-center gap-5">
            <Link
              to="/organizer/tickets"
              className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-950/55 transition-colors hover:text-coral-600 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-coral-500"
            >
              <ScanLine size={12} />
              Door desk
            </Link>
            <Link
              to="/events"
              className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-950/55 transition-colors hover:text-coral-600 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-coral-500"
            >
              Customer view
              <ArrowUpRight size={11} />
            </Link>
          </div>
        </div>

        <nav
          className="-mx-1 flex gap-1 overflow-x-auto border-b border-ink-950/15 pb-px"
          aria-label="Admin sections"
        >
          {adminLinks.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                cn(
                  'shrink-0 border-b-2 px-3 py-3 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral-500',
                  isActive
                    ? 'border-coral-500 text-ink-950'
                    : 'border-transparent text-ink-950/45 hover:text-ink-950/75',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex flex-col gap-6 border-b border-ink-950/15 py-8 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="max-w-3xl font-display text-5xl leading-[0.94] tracking-[-0.04em] text-ink-950 sm:text-6xl">
              {title}
            </h1>
            {description ? (
              <p className="mt-4 max-w-2xl text-[13px] leading-6 text-ink-950/60">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
        </div>

        <div className="mt-10">{children}</div>
      </div>
    </div>
  );
}
