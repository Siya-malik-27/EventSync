import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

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
  return (
    <div className="paper-noise min-h-[calc(100svh-5rem)] bg-paper-100 text-ink-950">
      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="mb-8 flex items-center justify-between gap-4">
          {backTo ? (
            <Link
              to={backTo}
              className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.18em] text-ink-950/55 transition-colors hover:text-coral-600 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-coral-500"
            >
              <ArrowLeft size={12} />
              {backLabel}
            </Link>
          ) : (
            <span />
          )}
          <Link
            to={secondaryTo}
            className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-950/55 transition-colors hover:text-coral-600 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-coral-500"
          >
            {secondaryLabel}
          </Link>
        </div>

        <div className="flex flex-col gap-6 border-b border-ink-950/15 pb-8 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.22em] text-coral-600">
              {eyebrow}
            </p>
            <h1 className="mt-3 max-w-3xl font-display text-5xl leading-[0.94] tracking-[-0.04em] text-ink-950 sm:text-6xl">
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
