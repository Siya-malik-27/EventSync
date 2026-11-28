import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Banknote,
  CalendarClock,
  CalendarDays,
  CreditCard,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  Ticket,
  Users,
} from 'lucide-react';
import type { AdminOverview } from '@eventsync/shared';
import { PaperNotice } from '../components/paper/PaperNotice';
import { buttonStyles } from '../components/ui/button-styles';
import { AdminLayout } from '../features/admin/AdminLayout';
import { getAdminOverview } from '../features/admin/admin-api';
import { AuditTrail } from '../features/audit/AuditTrail';
import { formatMoney, formatUpdatedAt } from '../features/events/event-format';
import { ApiError } from '../lib/api';
import { cn } from '../lib/cn';

function OverviewSkeleton() {
  return (
    <div className="animate-pulse space-y-5" aria-hidden="true">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="h-[118px] rounded-2xl border border-line bg-surface-soft" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-72 rounded-2xl border border-line bg-surface-soft" />
        <div className="h-72 rounded-2xl border border-line bg-surface-soft" />
      </div>
    </div>
  );
}

function MetricCard({
  label,
  value,
  hint,
  icon,
  accent = false,
}: {
  label: string;
  value: ReactNode;
  hint: ReactNode;
  icon: ReactNode;
  accent?: boolean;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border p-5',
        accent
          ? 'border-action bg-action text-on-action shadow-[var(--shadow-card)]'
          : 'border-line bg-surface shadow-[var(--shadow-card)]',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p
          className={cn(
            'text-[11px] font-medium',
            accent ? 'text-on-action/60' : 'text-ink-500',
          )}
        >
          {label}
        </p>
        <span
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
            accent ? 'bg-on-action/10 text-on-action' : 'bg-accent-wash-soft text-action-hover',
          )}
        >
          {icon}
        </span>
      </div>
      <p
        className={cn(
          'tabular mt-3 font-display text-[28px] font-extrabold leading-none tracking-[-0.04em]',
          accent ? 'text-on-action' : 'text-ink-950',
        )}
      >
        {value}
      </p>
      <p className={cn('mt-2 text-[10px]', accent ? 'text-on-action/50' : 'text-ink-400')}>
        {hint}
      </p>
    </div>
  );
}

function BreakdownRow({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line py-2.5 last:border-0">
      <dt className="text-[11px] text-ink-500">{label}</dt>
      <dd className="tabular text-[11px] font-semibold text-ink-900">{value}</dd>
    </div>
  );
}

export function AdminOverviewPage() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const response = await getAdminOverview();
        if (active) setOverview(response);
      } catch (caught) {
        if (active) {
          setError(
            caught instanceof ApiError
              ? caught.message
              : 'Could not load the admin overview right now.',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [reloadKey]);

  return (
    <AdminLayout
      eyebrow="Platform overview"
      title="The whole platform, one honest view."
      description="Every figure is aggregated from PostgreSQL in real time. Privileged actions are appended to the audit trail instead of silently changing records."
      actions={
        <Link to="/admin/payment-reviews" className={buttonStyles({ size: 'sm' })}>
          <ShieldAlert size={13} />
          Payment reviews
        </Link>
      }
    >
      {loading ? (
        <OverviewSkeleton />
      ) : error ? (
        <PaperNotice tone="error">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="mt-3 inline-flex items-center gap-2 text-[11px] font-semibold underline underline-offset-4"
          >
            <RefreshCw size={11} />
            Try again
          </button>
        </PaperNotice>
      ) : overview ? (
        <div className="space-y-5">
          <section aria-labelledby="admin-totals">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="admin-totals" className="text-[12px] font-semibold text-ink-700">
                Platform totals
              </h2>
              <p className="text-[10px] text-ink-400">
                Generated {formatUpdatedAt(overview.generatedAt)}
              </p>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Captured revenue"
                value={formatMoney(overview.payments.capturedMinor, overview.currency)}
                hint={`${overview.payments.capturedCount} captured payments`}
                icon={<Banknote size={16} />}
                accent
              />
              <MetricCard
                label="Open payment reviews"
                value={overview.reviews.open}
                hint={`${formatMoney(
                  overview.payments.refundRequiredMinor,
                  overview.currency,
                )} awaiting resolution`}
                icon={<ShieldAlert size={16} />}
              />
              <MetricCard
                label="Confirmed bookings"
                value={overview.bookings.confirmed}
                hint={`${overview.bookings.total} bookings in total`}
                icon={<Ticket size={16} />}
              />
              <MetricCard
                label="Tickets redeemed"
                value={`${overview.tickets.redeemed} / ${overview.tickets.issued}`}
                hint={`${overview.tickets.valid} valid right now`}
                icon={<ScanLine size={16} />}
              />
            </div>

            {overview.reviews.open > 0 ? (
              <PaperNotice tone="warning" className="mt-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p>
                    {overview.reviews.open}{' '}
                    {overview.reviews.open === 1 ? 'payment needs' : 'payments need'} a
                    provider-verified resolution. Refunds close only after the provider reports
                    them processed.
                  </p>
                  <Link
                    to="/admin/payment-reviews"
                    className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-semibold underline underline-offset-4"
                  >
                    Open queue
                    <ArrowUpRight size={11} />
                  </Link>
                </div>
              </PaperNotice>
            ) : null}
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section
              aria-labelledby="platform-breakdown"
              className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
                <h2
                  id="platform-breakdown"
                  className="font-display text-[18px] font-bold tracking-[-0.025em] text-ink-950"
                >
                  People &amp; rooms
                </h2>
                <Link
                  to="/admin/users"
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-action-hover transition-colors hover:text-accent-strong"
                >
                  Manage users
                  <ArrowUpRight size={11} />
                </Link>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-ink-500">
                    <Users size={11} className="text-accent-strong" />
                    Accounts
                  </p>
                  <dl className="mt-1">
                    <BreakdownRow label="Customers" value={overview.users.customers} />
                    <BreakdownRow label="Organizers" value={overview.users.organizers} />
                    <BreakdownRow label="Admins" value={overview.users.admins} />
                    <BreakdownRow label="Total" value={overview.users.total} />
                  </dl>
                </div>

                <div>
                  <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-ink-500">
                    <CalendarDays size={11} className="text-accent-strong" />
                    Events
                  </p>
                  <dl className="mt-1">
                    <BreakdownRow label="Published" value={overview.events.published} />
                    <BreakdownRow label="Unpublished" value={overview.events.unpublished} />
                    <BreakdownRow label="Drafts" value={overview.events.draft} />
                    <BreakdownRow label="Archived" value={overview.events.archived} />
                    <BreakdownRow label="Upcoming" value={overview.events.upcoming} />
                  </dl>
                </div>
              </div>
            </section>

            <section
              aria-labelledby="operations"
              className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
                <h2
                  id="operations"
                  className="font-display text-[18px] font-bold tracking-[-0.025em] text-ink-950"
                >
                  Operations queue
                </h2>
                <Link
                  to="/admin/bookings?status=PENDING_PAYMENT"
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-action-hover transition-colors hover:text-accent-strong"
                >
                  Pending checkouts
                  <ArrowUpRight size={11} />
                </Link>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-ink-500">
                    <CalendarClock size={11} className="text-accent-strong" />
                    Bookings
                  </p>
                  <dl className="mt-1">
                    <BreakdownRow label="Awaiting payment" value={overview.bookings.pendingPayment} />
                    <BreakdownRow label="Payment review" value={overview.bookings.paymentReview} />
                    <BreakdownRow label="Cancelled" value={overview.bookings.cancelled} />
                    <BreakdownRow label="Expired" value={overview.bookings.expired} />
                  </dl>
                </div>

                <div>
                  <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-ink-500">
                    <CreditCard size={11} className="text-accent-strong" />
                    Payment ledger
                  </p>
                  <dl className="mt-1">
                    <BreakdownRow
                      label="Refund required"
                      value={overview.payments.refundRequiredCount}
                    />
                    <BreakdownRow label="Refunded" value={overview.payments.refundedCount} />
                    <BreakdownRow
                      label="Refunded value"
                      value={formatMoney(overview.payments.refundedMinor, overview.currency)}
                    />
                    <BreakdownRow label="Void tickets" value={overview.tickets.void} />
                  </dl>
                </div>
              </div>
            </section>
          </div>

          <section
            aria-labelledby="recent-audit"
            className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
              <div>
                <h2
                  id="recent-audit"
                  className="font-display text-[18px] font-bold tracking-[-0.025em] text-ink-950"
                >
                  Recent audit trail
                </h2>
                <p className="mt-0.5 text-[11px] text-ink-500">
                  Append-only · latest {overview.recentAudit.length}
                </p>
              </div>
              <span className="rounded-full bg-surface-soft px-2.5 py-1 text-[10px] font-semibold text-ink-500">
                Immutable
              </span>
            </div>

            <div className="mt-4">
              <AuditTrail
                entries={overview.recentAudit}
                emptyLabel="No privileged actions recorded yet."
              />
            </div>
          </section>

          <section aria-labelledby="admin-shortcuts">
            <h2 id="admin-shortcuts" className="text-[11px] font-semibold text-ink-500">
              Jump to
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                to="/admin/users"
                className={buttonStyles({ variant: 'secondary', size: 'sm' })}
              >
                Users
                <ArrowUpRight size={12} />
              </Link>
              <Link
                to="/admin/events"
                className={buttonStyles({ variant: 'secondary', size: 'sm' })}
              >
                Events
                <ArrowUpRight size={12} />
              </Link>
              <Link
                to="/admin/bookings"
                className={buttonStyles({ variant: 'secondary', size: 'sm' })}
              >
                Bookings
                <ArrowUpRight size={12} />
              </Link>
              <Link
                to="/admin/payment-reviews"
                className={buttonStyles({ variant: 'secondary', size: 'sm' })}
              >
                Payment reviews
                <ArrowUpRight size={12} />
              </Link>
            </div>
          </section>
        </div>
      ) : null}
    </AdminLayout>
  );
}
