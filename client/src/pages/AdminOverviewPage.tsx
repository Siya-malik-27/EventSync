import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarClock,
  CreditCard,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type { AdminOverview } from '@eventsync/shared';
import { PaperNotice } from '../components/paper/PaperNotice';
import { PaperStat } from '../components/paper/PaperStat';
import { buttonStyles } from '../components/ui/button-styles';
import { AdminLayout } from '../features/admin/AdminLayout';
import { getAdminOverview } from '../features/admin/admin-api';
import { AuditTrail } from '../features/audit/AuditTrail';
import { formatMoney, formatUpdatedAt } from '../features/events/event-format';
import { ApiError } from '../lib/api';

function OverviewSkeleton() {
  return (
    <div className="animate-pulse space-y-10" aria-hidden="true">
      <div className="grid grid-cols-2 gap-px border border-ink-950/15 bg-ink-950/10 sm:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="h-28 bg-paper-100" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-72 border border-ink-950/10 bg-ink-950/5" />
        <div className="h-72 border border-ink-950/10 bg-ink-950/5" />
      </div>
    </div>
  );
}

function BreakdownRow({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-ink-950/10 py-2.5 last:border-0">
      <dt className="text-[11px] text-ink-950/60">{label}</dt>
      <dd className="font-mono text-[11px] font-semibold text-ink-950">{value}</dd>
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
      title={
        <>
          The whole platform,
          <br />
          <span className="italic text-coral-600">one honest view.</span>
        </>
      }
      description="Every figure is aggregated from PostgreSQL in real time. Privileged actions are appended to the audit trail instead of silently changing records."
      actions={
        <Link
          to="/admin/payment-reviews"
          className={buttonStyles({ variant: 'paper', size: 'sm' })}
        >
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
            className="mt-3 inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] underline decoration-coral-500 underline-offset-4"
          >
            <RefreshCw size={11} />
            Try again
          </button>
        </PaperNotice>
      ) : overview ? (
        <div className="space-y-12">
          <section aria-labelledby="admin-totals">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2
                id="admin-totals"
                className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
              >
                Platform totals
              </h2>
              <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/35">
                Generated {formatUpdatedAt(overview.generatedAt)}
              </p>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-px border border-ink-950/15 bg-ink-950/10 sm:grid-cols-4">
              <PaperStat
                label="Captured revenue"
                value={formatMoney(overview.payments.capturedMinor, overview.currency)}
                hint={`${overview.payments.capturedCount} captured payments`}
                accent
              />
              <PaperStat
                label="Open payment reviews"
                value={overview.reviews.open}
                hint={`${formatMoney(
                  overview.payments.refundRequiredMinor,
                  overview.currency,
                )} awaiting resolution`}
                accent={overview.reviews.open > 0}
              />
              <PaperStat
                label="Confirmed bookings"
                value={overview.bookings.confirmed}
                hint={`${overview.bookings.total} bookings in total`}
              />
              <PaperStat
                label="Tickets redeemed"
                value={`${overview.tickets.redeemed} / ${overview.tickets.issued}`}
                hint={`${overview.tickets.valid} valid right now`}
              />
            </div>

            {overview.reviews.open > 0 ? (
              <PaperNotice tone="warning" className="mt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p>
                    {overview.reviews.open}{' '}
                    {overview.reviews.open === 1 ? 'payment needs' : 'payments need'} a
                    provider-verified resolution. Refunds close only after the provider reports
                    them processed.
                  </p>
                  <Link
                    to="/admin/payment-reviews"
                    className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] underline decoration-coral-500 underline-offset-4"
                  >
                    Open queue
                    <ArrowUpRight size={11} />
                  </Link>
                </div>
              </PaperNotice>
            ) : null}
          </section>

          <div className="grid gap-10 lg:grid-cols-2">
            <section aria-labelledby="platform-breakdown">
              <div className="flex items-end justify-between gap-3 border-b border-ink-950/15 pb-3">
                <h2
                  id="platform-breakdown"
                  className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
                >
                  People &amp; rooms
                </h2>
                <Link
                  to="/admin/users"
                  className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/45 transition-colors hover:text-coral-600"
                >
                  Manage users
                </Link>
              </div>

              <div className="mt-4 grid gap-6 sm:grid-cols-2">
                <div>
                  <p className="inline-flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/40">
                    <Users size={11} />
                    Accounts
                  </p>
                  <dl className="mt-2">
                    <BreakdownRow label="Customers" value={overview.users.customers} />
                    <BreakdownRow label="Organizers" value={overview.users.organizers} />
                    <BreakdownRow label="Admins" value={overview.users.admins} />
                    <BreakdownRow label="Total" value={overview.users.total} />
                  </dl>
                </div>

                <div>
                  <p className="inline-flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/40">
                    <CalendarClock size={11} />
                    Events
                  </p>
                  <dl className="mt-2">
                    <BreakdownRow label="Published" value={overview.events.published} />
                    <BreakdownRow label="Unpublished" value={overview.events.unpublished} />
                    <BreakdownRow label="Drafts" value={overview.events.draft} />
                    <BreakdownRow label="Archived" value={overview.events.archived} />
                    <BreakdownRow label="Upcoming" value={overview.events.upcoming} />
                  </dl>
                </div>
              </div>
            </section>

            <section aria-labelledby="operations">
              <div className="flex items-end justify-between gap-3 border-b border-ink-950/15 pb-3">
                <h2
                  id="operations"
                  className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
                >
                  Operations queue
                </h2>
                <Link
                  to="/admin/bookings?status=PENDING_PAYMENT"
                  className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/45 transition-colors hover:text-coral-600"
                >
                  Pending checkouts
                </Link>
              </div>

              <div className="mt-4 grid gap-6 sm:grid-cols-2">
                <div>
                  <p className="inline-flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/40">
                    <CalendarClock size={11} />
                    Bookings
                  </p>
                  <dl className="mt-2">
                    <BreakdownRow label="Awaiting payment" value={overview.bookings.pendingPayment} />
                    <BreakdownRow label="Payment review" value={overview.bookings.paymentReview} />
                    <BreakdownRow label="Cancelled" value={overview.bookings.cancelled} />
                    <BreakdownRow label="Expired" value={overview.bookings.expired} />
                  </dl>
                </div>

                <div>
                  <p className="inline-flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/40">
                    <CreditCard size={11} />
                    Payment ledger
                  </p>
                  <dl className="mt-2">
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

          <section aria-labelledby="recent-audit">
            <div className="flex items-end justify-between gap-3 border-b border-ink-950/15 pb-3">
              <h2
                id="recent-audit"
                className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
              >
                Recent audit trail
              </h2>
              <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/35">
                Append-only · latest 8
              </p>
            </div>

            <div className="mt-5">
              <AuditTrail
                entries={overview.recentAudit}
                emptyLabel="No privileged actions recorded yet."
              />
            </div>
          </section>

          <section aria-labelledby="admin-shortcuts" className="border-t border-ink-950/15 pt-6">
            <h2
              id="admin-shortcuts"
              className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
            >
              Jump to
            </h2>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link to="/admin/users" className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}>
                Users
                <ArrowUpRight size={12} />
              </Link>
              <Link to="/admin/events" className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}>
                Events
                <ArrowUpRight size={12} />
              </Link>
              <Link to="/admin/bookings" className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}>
                Bookings
                <ArrowUpRight size={12} />
              </Link>
              <Link
                to="/admin/payment-reviews"
                className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}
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
