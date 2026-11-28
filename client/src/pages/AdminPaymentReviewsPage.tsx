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
      eyebrow="Payment reviews"
      title="Refunds close only when verified."
      description="A payment enters review when the provider captured money that could not be safely confirmed. Recheck the provider, initiate a refund only if captured, then verify the provider refund before closing."
      actions={
        <Link to="/admin/bookings" className={buttonStyles({ variant: 'secondary', size: 'sm' })}>
          Booking ledger
          <ArrowUpRight size={12} />
        </Link>
      }
    >
      <PaperNotice tone="info" className="mb-5">
        There is intentionally no “mark refunded” button. Every closure is based on a fresh provider
        response and is written to the audit trail.
      </PaperNotice>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex gap-1 rounded-xl border border-line bg-surface p-1"
          aria-label="Filter payment reviews"
        >
          {stateTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              aria-pressed={state === tab.value}
              onClick={() => chooseState(tab.value)}
              className={cn(
                'h-8 rounded-lg px-3.5 text-[11px] font-semibold transition-colors',
                state === tab.value
                  ? 'bg-action text-on-action'
                  : 'text-ink-500 hover:bg-surface-soft hover:text-ink-900',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <p className="text-[10px] text-ink-400">
          Showing {rangeStart}–{rangeEnd} of {total}
        </p>
      </div>

      {error ? (
        <PaperNotice tone="error" className="mt-4">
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
      ) : loading ? (
        <div className="mt-4 space-y-2" aria-hidden="true">
          {[0, 1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-24 animate-pulse rounded-xl border border-line bg-surface-soft"
            />
          ))}
        </div>
      ) : reviews.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
          {state === 'OPEN' ? (
            <>
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success-100 text-success-600">
                <CheckCircle2 size={22} />
              </span>
              <p className="mt-3 font-display text-[24px] font-bold tracking-[-0.03em] text-ink-950">
                Queue is clear.
              </p>
              <p className="mt-2 text-[12px] text-ink-500">
                No captured payment is waiting for a provider-verified resolution.
              </p>
            </>
          ) : (
            <>
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-surface-soft text-ink-400">
                <ShieldAlert size={22} />
              </span>
              <p className="mt-3 font-display text-[24px] font-bold tracking-[-0.03em] text-ink-950">
                No reviews in this view.
              </p>
              <p className="mt-2 text-[12px] text-ink-500">
                Switch the filter to see the other review states.
              </p>
            </>
          )}
        </div>
      ) : (
        <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)]">
          <div className="divide-y divide-line">
            {reviews.map((review) => {
              const open = !review.payment.reviewResolvedAt;

              return (
                <article
                  key={review.payment.id}
                  className={cn(
                    'grid gap-4 px-5 py-4 transition-colors hover:bg-surface-soft/40 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center',
                    open ? '' : 'opacity-75',
                  )}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <PaymentStatusBadge status={review.payment.status} />
                      <BookingStatusBadge status={review.booking.status} variant="paper" />
                    </div>
                    <p className="tabular mt-2 font-display text-[20px] font-extrabold leading-none tracking-[-0.03em] text-ink-950">
                      {formatMoney(review.payment.amountMinor, review.payment.currency)}
                    </p>
                    <p className="mt-1.5 text-[9px] text-ink-400">
                      {review.booking.reference} · {review.booking.seatCount}{' '}
                      {review.booking.seatCount === 1 ? 'seat' : 'seats'} ·{' '}
                      {formatDateTime(review.booking.createdAt)}
                    </p>
                  </div>

                  <div>
                    <p className="text-[11px] font-medium text-ink-800">{review.customer.name}</p>
                    <p className="mt-0.5 text-[10px] text-ink-400">{review.customer.email}</p>
                  </div>

                  <div>
                    <p className="max-w-60 truncate text-[11px] text-ink-700">
                      {review.event.title}
                    </p>
                    <p className="mt-0.5 text-[9px] text-ink-400">
                      {review.event.organizerName} · {formatDateTime(review.event.startsAt)}
                    </p>
                    {review.payment.reviewResolvedAt ? (
                      <p className="mt-1 text-[9px] text-ink-400">
                        Resolved {formatDateTime(review.payment.reviewResolvedAt)}
                      </p>
                    ) : null}
                  </div>

                  <Link
                    to={`/admin/payment-reviews/${review.payment.id}`}
                    className={buttonStyles({
                      variant: open ? 'primary' : 'secondary',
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
        </div>
      )}

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4">
        <button
          type="button"
          onClick={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))}
          disabled={offset === 0 || loading}
          className={buttonStyles({ variant: 'secondary', size: 'sm' })}
        >
          Previous
        </button>
        <p className="text-[10px] text-ink-400">
          Page {Math.floor(offset / PAGE_SIZE) + 1} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}
        </p>
        <button
          type="button"
          onClick={() => setOffset((current) => current + PAGE_SIZE)}
          disabled={offset + PAGE_SIZE >= total || loading}
          className={buttonStyles({ variant: 'secondary', size: 'sm' })}
        >
          Next
        </button>
      </div>
    </AdminLayout>
  );
}
