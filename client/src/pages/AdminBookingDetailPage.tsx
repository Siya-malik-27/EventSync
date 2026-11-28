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
import { formatPaymentMethod, formatPaymentProvider } from '../features/payments/payment-format';
import { PaymentStatusBadge } from '../features/payments/PaymentStatusBadge';
import { TicketStatusBadge } from '../features/tickets/TicketStatusBadge';
import { ApiError } from '../lib/api';

const moneyAttachedStatuses = new Set(['AUTHORIZED', 'CAPTURED', 'REFUND_REQUIRED', 'REFUNDED']);

function DetailSkeleton() {
  return (
    <div className="animate-pulse space-y-5" aria-hidden="true">
      <div className="h-24 rounded-2xl border border-line bg-surface-soft" />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="h-96 rounded-2xl border border-line bg-surface-soft" />
        <div className="h-64 rounded-2xl border border-line bg-surface-soft" />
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

function SectionCard({
  id,
  title,
  children,
  aside,
}: {
  id: string;
  title: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
        <h2 id={id} className="font-display text-[16px] font-bold tracking-[-0.02em] text-ink-950">
          {title}
        </h2>
        {aside}
      </div>
      <div className="mt-3">{children}</div>
    </section>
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
          setError(caught instanceof ApiError ? caught.message : 'Could not load this booking.');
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
          caught instanceof ApiError ? caught.message : 'Could not cancel this booking right now.',
      });
    } finally {
      setBusy(false);
    }
  }

  if (notFound) {
    return (
      <AdminLayout
        eyebrow="Booking detail"
        title="Booking not found."
        description="It may have been removed, or the reference no longer exists."
        actions={
          <Link to="/admin/bookings" className={buttonStyles({ variant: 'secondary', size: 'sm' })}>
            <ArrowLeft size={13} />
            All bookings
          </Link>
        }
      >
        <p className="text-[12px] text-ink-500">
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
      eyebrow="Booking detail"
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
              className={buttonStyles({ variant: 'secondary', size: 'sm' })}
            >
              <ArrowLeft size={12} />
              All bookings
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
      ) : booking ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-5">
            <SectionCard id="booking-summary" title="Booking">
              <dl className="grid gap-x-8 sm:grid-cols-2">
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
            </SectionCard>

            <SectionCard
              id="payment-summary"
              title="Payment"
              aside={
                payment &&
                (payment.status === 'REFUND_REQUIRED' ||
                  payment.status === 'REFUNDED' ||
                  payment.reviewResolvedAt) ? (
                  <Link
                    to={`/admin/payment-reviews/${payment.id}`}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-action-hover transition-colors hover:text-accent-strong"
                  >
                    Open payment review
                    <ArrowUpRight size={11} />
                  </Link>
                ) : null
              }
            >
              {payment ? (
                <>
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <PaymentStatusBadge status={payment.status} />
                    <span className="text-[10px] text-ink-400">
                      {formatPaymentProvider(payment.provider)} ·{' '}
                      {formatPaymentMethod(payment.method)}
                    </span>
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
                              payment.reviewResolvedBy ? ` · ${payment.reviewResolvedBy.name}` : ''
                            }`
                          : '—'
                      }
                    />
                  </dl>
                </>
              ) : (
                <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-[11px] text-ink-400">
                  No payment record exists for this booking.
                </p>
              )}
            </SectionCard>

            <SectionCard id="booking-seats" title="Seats">
              {booking.seats.length === 0 ? (
                <p className="text-[11px] text-ink-400">No seats attached.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {booking.seats.map((seat) => (
                    <li key={seat.id} className="flex items-center justify-between gap-4 py-2.5">
                      <span className="text-[11px] text-ink-700">
                        {seat.sectionName} · {seat.rowLabel}-{seat.seatNumber}
                      </span>
                      <span className="tabular text-[10px] text-ink-500">
                        {formatMoney(seat.priceMinor, seat.currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard id="booking-tickets" title="Tickets">
              {booking.tickets.length === 0 ? (
                <p className="text-[11px] text-ink-400">No tickets issued.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {booking.tickets.map((ticket) => (
                    <li
                      key={ticket.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                    >
                      <div className="flex items-center gap-3">
                        <TicketStatusBadge status={ticket.status} />
                        <span className="text-[11px] text-ink-700">
                          {ticket.seat.sectionName} · {ticket.seat.rowLabel}-
                          {ticket.seat.seatNumber}
                        </span>
                      </div>
                      <div className="text-right text-[9px] text-ink-400">
                        <p>Issued {formatDateTime(ticket.issuedAt)}</p>
                        {ticket.redeemedAt ? (
                          <p className="mt-0.5">Redeemed {formatDateTime(ticket.redeemedAt)}</p>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard id="booking-audit" title="Audit trail">
              <AuditTrail entries={booking.audit} />
            </SectionCard>
          </div>

          <aside className="space-y-4">
            <section
              className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)]"
              aria-labelledby="customer-card"
            >
              <h2
                id="customer-card"
                className="inline-flex items-center gap-2 text-[10px] font-semibold text-ink-500"
              >
                <Users size={12} className="text-accent-strong" />
                Customer
              </h2>
              <p className="mt-2 font-display text-[20px] font-bold tracking-[-0.03em] text-ink-950">
                {booking.customer.name}
              </p>
              <p className="mt-1 text-[11px] text-ink-500">{booking.customer.email}</p>
              <p className="mt-1 text-[9px] text-ink-400">{booking.customer.id}</p>
            </section>

            <section
              className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)]"
              aria-labelledby="event-card"
            >
              <h2
                id="event-card"
                className="inline-flex items-center gap-2 text-[10px] font-semibold text-ink-500"
              >
                <Ticket size={12} className="text-accent-strong" />
                Event
              </h2>
              <p className="mt-2 font-display text-[20px] font-bold leading-tight tracking-[-0.03em] text-ink-950">
                {booking.event.title}
              </p>
              <p className="mt-1.5 text-[10px] text-ink-500">
                {booking.event.city} · {formatDateTime(booking.event.startsAt)}
              </p>
              <p className="mt-0.5 text-[10px] text-ink-400">
                Organizer · {booking.event.organizerName}
              </p>
              <Link
                to={`/events/${booking.event.id}`}
                className="mt-3 inline-flex items-center gap-1 text-[10px] font-semibold text-action-hover transition-colors hover:text-accent-strong"
              >
                Public event page
                <ArrowUpRight size={11} />
              </Link>
            </section>

            <section
              className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)]"
              aria-labelledby="booking-actions"
            >
              <h2
                id="booking-actions"
                className="inline-flex items-center gap-2 text-[10px] font-semibold text-ink-500"
              >
                <CreditCard size={12} className="text-accent-strong" />
                Safe actions
              </h2>

              {canCancel ? (
                <form onSubmit={(event) => void cancelBooking(event)} className="mt-3">
                  <label htmlFor="cancel-reason" className="field-label">
                    Cancellation reason
                  </label>
                  <input
                    id="cancel-reason"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    maxLength={500}
                    placeholder="e.g. duplicate checkout"
                    className="field-input"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-danger-500/30 bg-danger-100 px-4 text-[11px] font-semibold text-danger-600 transition-colors hover:bg-danger-500/10 disabled:opacity-40"
                  >
                    <AlertTriangle size={12} />
                    {busy ? 'Cancelling…' : 'Cancel pending booking'}
                  </button>
                  <p className="mt-2.5 text-[10px] leading-5 text-ink-400">
                    This releases the held seats. Money-bearing bookings must go through the
                    payment-review workflow instead.
                  </p>
                </form>
              ) : (
                <div className="mt-3 space-y-3">
                  <p className="text-[11px] leading-5 text-ink-500">
                    {booking.status === 'PENDING_PAYMENT'
                      ? 'This pending booking has provider money attached. Use the payment-review workflow.'
                      : 'No cancellation action is available for this booking state.'}
                  </p>
                  {payment &&
                  (payment.status === 'REFUND_REQUIRED' || payment.status === 'REFUNDED') ? (
                    <Link
                      to={`/admin/payment-reviews/${payment.id}`}
                      className={buttonStyles({
                        variant: 'secondary',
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
