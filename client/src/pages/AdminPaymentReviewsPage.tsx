import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react';
import type { AdminPaymentReviewSummary } from '@eventsync/shared';
import { PaperNotice } from '../components/paper/PaperNotice';
import { buttonStyles } from '../components/ui/button-styles';
import { AdminLayout } from '../features/admin/AdminLayout';
import { listPaymentReviews } from '../features/admin/admin-api';
import { BookingStatusBadge } from '../features/bookings/BookingStatusBadge';
import { formatDateTime, formatMoney } from '../features/events/event-format';
import { PaymentStatusBadge } from '../features/payments/PaymentStatusBadge';
import { ApiError } from '../lib/api';
import { cn } from '../lib/cn';

type ReviewState = 'OPEN' | 'RESOLVED' | 'ALL';

const PAGE_SIZE = 25;

const stateTabs: Array<{ value: ReviewState; label: string }> = [
  { value: 'OPEN', label: 'Open' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'ALL', label: 'All' },
];

export function AdminPaymentReviewsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const stateParam = searchParams.get('state');
  const state: ReviewState =
    stateParam === 'RESOLVED' || stateParam === 'ALL' ? stateParam : 'OPEN';
  const [offset, setOffset] = useState(0);
  const [reviews, setReviews] = useState<AdminPaymentReviewSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const response = await listPaymentReviews({
          state,
          limit: PAGE_SIZE,
          offset,
        });

        if (!active) return;
        setReviews(response.reviews);
        setTotal(response.total);
      } catch (caught) {
        if (active) {
          setError(
            caught instanceof ApiError
              ? caught.message
              : 'Could not load the payment-review queue.',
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
  }, [state, offset, reloadKey]);

  function chooseState(next: ReviewState) {
    const params = new URLSearchParams(searchParams);
    params.set('state', next);
    setSearchParams(params, { replace: true });
    setOffset(0);
  }

  const rangeStart = total === 0 ? 0 : offset + 1;
  const rangeEnd = Math.min(offset + reviews.length, total);

  return (
    <AdminLayout
      title={
        <>
          Refunds close
          <br />
          <span className="italic text-coral-600">only when verified.</span>
        </>
      }
      description="A payment enters review when the provider captured money that could not be safely confirmed. Recheck the provider, initiate a refund only if captured, then verify the provider refund before closing."
      actions={
        <Link to="/admin/bookings" className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}>
          Booking ledger
          <ArrowUpRight size={12} />
        </Link>
      }
    >
      <PaperNotice tone="info" className="mb-6">
        There is intentionally no “mark refunded” button. Every closure is based on a fresh
        provider response and is written to the audit trail.
      </PaperNotice>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-950/15 pb-3">
        <div className="flex flex-wrap gap-1" aria-label="Filter payment reviews">
          {stateTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              aria-pressed={state === tab.value}
              onClick={() => chooseState(tab.value)}
              className={cn(
                'h-9 border px-4 font-mono text-[8px] font-semibold uppercase tracking-[0.14em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral-500',
                state === tab.value
                  ? 'border-ink-950 bg-ink-950 text-ivory-100'
                  : 'border-ink-950/20 text-ink-950/55 hover:border-coral-500 hover:text-coral-600',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/35">
          Showing {rangeStart}–{rangeEnd} of {total}
        </p>
      </div>

      {error ? (
        <PaperNotice tone="error" className="mt-6">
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
      ) : loading ? (
        <div className="mt-5 space-y-2" aria-hidden="true">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="h-24 animate-pulse bg-ink-950/5" />
          ))}
        </div>
      ) : reviews.length === 0 ? (
        <div className="mt-6 border border-dashed border-ink-950/20 px-6 py-14 text-center">
          {state === 'OPEN' ? (
            <>
              <CheckCircle2 size={22} className="mx-auto text-coral-500" />
              <p className="mt-3 font-display text-3xl tracking-[-0.03em]">Queue is clear.</p>
              <p className="mt-3 text-[13px] text-ink-950/55">
                No captured payment is waiting for a provider-verified resolution.
              </p>
            </>
          ) : (
            <>
              <ShieldAlert size={22} className="mx-auto text-ink-950/30" />
              <p className="mt-3 font-display text-3xl tracking-[-0.03em]">
                No reviews in this view.
              </p>
              <p className="mt-3 text-[13px] text-ink-950/55">
                Switch the filter to see the other review states.
              </p>
            </>
          )}
        </div>
      ) : (
        <div className="mt-5 divide-y divide-ink-950/10">
          {reviews.map((review) => {
            const open = !review.payment.reviewResolvedAt;

            return (
              <article
                key={review.payment.id}
                className={cn(
                  'grid gap-4 py-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center',
                  open ? '' : 'opacity-80',
                )}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <PaymentStatusBadge status={review.payment.status} />
                    <BookingStatusBadge status={review.booking.status} variant="paper" />
                  </div>
                  <p className="mt-2 font-display text-2xl leading-none tracking-[-0.02em]">
                    {formatMoney(review.payment.amountMinor, review.payment.currency)}
                  </p>
                  <p className="mt-1.5 font-mono text-[8px] uppercase tracking-[0.1em] text-ink-950/40">
                    {review.booking.reference} · {review.booking.seatCount}{' '}
                    {review.booking.seatCount === 1 ? 'seat' : 'seats'} ·{' '}
                    {formatDateTime(review.booking.createdAt)}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] text-ink-950/70">{review.customer.name}</p>
                  <p className="mt-0.5 text-[10px] text-ink-950/40">{review.customer.email}</p>
                </div>

                <div>
                  <p className="max-w-60 truncate text-[11px] text-ink-950/70">
                    {review.event.title}
                  </p>
                  <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.08em] text-ink-950/40">
                    {review.event.organizerName} · {formatDateTime(review.event.startsAt)}
                  </p>
                  {review.payment.reviewResolvedAt ? (
                    <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.08em] text-ink-950/35">
                      Resolved {formatDateTime(review.payment.reviewResolvedAt)}
                    </p>
                  ) : null}
                </div>

                <Link
                  to={`/admin/payment-reviews/${review.payment.id}`}
                  className={buttonStyles({
                    variant: open ? 'paper' : 'paperOutline',
                    size: 'sm',
                  })}
                  aria-label={`Open payment review for booking ${review.booking.reference}`}
                >
                  {open ? 'Resolve' : 'View'}
                  <ArrowUpRight size={12} />
                </Link>
              </article>
            );
          })}
        </div>
      )}

      <div className="mt-6 flex items-center justify-between gap-3 border-t border-ink-950/15 pt-4">
        <button
          type="button"
          onClick={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))}
          disabled={offset === 0 || loading}
          className="h-9 border border-ink-950/25 px-4 font-mono text-[8px] font-semibold uppercase tracking-[0.14em] text-ink-950 transition-colors hover:border-coral-500 hover:text-coral-600 disabled:cursor-not-allowed disabled:opacity-35"
        >
          Previous
        </button>
        <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/35">
          Page {Math.floor(offset / PAGE_SIZE) + 1} of{' '}
          {Math.max(1, Math.ceil(total / PAGE_SIZE))}
        </p>
        <button
          type="button"
          onClick={() => setOffset((current) => current + PAGE_SIZE)}
          disabled={offset + PAGE_SIZE >= total || loading}
          className="h-9 border border-ink-950/25 px-4 font-mono text-[8px] font-semibold uppercase tracking-[0.14em] text-ink-950 transition-colors hover:border-coral-500 hover:text-coral-600 disabled:cursor-not-allowed disabled:opacity-35"
        >
          Next
        </button>
      </div>
    </AdminLayout>
  );
}
