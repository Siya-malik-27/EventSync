import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  CreditCard,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { AdminPaymentReviewDetail } from '@eventsync/shared';
import { PaperNotice } from '../components/paper/PaperNotice';
import { buttonStyles } from '../components/ui/button-styles';
import { AdminLayout } from '../features/admin/AdminLayout';
import {
  getPaymentReview,
  initiateReviewRefund,
  recheckPaymentReview,
  verifyReviewRefund,
} from '../features/admin/admin-api';
import { AuditTrail } from '../features/audit/AuditTrail';
import { BookingStatusBadge } from '../features/bookings/BookingStatusBadge';
import { paymentStatusLabels } from '../features/bookings/booking-format';
import { formatDateTime, formatMoney } from '../features/events/event-format';
import { PaymentStatusBadge } from '../features/payments/PaymentStatusBadge';
import { TicketStatusBadge } from '../features/tickets/TicketStatusBadge';
import { ApiError } from '../lib/api';

type ActionKind = 'recheck' | 'refund' | 'verify';

const providerStatusLabels: Record<string, string> = {
  created: 'Order created, not paid',
  authorized: 'Authorized, not captured',
  captured: 'Captured at provider',
  failed: 'Failed at provider',
};

function DetailSkeleton() {
  return (
    <div className="animate-pulse space-y-8" aria-hidden="true">
      <div className="h-24 border border-ink-950/10 bg-ink-950/5" />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="h-[28rem] border border-ink-950/10 bg-ink-950/5" />
        <div className="h-80 border border-ink-950/10 bg-ink-950/5" />
      </div>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-ink-950/10 py-2.5 last:border-0">
      <dt className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/40">{label}</dt>
      <dd className="min-w-0 break-words text-right text-[11px] text-ink-950/70">{value}</dd>
    </div>
  );
}

export function AdminPaymentReviewDetailPage() {
  const { paymentId } = useParams<{ paymentId: string }>();
  const [review, setReview] = useState<AdminPaymentReviewDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [busyAction, setBusyAction] = useState<ActionKind | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(
    null,
  );
  const [providerStatus, setProviderStatus] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      if (!paymentId) return;
      setLoading(true);
      setError(null);
      setNotFound(false);

      try {
        const response = await getPaymentReview(paymentId);
        if (active) setReview(response.review);
      } catch (caught) {
        if (!active) return;

        if (caught instanceof ApiError && caught.status === 404) {
          setNotFound(true);
        } else {
          setError(
            caught instanceof ApiError
              ? caught.message
              : 'Could not load this payment review.',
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
  }, [paymentId, reloadKey]);

  async function refreshReview() {
    if (!paymentId) return;
    const response = await getPaymentReview(paymentId);
    setReview(response.review);
  }

  async function runRecheck() {
    if (!paymentId) return;
    setBusyAction('recheck');
    setNotice(null);

    try {
      const response = await recheckPaymentReview(paymentId);
      setReview(response.review);
      setProviderStatus(response.providerPaymentStatus);
      setNotice({ tone: 'success', text: response.message });
    } catch (caught) {
      setNotice({
        tone: 'error',
        text:
          caught instanceof ApiError
            ? caught.message
            : 'Could not recheck this payment with the provider.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function runRefund() {
    if (!paymentId || !review) return;

    const confirmed = window.confirm(
      `Ask the provider to refund ${formatMoney(
        review.payment.amountMinor,
        review.payment.currency,
      )} for ${review.booking.reference}?\n\nThis creates the refund only. The review stays open until the provider confirms the refund is processed and the amount matches.`,
    );

    if (!confirmed) return;

    setBusyAction('refund');
    setNotice(null);

    try {
      const response = await initiateReviewRefund(paymentId);
      await refreshReview();
      setNotice({ tone: 'success', text: response.message });
    } catch (caught) {
      setNotice({
        tone: 'error',
        text:
          caught instanceof ApiError
            ? caught.message
            : 'Could not initiate the provider refund.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function runVerify() {
    if (!paymentId) return;

    const confirmed = window.confirm(
      'Fetch the refund from the provider now?\n\nThe review closes only if the provider reports the refund as processed, with the same payment, amount, and currency.',
    );

    if (!confirmed) return;

    setBusyAction('verify');
    setNotice(null);

    try {
      const response = await verifyReviewRefund(paymentId);
      setReview(response.review);
      setNotice({ tone: 'success', text: response.message });
    } catch (caught) {
      setNotice({
        tone: 'error',
        text:
          caught instanceof ApiError
            ? caught.message
            : 'Could not verify the refund with the provider.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  if (notFound) {
    return (
      <AdminLayout
        title="Payment review not found."
        description="The payment may not exist, or the identifier is incorrect."
        actions={
          <Link
            to="/admin/payment-reviews"
            className={buttonStyles({ variant: 'paper', size: 'sm' })}
          >
            <ArrowLeft size={13} />
            Review queue
          </Link>
        }
      >
        <p className="text-[13px] text-ink-950/55">
          Return to the queue and open a review from there.
        </p>
      </AdminLayout>
    );
  }

  const payment = review?.payment;
  const open = Boolean(
    payment && payment.status === 'REFUND_REQUIRED' && !payment.reviewResolvedAt,
  );

  return (
    <AdminLayout
      title={review ? `Review ${review.booking.reference}` : 'Reading the review'}
      description={
        review
          ? `${review.customer.name} · ${review.event.title} · captured money needs a safe outcome`
          : 'Provider outcome, booking, seats, and the audit trail.'
      }
      actions={
        review && payment ? (
          <>
            <PaymentStatusBadge status={payment.status} />
            <BookingStatusBadge status={review.booking.status} variant="paper" />
            <Link
              to="/admin/payment-reviews"
              className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}
            >
              <ArrowLeft size={12} />
              Queue
            </Link>
          </>
        ) : null
      }
    >
      {notice ? (
        <PaperNotice tone={notice.tone} className="mb-6">
          {notice.text}
        </PaperNotice>
      ) : null}

      {loading ? (
        <DetailSkeleton />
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
      ) : review && payment ? (
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-10">
            {open ? (
              <PaperNotice tone="warning">
                <p className="font-semibold">Why this review exists</p>
                <p className="mt-1 text-[11px] leading-5">
                  The provider captured money, but the booking could not be confirmed safely. No
                  seats were allocated and no tickets were issued. The booking and payment stay
                  frozen until the provider outcome is confirmed.
                </p>
              </PaperNotice>
            ) : (
              <PaperNotice tone="success">
                <p className="font-semibold">This review is closed.</p>
                <p className="mt-1 text-[11px] leading-5">
                  {payment.status === 'REFUNDED'
                    ? `Provider-confirmed refund completed on ${
                        payment.refundedAt ? formatDateTime(payment.refundedAt) : 'record'
                      }.`
                    : payment.status === 'FAILED'
                      ? 'The provider confirmed the payment was not captured, so the review closed without a refund.'
                      : 'No further review action is available for this payment.'}
                </p>
              </PaperNotice>
            )}

            <section aria-labelledby="review-payment">
              <h2
                id="review-payment"
                className="border-b border-ink-950/15 pb-3 font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
              >
                Provider payment
              </h2>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <PaymentStatusBadge status={payment.status} />
                <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/40">
                  {payment.provider} · {payment.method ?? 'method unknown'}
                </span>
                {providerStatus ? (
                  <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-coral-600">
                    Provider: {providerStatusLabels[providerStatus] ?? providerStatus}
                  </span>
                ) : null}
              </div>
              <dl className="mt-3 grid gap-x-8 sm:grid-cols-2">
                <DetailRow
                  label="Amount"
                  value={formatMoney(payment.amountMinor, payment.currency)}
                />
                <DetailRow label="Status" value={paymentStatusLabels[payment.status]} />
                <DetailRow label="Provider order" value={payment.providerOrderId} />
                <DetailRow label="Provider payment" value={payment.providerPaymentId ?? '—'} />
                <DetailRow
                  label="Verified"
                  value={payment.verifiedAt ? formatDateTime(payment.verifiedAt) : '—'}
                />
                <DetailRow
                  label="Provider refund"
                  value={payment.refundProviderId ?? 'Not initiated'}
                />
                <DetailRow
                  label="Refund amount"
                  value={
                    payment.refundAmountMinor !== null
                      ? formatMoney(payment.refundAmountMinor, payment.currency)
                      : '—'
                  }
                />
                <DetailRow
                  label="Refunded"
                  value={payment.refundedAt ? formatDateTime(payment.refundedAt) : '—'}
                />
                <DetailRow
                  label="Resolved"
                  value={
                    payment.reviewResolvedAt
                      ? `${formatDateTime(payment.reviewResolvedAt)}${
                          payment.reviewResolvedBy ? ` · ${payment.reviewResolvedBy.name}` : ''
                        }`
                      : 'Open'
                  }
                />
                <DetailRow label="Provider payment ID present" value={payment.providerPaymentId ? 'Yes' : 'No'} />
              </dl>
            </section>

            <section aria-labelledby="review-booking">
              <h2
                id="review-booking"
                className="border-b border-ink-950/15 pb-3 font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
              >
                Frozen booking
              </h2>
              <dl className="mt-3 grid gap-x-8 sm:grid-cols-2">
                <DetailRow label="Reference" value={review.booking.reference} />
                <DetailRow
                  label="Booking amount"
                  value={formatMoney(review.booking.amountMinor, review.booking.currency)}
                />
                <DetailRow label="Created" value={formatDateTime(review.booking.createdAt)} />
                <DetailRow label="Expired" value={formatDateTime(review.booking.expiresAt)} />
                <DetailRow label="Seats" value={review.booking.seatCount} />
                <DetailRow
                  label="Tickets issued"
                  value={review.tickets.length === 0 ? 'None' : review.tickets.length}
                />
              </dl>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="border border-ink-950/15 bg-ivory-100 p-4">
                  <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/40">
                    Customer
                  </p>
                  <p className="mt-2 text-[12px] text-ink-950/75">{review.customer.name}</p>
                  <p className="mt-0.5 text-[10px] text-ink-950/45">{review.customer.email}</p>
                </div>
                <div className="border border-ink-950/15 bg-ivory-100 p-4">
                  <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/40">
                    Event
                  </p>
                  <p className="mt-2 text-[12px] text-ink-950/75">{review.event.title}</p>
                  <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.06em] text-ink-950/45">
                    {review.event.organizerName} · {formatDateTime(review.event.startsAt)}
                  </p>
                </div>
              </div>
            </section>

            <section aria-labelledby="review-seats">
              <h2
                id="review-seats"
                className="border-b border-ink-950/15 pb-3 font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
              >
                Seats &amp; tickets
              </h2>
              {review.seats.length === 0 && review.tickets.length === 0 ? (
                <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-950/40">
                  No seats allocated and no tickets issued — expected for a frozen capture.
                </p>
              ) : (
                <div className="mt-3 space-y-4">
                  {review.seats.length > 0 ? (
                    <ul className="divide-y divide-ink-950/10">
                      {review.seats.map((seat) => (
                        <li key={seat.id} className="flex justify-between gap-4 py-2.5">
                          <span className="text-[11px] text-ink-950/70">
                            {seat.sectionName} · {seat.rowLabel}-{seat.seatNumber}
                          </span>
                          <span className="font-mono text-[10px] text-ink-950/50">
                            {formatMoney(seat.priceMinor, seat.currency)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {review.tickets.length > 0 ? (
                    <ul className="divide-y divide-ink-950/10">
                      {review.tickets.map((ticket) => (
                        <li key={ticket.id} className="flex items-center justify-between gap-4 py-2.5">
                          <div className="flex items-center gap-3">
                            <TicketStatusBadge status={ticket.status} />
                            <span className="text-[11px] text-ink-950/65">
                              {ticket.seat.sectionName} · {ticket.seat.rowLabel}-
                              {ticket.seat.seatNumber}
                            </span>
                          </div>
                          <span className="font-mono text-[8px] uppercase tracking-[0.08em] text-ink-950/40">
                            {formatDateTime(ticket.issuedAt)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              )}
            </section>

            <section aria-labelledby="review-audit">
              <h2
                id="review-audit"
                className="border-b border-ink-950/15 pb-3 font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
              >
                Audit trail
              </h2>
              <div className="mt-5">
                <AuditTrail entries={review.audit} />
              </div>
            </section>
          </div>

          <aside className="space-y-6">
            <section
              className="border border-ink-950/15 bg-ivory-100 p-5"
              aria-labelledby="review-actions"
            >
              <h2
                id="review-actions"
                className="inline-flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45"
              >
                <ShieldCheck size={12} />
                Provider-verified actions
              </h2>

              {!open ? (
                <div className="mt-4 space-y-3">
                  <div className="flex items-start gap-3 border border-coral-500/40 bg-coral-500/10 px-3 py-3">
                    <BadgeCheck size={15} className="mt-0.5 shrink-0 text-coral-600" />
                    <p className="text-[11px] leading-5 text-ink-950/70">
                      No open action. This review has a recorded resolution, so the payment and
                      booking cannot be changed here.
                    </p>
                  </div>
                  <Link
                    to="/admin/payment-reviews?state=RESOLVED"
                    className={buttonStyles({
                      variant: 'paperOutline',
                      size: 'sm',
                      className: 'w-full',
                    })}
                  >
                    Resolved reviews
                    <ArrowUpRight size={12} />
                  </Link>
                </div>
              ) : (
                <div className="mt-4 space-y-5">
                  <div className="border border-ink-950/15 px-3 py-3">
                    <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/45">
                      Step 1 · Recheck
                    </p>
                    <p className="mt-1.5 text-[10px] leading-5 text-ink-950/55">
                      Fetch the payment from the provider. If it failed, the review closes without
                      a refund. If captured, a refund is required.
                    </p>
                    <button
                      type="button"
                      onClick={() => void runRecheck()}
                      disabled={busyAction !== null}
                      className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 border border-ink-950/25 px-3 font-mono text-[8px] font-semibold uppercase tracking-[0.14em] text-ink-950 transition-colors hover:border-coral-500 hover:text-coral-600 disabled:opacity-40"
                    >
                      <RefreshCw size={12} />
                      {busyAction === 'recheck' ? 'Checking provider…' : 'Recheck provider payment'}
                    </button>
                  </div>

                  <div className="border border-ink-950/15 px-3 py-3">
                    <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/45">
                      Step 2 · Refund
                    </p>
                    <p className="mt-1.5 text-[10px] leading-5 text-ink-950/55">
                      Creates a provider refund for the captured amount. This does not close the
                      review.
                    </p>
                    {payment.refundProviderId ? (
                      <div className="mt-3 border border-dashed border-ink-950/20 px-3 py-2">
                        <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink-950/40">
                          Refund exists
                        </p>
                        <p className="mt-1 break-all font-mono text-[9px] text-ink-950/65">
                          {payment.refundProviderId}
                        </p>
                        <p className="mt-1 font-mono text-[9px] text-ink-950/50">
                          {payment.refundAmountMinor !== null
                            ? formatMoney(payment.refundAmountMinor, payment.currency)
                            : 'Amount pending'}
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void runRefund()}
                        disabled={busyAction !== null || !payment.providerPaymentId}
                        className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 border border-coral-500 bg-coral-500/10 px-3 font-mono text-[8px] font-semibold uppercase tracking-[0.14em] text-coral-600 transition-colors hover:bg-coral-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <RotateCcw size={12} />
                        {busyAction === 'refund' ? 'Creating refund…' : 'Initiate provider refund'}
                      </button>
                    )}
                    {!payment.providerPaymentId ? (
                      <p className="mt-2 font-mono text-[8px] leading-4 text-coral-600">
                        No provider payment ID recorded. Reconcile it in the provider dashboard
                        before refunding.
                      </p>
                    ) : null}
                  </div>

                  <div className="border border-ink-950/15 px-3 py-3">
                    <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/45">
                      Step 3 · Verify
                    </p>
                    <p className="mt-1.5 text-[10px] leading-5 text-ink-950/55">
                      Fetch the refund from the provider. Only a processed refund with the same
                      payment, amount, and currency closes the review and cancels the booking.
                    </p>
                    <button
                      type="button"
                      onClick={() => void runVerify()}
                      disabled={busyAction !== null || !payment.refundProviderId}
                      className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 border border-ink-950 bg-ink-950 px-3 font-mono text-[8px] font-semibold uppercase tracking-[0.14em] text-ivory-100 transition-colors hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ShieldCheck size={12} />
                      {busyAction === 'verify' ? 'Verifying refund…' : 'Verify refund with provider'}
                    </button>
                  </div>

                  <div className="flex items-start gap-3 border border-amber-500/50 bg-amber-500/10 px-3 py-3">
                    <ShieldAlert size={15} className="mt-0.5 shrink-0 text-ink-950/60" />
                    <p className="text-[10px] leading-5 text-ink-950/60">
                      There is no manual “mark refunded” path. If the provider is unreachable, the
                      review stays open — that is safer than losing money silently.
                    </p>
                  </div>
                </div>
              )}
            </section>

            <section
              className="border border-ink-950/15 bg-ivory-100 p-5"
              aria-labelledby="review-links"
            >
              <h2
                id="review-links"
                className="inline-flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45"
              >
                <CreditCard size={12} />
                Related records
              </h2>
              <div className="mt-4 space-y-2">
                <Link
                  to={`/admin/bookings/${review.booking.id}`}
                  className="flex items-center justify-between gap-2 border-b border-ink-950/10 py-2 font-mono text-[8px] uppercase tracking-[0.12em] text-ink-950/55 transition-colors hover:text-coral-600"
                >
                  Booking {review.booking.reference}
                  <ArrowUpRight size={11} />
                </Link>
                <Link
                  to={`/events/${review.event.id}`}
                  className="flex items-center justify-between gap-2 border-b border-ink-950/10 py-2 font-mono text-[8px] uppercase tracking-[0.12em] text-ink-950/55 transition-colors hover:text-coral-600"
                >
                  Event page
                  <ArrowUpRight size={11} />
                </Link>
              </div>
            </section>
          </aside>
        </div>
      ) : null}
    </AdminLayout>
  );
}
