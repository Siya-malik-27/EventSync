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
import { formatPaymentMethod, formatPaymentProvider } from '../features/payments/payment-format';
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
    <div className="animate-pulse space-y-5" aria-hidden="true">
      <div className="h-24 rounded-2xl border border-line bg-surface-soft" />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="h-[28rem] rounded-2xl border border-line bg-surface-soft" />
        <div className="h-80 rounded-2xl border border-line bg-surface-soft" />
      </div>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line py-2.5 last:border-0">
      <dt className="shrink-0 text-[10px] font-medium text-ink-400">{label}</dt>
      <dd className="min-w-0 break-words text-right text-[11px] text-ink-700">{value}</dd>
    </div>
  );
}

function SectionCard({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
    >
      <h2
        id={id}
        className="border-b border-line pb-3 font-display text-[16px] font-bold tracking-[-0.02em] text-ink-950"
      >
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function StepCard({
  step,
  title,
  description,
  children,
}: {
  step: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface-soft/50 p-3.5">
      <p className="text-[9px] font-semibold text-ink-400">{step}</p>
      <p className="mt-0.5 text-[11px] font-semibold text-ink-800">{title}</p>
      <p className="mt-1 text-[10px] leading-5 text-ink-500">{description}</p>
      {children}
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
            caught instanceof ApiError ? caught.message : 'Could not load this payment review.',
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
          caught instanceof ApiError ? caught.message : 'Could not initiate the provider refund.',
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
        eyebrow="Payment review"
        title="Payment review not found."
        description="The payment may not exist, or the identifier is incorrect."
        actions={
          <Link
            to="/admin/payment-reviews"
            className={buttonStyles({ variant: 'secondary', size: 'sm' })}
          >
            <ArrowLeft size={13} />
            Review queue
          </Link>
        }
      >
        <p className="text-[12px] text-ink-500">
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
      eyebrow="Payment review"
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
              className={buttonStyles({ variant: 'secondary', size: 'sm' })}
            >
              <ArrowLeft size={12} />
              Queue
            </Link>
          </>
        ) : null
      }
    >
      {notice ? (
        <PaperNotice tone={notice.tone} className="mb-5">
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
            className="mt-3 inline-flex items-center gap-2 text-[11px] font-semibold underline underline-offset-4"
          >
            <RefreshCw size={11} />
            Try again
          </button>
        </PaperNotice>
      ) : review && payment ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-5">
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

            <SectionCard id="review-payment" title="Provider payment">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <PaymentStatusBadge status={payment.status} />
                <span className="text-[10px] text-ink-400">
                  {formatPaymentProvider(payment.provider)} · {formatPaymentMethod(payment.method)}
                </span>
                {providerStatus ? (
                  <span className="rounded-full bg-accent-wash-soft px-2 py-0.5 text-[9px] font-semibold text-action-hover">
                    Provider: {providerStatusLabels[providerStatus] ?? providerStatus}
                  </span>
                ) : null}
              </div>
              <dl className="grid gap-x-8 sm:grid-cols-2">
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
                <DetailRow
                  label="Provider payment ID present"
                  value={payment.providerPaymentId ? 'Yes' : 'No'}
                />
              </dl>
            </SectionCard>

            <SectionCard id="review-booking" title="Frozen booking">
              <dl className="grid gap-x-8 sm:grid-cols-2">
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
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-surface-soft p-3.5">
                  <p className="text-[9px] font-semibold text-ink-400">Customer</p>
                  <p className="mt-1.5 text-[12px] font-medium text-ink-800">
                    {review.customer.name}
                  </p>
                  <p className="mt-0.5 text-[10px] text-ink-400">{review.customer.email}</p>
                </div>
                <div className="rounded-xl bg-surface-soft p-3.5">
                  <p className="text-[9px] font-semibold text-ink-400">Event</p>
                  <p className="mt-1.5 text-[12px] font-medium text-ink-800">
                    {review.event.title}
                  </p>
                  <p className="mt-0.5 text-[9px] text-ink-400">
                    {review.event.organizerName} · {formatDateTime(review.event.startsAt)}
                  </p>
                </div>
              </div>
            </SectionCard>

            <SectionCard id="review-seats" title="Seats & tickets">
              {review.seats.length === 0 && review.tickets.length === 0 ? (
                <p className="text-[11px] text-ink-400">
                  No seats allocated and no tickets issued — expected for a frozen capture.
                </p>
              ) : (
                <div className="space-y-3">
                  {review.seats.length > 0 ? (
                    <ul className="divide-y divide-line">
                      {review.seats.map((seat) => (
                        <li key={seat.id} className="flex justify-between gap-4 py-2.5">
                          <span className="text-[11px] text-ink-700">
                            {seat.sectionName} · {seat.rowLabel}-{seat.seatNumber}
                          </span>
                          <span className="tabular text-[10px] text-ink-500">
                            {formatMoney(seat.priceMinor, seat.currency)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {review.tickets.length > 0 ? (
                    <ul className="divide-y divide-line">
                      {review.tickets.map((ticket) => (
                        <li
                          key={ticket.id}
                          className="flex items-center justify-between gap-4 py-2.5"
                        >
                          <div className="flex items-center gap-3">
                            <TicketStatusBadge status={ticket.status} />
                            <span className="text-[11px] text-ink-700">
                              {ticket.seat.sectionName} · {ticket.seat.rowLabel}-
                              {ticket.seat.seatNumber}
                            </span>
                          </div>
                          <span className="text-[9px] text-ink-400">
                            {formatDateTime(ticket.issuedAt)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              )}
            </SectionCard>

            <SectionCard id="review-audit" title="Audit trail">
              <AuditTrail entries={review.audit} />
            </SectionCard>
          </div>

          <aside className="space-y-4">
            <section
              className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)]"
              aria-labelledby="review-actions"
            >
              <h2
                id="review-actions"
                className="inline-flex items-center gap-2 text-[10px] font-semibold text-ink-500"
              >
                <ShieldCheck size={12} className="text-accent-strong" />
                Provider-verified actions
              </h2>

              {!open ? (
                <div className="mt-3 space-y-3">
                  <div className="flex items-start gap-2.5 rounded-xl bg-success-100 px-3 py-3">
                    <BadgeCheck size={15} className="mt-0.5 shrink-0 text-success-600" />
                    <p className="text-[11px] leading-5 text-ink-700">
                      No open action. This review has a recorded resolution, so the payment and
                      booking cannot be changed here.
                    </p>
                  </div>
                  <Link
                    to="/admin/payment-reviews?state=RESOLVED"
                    className={buttonStyles({
                      variant: 'secondary',
                      size: 'sm',
                      className: 'w-full',
                    })}
                  >
                    Resolved reviews
                    <ArrowUpRight size={12} />
                  </Link>
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  <StepCard
                    step="Step 1"
                    title="Recheck provider payment"
                    description="Fetch the payment from the provider. If it failed, the review closes without a refund. If captured, a refund is required."
                  >
                    <button
                      type="button"
                      onClick={() => void runRecheck()}
                      disabled={busyAction !== null}
                      className={buttonStyles({
                        variant: 'secondary',
                        size: 'sm',
                        className: 'mt-2.5 w-full',
                      })}
                    >
                      <RefreshCw size={12} />
                      {busyAction === 'recheck' ? 'Checking provider…' : 'Recheck payment'}
                    </button>
                  </StepCard>

                  <StepCard
                    step="Step 2"
                    title="Initiate provider refund"
                    description="Creates a provider refund for the captured amount. This does not close the review."
                  >
                    {payment.refundProviderId ? (
                      <div className="mt-2.5 rounded-lg border border-dashed border-line-strong bg-surface px-3 py-2">
                        <p className="text-[9px] font-semibold text-ink-400">Refund exists</p>
                        <p className="mt-1 break-all text-[10px] text-ink-700">
                          {payment.refundProviderId}
                        </p>
                        <p className="mt-1 text-[10px] text-ink-500">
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
                        className={buttonStyles({
                          variant: 'secondary',
                          size: 'sm',
                          className: 'mt-2.5 w-full',
                        })}
                      >
                        <RotateCcw size={12} />
                        {busyAction === 'refund' ? 'Creating refund…' : 'Initiate refund'}
                      </button>
                    )}
                    {!payment.providerPaymentId ? (
                      <p className="mt-2 text-[9px] leading-4 text-danger-500">
                        No provider payment ID recorded. Reconcile it in the provider dashboard
                        before refunding.
                      </p>
                    ) : null}
                  </StepCard>

                  <StepCard
                    step="Step 3"
                    title="Verify refund with provider"
                    description="Only a processed refund with the same payment, amount, and currency closes the review and cancels the booking."
                  >
                    <button
                      type="button"
                      onClick={() => void runVerify()}
                      disabled={busyAction !== null || !payment.refundProviderId}
                      className={buttonStyles({
                        size: 'sm',
                        className: 'mt-2.5 w-full',
                      })}
                    >
                      <ShieldCheck size={12} />
                      {busyAction === 'verify' ? 'Verifying refund…' : 'Verify refund'}
                    </button>
                  </StepCard>

                  <div className="flex items-start gap-2.5 rounded-xl bg-amber-100 px-3 py-3">
                    <ShieldAlert size={15} className="mt-0.5 shrink-0 text-amber-600" />
                    <p className="text-[10px] leading-5 text-ink-600">
                      Refunds can only be closed after the payment provider confirms them. If the
                      provider is unreachable, the review stays open — that is safer than losing
                      money silently.
                    </p>
                  </div>
                </div>
              )}
            </section>

            <section
              className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)]"
              aria-labelledby="review-links"
            >
              <h2
                id="review-links"
                className="inline-flex items-center gap-2 text-[10px] font-semibold text-ink-500"
              >
                <CreditCard size={12} className="text-accent-strong" />
                Related records
              </h2>
              <div className="mt-2 space-y-1">
                <Link
                  to={`/admin/bookings/${review.booking.id}`}
                  className="flex items-center justify-between gap-2 border-b border-line py-2.5 text-[10px] font-medium text-ink-600 transition-colors hover:text-action-hover"
                >
                  Booking {review.booking.reference}
                  <ArrowUpRight size={11} />
                </Link>
                <Link
                  to={`/events/${review.event.id}`}
                  className="flex items-center justify-between gap-2 py-2.5 text-[10px] font-medium text-ink-600 transition-colors hover:text-action-hover"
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
