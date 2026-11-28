import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  Clock3,
  CreditCard,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import type { BookingDetailResponse } from '@eventsync/shared';
import { buttonStyles } from '../components/ui/button-styles';
import { BookingStatusBadge } from '../features/bookings/BookingStatusBadge';
import { getBooking } from '../features/bookings/booking-api';
import {
  formatCountdown,
  paymentStatusLabels,
  secondsRemaining,
} from '../features/bookings/booking-format';
import { formatEventDateLong, formatMoney } from '../features/events/event-format';
import { TicketStatusBadge } from '../features/tickets/TicketStatusBadge';
import { ApiError } from '../lib/api';
import { cn } from '../lib/cn';

function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-7xl animate-pulse px-5 py-12 sm:px-8">
      <div className="h-3 w-32 rounded bg-surface-soft" />
      <div className="mt-6 h-14 w-2/3 max-w-2xl rounded bg-surface-soft" />
      <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="h-80 rounded-2xl bg-surface-soft" />
        <div className="h-64 rounded-2xl bg-surface-soft" />
      </div>
    </div>
  );
}

export function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<BookingDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFoundState, setNotFoundState] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [serverOffset, setServerOffset] = useState(0);

  useEffect(() => {
    if (!id) {
      setNotFoundState(true);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    getBooking(id)
      .then((response) => {
        if (!active) return;
        const offset = new Date(response.serverTime).getTime() - Date.now();
        setData(response);
        setServerOffset(offset);
        setRemainingSeconds(secondsRemaining(response.booking.expiresAt, offset));
        setNotFoundState(false);
      })
      .catch((cause) => {
        if (!active) return;

        if (cause instanceof ApiError && cause.status === 404) {
          setNotFoundState(true);
        } else {
          setError(
            cause instanceof ApiError
              ? cause.message
              : 'We could not load this booking. Try refreshing in a moment.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, reloadKey]);

  const booking = data?.booking ?? null;
  const checkout = data?.checkout ?? null;

  useEffect(() => {
    if (!booking || booking.status !== 'PENDING_PAYMENT') {
      setRemainingSeconds(0);
      return;
    }

    function update() {
      setRemainingSeconds(secondsRemaining(booking!.expiresAt, serverOffset));
    }

    update();
    const interval = window.setInterval(update, 1_000);
    return () => window.clearInterval(interval);
  }, [booking, serverOffset]);

  const holdExpired = booking?.status === 'PENDING_PAYMENT' && remainingSeconds <= 0;
  const seatLabel = useMemo(() => {
    if (!booking) return '';
    return `${booking.seatCount} ${booking.seatCount === 1 ? 'seat' : 'seats'}`;
  }, [booking]);

  if (loading) return <DetailSkeleton />;

  if (!id || notFoundState) {
    return (
      <div className="mx-auto flex min-h-[70svh] max-w-3xl flex-col justify-center px-5 py-20 sm:px-8">
        <p className="eyebrow">Booking</p>
        <h1 className="mt-3 font-display text-[42px] font-extrabold leading-[1] tracking-[-0.045em] text-ink-950 sm:text-[54px]">
          This booking is not here.
        </h1>
        <p className="mt-4 max-w-lg text-[13px] leading-6 text-ink-600">
          The link may be old, or the booking belongs to another account. Your own bookings are
          always listed in one place.
        </p>
        <Link to="/bookings" className={`${buttonStyles({ size: 'md' })} mt-7 self-start`}>
          <ArrowLeft size={14} />
          My bookings
        </Link>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="mx-auto flex min-h-[60svh] max-w-3xl flex-col justify-center px-5 py-20 sm:px-8">
        <p className="eyebrow">Booking</p>
        <h1 className="mt-3 font-display text-[38px] font-extrabold leading-[1] tracking-[-0.045em] text-ink-950">
          We lost this page for a second.
        </h1>
        <p className="mt-4 text-[13px] leading-6 text-danger-600">
          {error ?? 'Could not load this booking.'}
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className={buttonStyles({ size: 'md' })}
          >
            <RefreshCw size={14} />
            Try again
          </button>
          <Link to="/bookings" className={buttonStyles({ variant: 'secondary', size: 'md' })}>
            Back to bookings
          </Link>
        </div>
      </div>
    );
  }

  const confirmed = booking.status === 'CONFIRMED';
  const canPay = booking.status === 'PENDING_PAYMENT' && checkout !== null && !holdExpired;

  return (
    <div className="bg-canvas">
      <section className="border-b border-line bg-surface">
        <div className="mx-auto max-w-7xl px-5 pb-8 pt-8 sm:px-8 sm:pb-10 sm:pt-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/bookings"
              className="inline-flex items-center gap-2 text-[11px] font-medium text-ink-500 transition-colors hover:text-action-hover"
            >
              <ArrowLeft size={13} />
              All bookings
            </Link>
            <span className="rounded-full border border-line bg-canvas px-3 py-1.5 text-[10px] font-semibold text-ink-500">
              {booking.reference}
            </span>
          </div>

          <div className="mt-6 flex flex-wrap items-start justify-between gap-6">
            <div className="flex min-w-0 items-start gap-4 sm:gap-5">
              <div className="relative hidden h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-surface-soft sm:block">
                {booking.event.imageUrl ? (
                  <img
                    src={booking.event.imageUrl}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-night text-white/60">
                    <Ticket size={20} />
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <p className="eyebrow">Booking · {seatLabel}</p>
                <h1 className="mt-2 font-display text-[clamp(2.1rem,4.6vw,3.6rem)] font-extrabold leading-[1] tracking-[-0.05em] text-ink-950">
                  {booking.event.title}
                </h1>
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] font-medium text-ink-500">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays size={12} className="text-accent-strong" />
                    {formatEventDateLong(booking.event.startsAt, booking.event.timezone)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin size={12} className="text-accent-strong" />
                    {booking.event.venueName}, {booking.event.city}
                  </span>
                </div>
              </div>
            </div>
            <BookingStatusBadge status={booking.status} />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-5">
            {confirmed ? (
              <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
                  <div>
                    <p className="text-[10px] font-semibold text-action-hover">Entry passes</p>
                    <h2 className="mt-1 font-display text-[24px] font-extrabold leading-none tracking-[-0.03em] text-ink-950">
                      {booking.tickets.length} QR {booking.tickets.length === 1 ? 'ticket' : 'tickets'}
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-success-100 px-2.5 py-1 text-[10px] font-semibold text-success-700">
                    <Check size={11} />
                    Paid · test mode
                  </span>
                </div>

                <div className="divide-y divide-line">
                  {booking.tickets.map((ticket) => (
                    <Link
                      key={ticket.id}
                      to={`/tickets/${ticket.id}`}
                      className="group flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-surface-soft/60 sm:px-6"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-action text-[10px] font-bold text-on-action">
                          {ticket.seat.rowLabel}
                        </span>
                        <div>
                          <p className="text-[12px] font-semibold text-ink-900">
                            {ticket.seat.sectionName} · Row {ticket.seat.rowLabel} · Seat{' '}
                            {ticket.seat.seatNumber}
                          </p>
                          <p className="mt-0.5 text-[10px] text-ink-400">
                            Issued {new Date(ticket.issuedAt).toLocaleString('en-IN')} · QR v
                            {ticket.qrVersion}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <TicketStatusBadge status={ticket.status} />
                        <ArrowUpRight
                          size={15}
                          className="text-ink-300 transition-colors group-hover:text-action-hover"
                        />
                      </div>
                    </Link>
                  ))}
                </div>

                <div className="border-t border-dashed border-line-strong bg-canvas/60 px-5 py-3.5 sm:px-6">
                  <p className="text-[11px] leading-5 text-ink-500">
                    Open each ticket for its signed QR code. The door verifies the code online and
                    redeems it once — a screenshot works, a duplicate does not.
                  </p>
                </div>
              </section>
            ) : booking.status === 'PAYMENT_REVIEW' ? (
              <section className="rounded-2xl border border-danger-500/25 bg-danger-100 p-6">
                <div className="flex items-start gap-3">
                  <AlertTriangle size={18} className="mt-0.5 shrink-0 text-danger-600" />
                  <div>
                    <p className="text-[10px] font-semibold text-danger-600">Payment under review</p>
                    <h2 className="mt-2 font-display text-[26px] font-bold tracking-[-0.03em] text-ink-950">
                      No tickets have been issued.
                    </h2>
                    <p className="mt-2 max-w-xl text-[12px] leading-6 text-ink-700">
                      A captured payment could not be matched safely to these seats, or the amount
                      or currency did not match. The payment is flagged for refund review instead of
                      risking a double booking.
                    </p>
                    <p className="mt-3 text-[10px] font-medium text-ink-500">
                      Reference {booking.reference} · Support can reconcile this record
                    </p>
                  </div>
                </div>
              </section>
            ) : booking.status === 'PENDING_PAYMENT' ? (
              <section className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p
                      className={cn(
                        'text-[10px] font-semibold',
                        canPay ? 'text-amber-600' : 'text-ink-500',
                      )}
                    >
                      {canPay ? 'Awaiting payment' : 'Checkout closed'}
                    </p>
                    <h2 className="mt-2 font-display text-[26px] font-bold leading-tight tracking-[-0.03em] text-ink-950">
                      {canPay ? 'Your seats are still held.' : 'This hold has ended.'}
                    </h2>
                    <p className="mt-2 max-w-lg text-[12px] leading-6 text-ink-600">
                      {canPay
                        ? 'Complete the test payment before the timer reaches zero. Tickets are issued only after the server verifies the payment signature and amount.'
                        : 'The payment window expired, so the seats were released. Nothing was charged from this booking.'}
                    </p>
                  </div>
                  {canPay ? (
                    <div
                      role="timer"
                      aria-label={`Payment window closes in ${formatCountdown(remainingSeconds)}`}
                      className={cn(
                        'rounded-xl px-4 py-3 text-right text-on-action',
                        remainingSeconds <= 60 ? 'bg-danger-500' : 'bg-action',
                      )}
                    >
                      <p className="text-[9px] font-medium text-on-action/65">Time left</p>
                      <p className="tabular mt-0.5 font-display text-[28px] font-extrabold leading-none tracking-[-0.04em]">
                        {formatCountdown(remainingSeconds)}
                      </p>
                    </div>
                  ) : null}
                </div>

                <div className="mt-5 flex flex-wrap gap-2.5 border-t border-line pt-5">
                  {canPay ? (
                    <Link to={`/checkout/${booking.id}`} className={buttonStyles({ size: 'md' })}>
                      <CreditCard size={14} />
                      Complete payment
                    </Link>
                  ) : (
                    <Link
                      to={`/events/${booking.event.id}/seats`}
                      className={buttonStyles({ size: 'md' })}
                    >
                      Choose seats again
                      <ArrowUpRight size={14} />
                    </Link>
                  )}
                  <Link
                    to={`/events/${booking.event.id}`}
                    className={buttonStyles({ variant: 'secondary', size: 'md' })}
                  >
                    View event
                  </Link>
                </div>
              </section>
            ) : (
              <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
                <p className="text-[10px] font-semibold text-ink-500">
                  {booking.status === 'EXPIRED' ? 'Expired' : 'Cancelled'}
                </p>
                <h2 className="mt-2 font-display text-[26px] font-bold tracking-[-0.03em] text-ink-950">
                  This booking never became a ticket.
                </h2>
                <p className="mt-2 max-w-lg text-[12px] leading-6 text-ink-600">
                  Seats from an expired checkout return to the floor plan automatically. You can
                  pick new seats whenever the event is still on sale.
                </p>
                <Link
                  to={`/events/${booking.event.id}/seats`}
                  className={`${buttonStyles({ size: 'md' })} mt-5`}
                >
                  Choose seats
                  <ArrowUpRight size={14} />
                </Link>
              </section>
            )}

            <section className="overflow-hidden rounded-2xl border border-line bg-surface">
              <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5 sm:px-6">
                <p className="text-[11px] font-semibold text-ink-500">Seats in this booking</p>
                <span className="text-[10px] text-ink-400">{booking.seatCount} total</span>
              </div>
              <ul className="divide-y divide-line">
                {booking.seats.map((seat) => (
                  <li
                    key={seat.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-6"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-soft text-[10px] font-bold text-ink-700">
                        {seat.rowLabel}
                      </span>
                      <div>
                        <p className="text-[12px] font-semibold text-ink-900">
                          {seat.sectionName} · Seat {seat.seatNumber}
                        </p>
                        <p className="mt-0.5 text-[10px] text-ink-400">
                          Seat ID {seat.id.slice(0, 8)}
                        </p>
                      </div>
                    </div>
                    <span className="tabular text-[12px] font-semibold text-ink-700">
                      {formatMoney(seat.priceMinor, seat.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <aside className="h-fit space-y-4 lg:sticky lg:top-24">
            <div className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
              <p className="text-[11px] font-semibold text-ink-500">Booking summary</p>
              <dl className="mt-4 space-y-3 text-[12px]">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-ink-500">Reference</dt>
                  <dd className="text-right font-semibold text-ink-900">{booking.reference}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-ink-500">Seats</dt>
                  <dd className="font-semibold text-ink-900">{booking.seatCount}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-ink-500">Tickets</dt>
                  <dd className="font-semibold text-ink-900">{booking.ticketCount}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-ink-500">Payment</dt>
                  <dd className="font-semibold text-ink-900">
                    {booking.paymentStatus
                      ? paymentStatusLabels[booking.paymentStatus]
                      : 'Not started'}
                  </dd>
                </div>
                <div className="flex items-end justify-between gap-4 border-t border-line pt-3">
                  <dt className="text-[10px] font-semibold text-ink-500">Total</dt>
                  <dd className="tabular font-display text-[28px] font-extrabold leading-none tracking-[-0.04em] text-ink-950">
                    {formatMoney(booking.amountMinor, booking.currency)}
                  </dd>
                </div>
              </dl>

              {confirmed ? (
                <div className="mt-5 flex items-start gap-2 rounded-xl bg-success-100 px-3.5 py-3">
                  <Check size={14} className="mt-0.5 shrink-0 text-success-700" />
                  <p className="text-[11px] leading-5 text-success-700">
                    Confirmed{' '}
                    {booking.confirmedAt
                      ? new Date(booking.confirmedAt).toLocaleString('en-IN')
                      : 'after verified payment'}
                    . Keep the QR tickets handy at the door.
                  </p>
                </div>
              ) : null}

              {booking.status === 'PENDING_PAYMENT' ? (
                <div className="mt-5 flex items-start gap-2 rounded-xl bg-amber-100 px-3.5 py-3">
                  <Clock3 size={14} className="mt-0.5 shrink-0 text-amber-600" />
                  <p className="text-[11px] leading-5 text-amber-600">
                    Payment window closes at{' '}
                    {new Date(booking.expiresAt).toLocaleTimeString('en-IN', {
                      hour: 'numeric',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                    .
                  </p>
                </div>
              ) : null}
            </div>

            <div className="rounded-2xl border border-dashed border-line-strong px-5 py-4">
              <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-ink-500">
                <ShieldCheck size={12} className="text-accent-strong" />
                Server-verified checkout
              </p>
              <p className="mt-2 text-[11px] leading-5 text-ink-500">
                Prices come from the database at checkout time. Signature, payment status, amount,
                and currency are verified before seats are allocated or QR codes are signed.
              </p>
            </div>

            {!confirmed ? (
              <Link
                to={`/events/${booking.event.id}`}
                className={buttonStyles({ variant: 'secondary', size: 'sm', className: 'w-full' })}
              >
                Back to event
                <Ticket size={13} />
              </Link>
            ) : null}
          </aside>
        </div>
      </section>
    </div>
  );
}
