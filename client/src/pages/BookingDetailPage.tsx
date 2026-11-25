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
  Ticket,
} from 'lucide-react';
import type { BookingDetailResponse } from '@eventsync/shared';
import { buttonStyles } from '../components/ui/button-styles';
import { BookingStatusBadge } from '../features/bookings/BookingStatusBadge';
import { getBooking } from '../features/bookings/booking-api';
import { formatCountdown, paymentStatusLabels, secondsRemaining } from '../features/bookings/booking-format';
import { formatEventDateLong, formatMoney } from '../features/events/event-format';
import { ApiError } from '../lib/api';
import { cn } from '../lib/cn';

function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-7xl animate-pulse px-5 py-14 sm:px-8">
      <div className="h-3 w-32 bg-ink-800" />
      <div className="mt-6 h-14 w-2/3 max-w-2xl bg-ink-800" />
      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="h-80 bg-ink-900/60" />
        <div className="h-64 bg-ink-850" />
      </div>
    </div>
  );
}

const ticketStatusStyles = {
  VALID: 'border-coral-500/40 bg-coral-500/10 text-coral-400',
  REDEEMED: 'border-ivory-100/20 bg-ivory-100/5 text-ivory-300',
  VOID: 'border-danger-400/40 bg-danger-400/10 text-danger-400',
} as const;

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
        <h1 className="mt-4 font-display text-5xl leading-[0.92] tracking-[-0.04em] text-ivory-100 sm:text-6xl">
          This booking is not here.
        </h1>
        <p className="mt-5 max-w-lg text-[13px] leading-6 text-ivory-400">
          The link may be old, or the booking belongs to another account. Your own bookings are
          always listed in one place.
        </p>
        <Link to="/bookings" className={`${buttonStyles({ size: 'md' })} mt-8 self-start`}>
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
        <h1 className="mt-4 font-display text-5xl leading-[0.92] tracking-[-0.04em] text-ivory-100">
          We lost this page for a second.
        </h1>
        <p className="mt-4 text-[13px] leading-6 text-danger-400">
          {error ?? 'Could not load this booking.'}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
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
    <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/bookings"
          className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ivory-300 transition-colors hover:text-coral-400"
        >
          <ArrowLeft size={12} />
          All bookings
        </Link>
        <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-ivory-400">
          {booking.reference}
        </span>
      </div>

      <div className="mt-7 flex flex-wrap items-end justify-between gap-5 border-b border-ivory-100/10 pb-8">
        <div className="max-w-3xl">
          <p className="eyebrow">Booking · {seatLabel}</p>
          <h1 className="mt-3 font-display text-[clamp(2.6rem,5.2vw,4.8rem)] leading-[0.92] tracking-[-0.045em] text-ivory-100">
            {booking.event.title}
          </h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[9px] uppercase tracking-[0.1em] text-ivory-400">
            <span className="inline-flex items-center gap-2">
              <CalendarDays size={12} className="text-coral-500" />
              {formatEventDateLong(booking.event.startsAt, booking.event.timezone)}
            </span>
            <span className="inline-flex items-center gap-2">
              <MapPin size={12} className="text-coral-500" />
              {booking.event.venueName}, {booking.event.city}
            </span>
          </div>
        </div>
        <BookingStatusBadge status={booking.status} />
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          {confirmed ? (
            <section className="border border-ink-950/10 bg-ivory-100 text-ink-950">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-ink-950/20 px-6 py-5">
                <div>
                  <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-ink-950/50">
                    Entry passes
                  </p>
                  <h2 className="mt-1 font-display text-3xl leading-none tracking-[-0.03em]">
                    {booking.tickets.length} QR{' '}
                    {booking.tickets.length === 1 ? 'ticket' : 'tickets'}
                  </h2>
                </div>
                <span className="bg-coral-500 px-2.5 py-1 font-mono text-[8px] font-bold uppercase tracking-[0.16em]">
                  Paid · test mode
                </span>
              </div>

              <div className="divide-y divide-ink-950/10">
                {booking.tickets.map((ticket) => (
                  <Link
                    key={ticket.id}
                    to={`/tickets/${ticket.id}`}
                    className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-ink-950/[0.04]"
                  >
                    <div>
                      <p className="font-mono text-[11px] font-semibold">
                        {ticket.seat.sectionName} · Row {ticket.seat.rowLabel} · Seat{' '}
                        {ticket.seat.seatNumber}
                      </p>
                      <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/45">
                        Issued {new Date(ticket.issuedAt).toLocaleString('en-IN')} · QR v
                        {ticket.qrVersion}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          'border px-2 py-1 font-mono text-[8px] font-semibold uppercase tracking-[0.14em]',
                          ticketStatusStyles[ticket.status],
                        )}
                      >
                        {ticket.status}
                      </span>
                      <ArrowUpRight size={14} className="text-ink-950/50" />
                    </div>
                  </Link>
                ))}
              </div>

              <div className="border-t border-dashed border-ink-950/20 px-6 py-4">
                <p className="text-[11px] leading-5 text-ink-950/60">
                  Open each ticket for its signed QR code. The door verifies the code online and
                  redeems it once — a screenshot works, a duplicate does not.
                </p>
              </div>
            </section>
          ) : booking.status === 'PAYMENT_REVIEW' ? (
            <section className="border border-danger-400/40 bg-danger-400/5 p-6">
              <div className="flex items-start gap-3">
                <AlertTriangle size={18} className="mt-0.5 shrink-0 text-danger-400" />
                <div>
                  <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-danger-400">
                    Payment under review
                  </p>
                  <h2 className="mt-2 font-display text-3xl tracking-[-0.03em] text-ivory-100">
                    No tickets have been issued.
                  </h2>
                  <p className="mt-2 max-w-xl text-[12px] leading-6 text-ivory-300">
                    A captured payment could not be matched safely to these seats, or the amount
                    or currency did not match. The payment is flagged for refund review instead of
                    risking a double booking.
                  </p>
                  <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-ivory-400">
                    Reference {booking.reference} · Support can reconcile this record
                  </p>
                </div>
              </div>
            </section>
          ) : booking.status === 'PENDING_PAYMENT' ? (
            <section className="border border-ivory-100/10 bg-ink-900/40 p-6 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-coral-400">
                    {canPay ? 'Awaiting payment' : 'Checkout closed'}
                  </p>
                  <h2 className="mt-2 font-display text-3xl leading-none tracking-[-0.03em] text-ivory-100">
                    {canPay ? 'Your seats are still held.' : 'This hold has ended.'}
                  </h2>
                  <p className="mt-2 max-w-lg text-[12px] leading-6 text-ivory-400">
                    {canPay
                      ? 'Complete the test payment before the timer reaches zero. Tickets are issued only after the server verifies the payment signature and amount.'
                      : 'The payment window expired, so the seats were released. Nothing was charged from this booking.'}
                  </p>
                </div>
                {canPay ? (
                  <div className="border border-ivory-100/15 bg-ink-950/60 px-4 py-3 text-right">
                    <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ivory-400">
                      Time left
                    </p>
                    <p
                      className={cn(
                        'mt-1 font-display text-3xl leading-none tabular-nums',
                        remainingSeconds <= 60 ? 'text-danger-400' : 'text-coral-400',
                      )}
                    >
                      {formatCountdown(remainingSeconds)}
                    </p>
                  </div>
                ) : null}
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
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
            <section className="border border-ivory-100/10 bg-ink-900/40 p-6">
              <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ivory-400">
                {booking.status === 'EXPIRED' ? 'Expired' : 'Cancelled'}
              </p>
              <h2 className="mt-2 font-display text-3xl tracking-[-0.03em] text-ivory-100">
                This booking never became a ticket.
              </h2>
              <p className="mt-2 max-w-lg text-[12px] leading-6 text-ivory-400">
                Seats from an expired checkout return to the floor plan automatically. You can pick
                new seats whenever the event is still on sale.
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

          <section className="border border-ivory-100/10 bg-ink-900/40">
            <div className="border-b border-ivory-100/10 px-6 py-4">
              <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ivory-400">
                Seats in this booking
              </p>
            </div>
            <ul className="divide-y divide-ivory-100/10">
              {booking.seats.map((seat) => (
                <li
                  key={seat.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-6 py-3"
                >
                  <div>
                    <p className="font-mono text-[11px] text-ivory-100">
                      {seat.sectionName} · Row {seat.rowLabel} · Seat {seat.seatNumber}
                    </p>
                    <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ivory-400">
                      Seat ID {seat.id.slice(0, 8)}
                    </p>
                  </div>
                  <span className="font-mono text-[10px] text-ivory-300">
                    {formatMoney(seat.priceMinor, seat.currency)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="h-fit space-y-4 lg:sticky lg:top-24">
          <div className="border border-ivory-100/10 bg-ink-900/50 p-6">
            <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-ivory-400">
              Booking summary
            </p>
            <dl className="mt-5 space-y-3 text-[12px]">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-ivory-400">Reference</dt>
                <dd className="font-mono text-[10px] text-ivory-100">{booking.reference}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-ivory-400">Seats</dt>
                <dd className="font-mono text-[10px] text-ivory-100">{booking.seatCount}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-ivory-400">Tickets</dt>
                <dd className="font-mono text-[10px] text-ivory-100">{booking.ticketCount}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-ivory-400">Payment</dt>
                <dd className="font-mono text-[10px] text-ivory-100">
                  {booking.paymentStatus
                    ? paymentStatusLabels[booking.paymentStatus]
                    : 'Not started'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-ivory-100/10 pt-3">
                <dt className="text-ivory-400">Total</dt>
                <dd className="font-display text-3xl leading-none text-ivory-100">
                  {formatMoney(booking.amountMinor, booking.currency)}
                </dd>
              </div>
            </dl>

            {confirmed ? (
              <div className="mt-5 flex items-start gap-2 border border-coral-500/25 bg-coral-500/5 px-3 py-3">
                <Check size={14} className="mt-0.5 shrink-0 text-coral-400" />
                <p className="text-[11px] leading-5 text-ivory-300">
                  Confirmed{' '}
                  {booking.confirmedAt
                    ? new Date(booking.confirmedAt).toLocaleString('en-IN')
                    : 'after verified payment'}
                  . Keep the QR tickets handy at the door.
                </p>
              </div>
            ) : null}

            {booking.status === 'PENDING_PAYMENT' ? (
              <div className="mt-5 flex items-start gap-2 border border-amber-500/30 bg-amber-500/5 px-3 py-3">
                <Clock3 size={14} className="mt-0.5 shrink-0 text-amber-500" />
                <p className="text-[11px] leading-5 text-ivory-300">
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

          <div className="border border-dashed border-ivory-100/15 px-5 py-4">
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ivory-400">
              Server-verified checkout
            </p>
            <p className="mt-2 text-[11px] leading-5 text-ivory-400">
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
    </div>
  );
}
