import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CreditCard,
  RefreshCw,
  Ticket,
  Users,
} from 'lucide-react';
import type { AdminBookingDetail } from '@eventsync/shared';
import { PaperNotice } from '../components/paper/PaperNotice';
import { buttonStyles } from '../components/ui/button-styles';
import { AdminLayout } from '../features/admin/AdminLayout';
import { cancelAdminBooking, getAdminBooking } from '../features/admin/admin-api';
import { AuditTrail } from '../features/audit/AuditTrail';
import { BookingStatusBadge } from '../features/bookings/BookingStatusBadge';
import { paymentStatusLabels } from '../features/bookings/booking-format';
import { formatDateTime, formatMoney } from '../features/events/event-format';
import { PaymentStatusBadge } from '../features/payments/PaymentStatusBadge';
import { TicketStatusBadge } from '../features/tickets/TicketStatusBadge';
import { ApiError } from '../lib/api';

const moneyAttachedStatuses = new Set(['AUTHORIZED', 'CAPTURED', 'REFUND_REQUIRED', 'REFUNDED']);

function DetailSkeleton() {
  return (
    <div className="animate-pulse space-y-8" aria-hidden="true">
      <div className="h-24 border border-ink-950/10 bg-ink-950/5" />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="h-96 border border-ink-950/10 bg-ink-950/5" />
        <div className="h-64 border border-ink-950/10 bg-ink-950/5" />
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

export function AdminBookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [booking, setBooking] = useState<AdminBookingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      if (!id) return;
      setLoading(true);
      setError(null);
      setNotFound(false);

      try {
        const response = await getAdminBooking(id);
        if (active) setBooking(response.booking);
      } catch (caught) {
        if (!active) return;

        if (caught instanceof ApiError && caught.status === 404) {
          setNotFound(true);
        } else {
          setError(
            caught instanceof ApiError ? caught.message : 'Could not load this booking.',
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
  }, [id, reloadKey]);

  async function refreshBooking() {
    if (!id) return;
    const response = await getAdminBooking(id);
    setBooking(response.booking);
  }

  async function cancelBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!booking || !id) return;
    const trimmed = reason.trim();

    if (trimmed.length < 3) {
      setNotice({ tone: 'error', text: 'Give a short reason (at least 3 characters).' });
      return;
    }

    if (
      !window.confirm(
        `Cancel ${booking.reference}?\n\nOnly the pending booking is cancelled and its seats are released. No captured money may be attached.`,
      )
    ) {
      return;
    }

    setBusy(true);
    setNotice(null);

    try {
      const response = await cancelAdminBooking(id, trimmed);
      await refreshBooking();
      setNotice({ tone: 'success', text: response.message });
      setReason('');
    } catch (caught) {
      setNotice({
        tone: 'error',
        text:
          caught instanceof ApiError
            ? caught.message
            : 'Could not cancel this booking right now.',
      });
    } finally {
      setBusy(false);
    }
  }

  if (notFound) {
    return (
      <AdminLayout
        title="Booking not found."
        description="It may have been removed, or the reference no longer exists."
        actions={
          <Link
            to="/admin/bookings"
            className={buttonStyles({ variant: 'paper', size: 'sm' })}
          >
            <ArrowLeft size={13} />
            All bookings
          </Link>
        }
      >
        <p className="text-[13px] text-ink-950/55">
          Return to the booking list and search by reference or customer.
        </p>
      </AdminLayout>
    );
  }

  const payment = booking?.payment ?? null;
  const canCancel =
    booking?.status === 'PENDING_PAYMENT' &&
    (!payment || !moneyAttachedStatuses.has(payment.status));

  return (
    <AdminLayout
      title={booking ? booking.reference : 'Reading the booking'}
      description={
        booking
          ? `${booking.event.title} · ${booking.customer.name} · ${booking.customer.email}`
          : 'Booking, payment, seats, tickets, and audit trail.'
      }
      actions={
        booking ? (
          <>
            <BookingStatusBadge status={booking.status} variant="paper" />
            {payment ? <PaymentStatusBadge status={payment.status} /> : null}
            <Link
              to="/admin/bookings"
              className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}
            >
              <ArrowLeft size={12} />
              All bookings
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
      ) : booking ? (
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-10">
            <section aria-labelledby="booking-summary">
              <h2
                id="booking-summary"
                className="border-b border-ink-950/15 pb-3 font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
              >
                Booking
              </h2>
              <dl className="mt-3 grid gap-x-8 sm:grid-cols-2">
                <DetailRow label="Reference" value={booking.reference} />
                <DetailRow
                  label="Amount"
                  value={formatMoney(booking.amountMinor, booking.currency)}
                />
                <DetailRow label="Created" value={formatDateTime(booking.createdAt)} />
                <DetailRow label="Expires" value={formatDateTime(booking.expiresAt)} />
                <DetailRow
                  label="Confirmed"
                  value={booking.confirmedAt ? formatDateTime(booking.confirmedAt) : '—'}
                />
                <DetailRow
                  label="Seats / tickets"
                  value={`${booking.seatCount} seats · ${booking.ticketCount} tickets · ${booking.ticketsRedeemed} redeemed`}
                />
              </dl>
            </section>

            <section aria-labelledby="payment-summary">
              <div className="flex items-end justify-between gap-3 border-b border-ink-950/15 pb-3">
                <h2
                  id="payment-summary"
                  className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
                >
                  Payment
                </h2>
                {payment &&
                (payment.status === 'REFUND_REQUIRED' ||
                  payment.status === 'REFUNDED' ||
                  payment.reviewResolvedAt) ? (
                  <Link
                    to={`/admin/payment-reviews/${payment.id}`}
                    className="inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/45 transition-colors hover:text-coral-600"
                  >
                    Open payment review
                    <ArrowUpRight size={11} />
                  </Link>
                ) : null}
              </div>

              {payment ? (
                <>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <PaymentStatusBadge status={payment.status} />
                    <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/40">
                      {payment.provider} · {payment.method ?? 'method unknown'}
                    </span>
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
                      label="Refund"
                      value={
                        payment.refundProviderId
                          ? `${payment.refundProviderId}${
                              payment.refundAmountMinor !== null
                                ? ` · ${formatMoney(payment.refundAmountMinor, payment.currency)}`
                                : ''
                            }`
                          : '—'
                      }
                    />
                    <DetailRow
                      label="Refunded"
                      value={payment.refundedAt ? formatDateTime(payment.refundedAt) : '—'}
                    />
                    <DetailRow
                      label="Review resolved"
                      value={
                        payment.reviewResolvedAt
                          ? `${formatDateTime(payment.reviewResolvedAt)}${
                              payment.reviewResolvedBy
                                ? ` · ${payment.reviewResolvedBy.name}`
                                : ''
                            }`
                          : '—'
                      }
                    />
                  </dl>
                </>
              ) : (
                <p className="mt-4 border border-dashed border-ink-950/20 px-4 py-6 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-950/45">
                  No payment record exists for this booking.
                </p>
              )}
            </section>

            <section aria-labelledby="booking-seats">
              <h2
                id="booking-seats"
                className="border-b border-ink-950/15 pb-3 font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
              >
                Seats
              </h2>
              {booking.seats.length === 0 ? (
                <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-950/40">
                  No seats attached.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-ink-950/10">
                  {booking.seats.map((seat) => (
                    <li key={seat.id} className="flex items-center justify-between gap-4 py-2.5">
                      <span className="text-[11px] text-ink-950/70">
                        {seat.sectionName} · {seat.rowLabel}-{seat.seatNumber}
                      </span>
                      <span className="font-mono text-[10px] text-ink-950/50">
                        {formatMoney(seat.priceMinor, seat.currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="booking-tickets">
              <h2
                id="booking-tickets"
                className="border-b border-ink-950/15 pb-3 font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
              >
                Tickets
              </h2>
              {booking.tickets.length === 0 ? (
                <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-950/40">
                  No tickets issued.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-ink-950/10">
                  {booking.tickets.map((ticket) => (
                    <li
                      key={ticket.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                    >
                      <div className="flex items-center gap-3">
                        <TicketStatusBadge status={ticket.status} />
                        <span className="text-[11px] text-ink-950/65">
                          {ticket.seat.sectionName} · {ticket.seat.rowLabel}-
                          {ticket.seat.seatNumber}
                        </span>
                      </div>
                      <div className="text-right font-mono text-[8px] uppercase tracking-[0.08em] text-ink-950/40">
                        <p>Issued {formatDateTime(ticket.issuedAt)}</p>
                        {ticket.redeemedAt ? (
                          <p className="mt-0.5">Redeemed {formatDateTime(ticket.redeemedAt)}</p>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="booking-audit">
              <h2
                id="booking-audit"
                className="border-b border-ink-950/15 pb-3 font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
              >
                Audit trail
              </h2>
              <div className="mt-5">
                <AuditTrail entries={booking.audit} />
              </div>
            </section>
          </div>

          <aside className="space-y-8">
            <section className="border border-ink-950/15 bg-ivory-100 p-5" aria-labelledby="customer-card">
              <h2
                id="customer-card"
                className="inline-flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45"
              >
                <Users size={12} />
                Customer
              </h2>
              <p className="mt-3 font-display text-2xl tracking-[-0.02em]">
                {booking.customer.name}
              </p>
              <p className="mt-1 text-[11px] text-ink-950/55">{booking.customer.email}</p>
              <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.08em] text-ink-950/35">
                {booking.customer.id}
              </p>
            </section>

            <section className="border border-ink-950/15 bg-ivory-100 p-5" aria-labelledby="event-card">
              <h2
                id="event-card"
                className="inline-flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45"
              >
                <Ticket size={12} />
                Event
              </h2>
              <p className="mt-3 font-display text-2xl leading-tight tracking-[-0.02em]">
                {booking.event.title}
              </p>
              <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-950/45">
                {booking.event.city} · {formatDateTime(booking.event.startsAt)}
              </p>
              <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-950/40">
                Organizer · {booking.event.organizerName}
              </p>
              <Link
                to={`/events/${booking.event.id}`}
                className="mt-4 inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/50 transition-colors hover:text-coral-600"
              >
                Public event page
                <ArrowUpRight size={11} />
              </Link>
            </section>

            <section
              className="border border-ink-950/15 bg-ivory-100 p-5"
              aria-labelledby="booking-actions"
            >
              <h2
                id="booking-actions"
                className="inline-flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45"
              >
                <CreditCard size={12} />
                Safe actions
              </h2>

              {canCancel ? (
                <form onSubmit={(event) => void cancelBooking(event)} className="mt-4">
                  <label
                    htmlFor="cancel-reason"
                    className="block font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/50"
                  >
                    Cancellation reason
                  </label>
                  <input
                    id="cancel-reason"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    maxLength={500}
                    placeholder="e.g. duplicate checkout"
                    className="mt-2 w-full border-b border-ink-950/20 bg-transparent py-2 text-[12px] text-ink-950 outline-none placeholder:text-ink-950/30 focus:border-coral-500"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="mt-4 inline-flex h-9 w-full items-center justify-center gap-2 border border-danger-400/60 bg-danger-400/10 px-4 font-mono text-[8px] font-semibold uppercase tracking-[0.14em] text-ink-950 transition-colors hover:bg-danger-400/20 disabled:opacity-40"
                  >
                    <AlertTriangle size={12} />
                    {busy ? 'Cancelling…' : 'Cancel pending booking'}
                  </button>
                  <p className="mt-3 text-[10px] leading-5 text-ink-950/45">
                    This releases the held seats. Money-bearing bookings must go through the
                    payment-review workflow instead.
                  </p>
                </form>
              ) : (
                <div className="mt-4 space-y-3">
                  <p className="text-[11px] leading-5 text-ink-950/55">
                    {booking.status === 'PENDING_PAYMENT'
                      ? 'This pending booking has provider money attached. Use the payment-review workflow.'
                      : 'No cancellation action is available for this booking state.'}
                  </p>
                  {payment &&
                  (payment.status === 'REFUND_REQUIRED' || payment.status === 'REFUNDED') ? (
                    <Link
                      to={`/admin/payment-reviews/${payment.id}`}
                      className={buttonStyles({
                        variant: 'paperOutline',
                        size: 'sm',
                        className: 'w-full',
                      })}
                    >
                      Payment review
                      <ArrowUpRight size={12} />
                    </Link>
                  ) : null}
                </div>
              )}
            </section>
          </aside>
        </div>
      ) : null}
    </AdminLayout>
  );
}
