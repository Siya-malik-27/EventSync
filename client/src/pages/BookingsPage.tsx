import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarDays,
  CreditCard,
  MapPin,
  RefreshCw,
  Ticket,
} from 'lucide-react';
import type { BookingSummary } from '@eventsync/shared';
import { buttonStyles } from '../components/ui/button-styles';
import { BookingStatusBadge } from '../features/bookings/BookingStatusBadge';
import { listMyBookings } from '../features/bookings/booking-api';
import { formatEventDateLong, formatMoney } from '../features/events/event-format';
import { ApiError } from '../lib/api';
import { cn } from '../lib/cn';

function BookingSkeleton() {
  return (
    <div className="space-y-4">
      {[0, 1, 2].map((row) => (
        <div
          key={row}
          className="h-40 animate-pulse border border-ivory-100/10 bg-ink-900/50"
        />
      ))}
    </div>
  );
}

function bookingAction(booking: BookingSummary) {
  if (booking.status === 'PENDING_PAYMENT') {
    return { label: 'Complete payment', to: `/checkout/${booking.id}` };
  }

  if (booking.status === 'CONFIRMED') {
    return { label: 'View tickets', to: `/bookings/${booking.id}` };
  }

  return { label: 'View booking', to: `/bookings/${booking.id}` };
}

export function BookingsPage() {
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    listMyBookings()
      .then((response) => {
        if (!active) return;
        setBookings(response.bookings);
      })
      .catch((cause) => {
        if (!active) return;
        setError(
          cause instanceof ApiError
            ? cause.message
            : 'We could not load your bookings. Check your connection and try again.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  return (
    <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
      <div className="flex flex-col gap-6 border-b border-ivory-100/10 pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="eyebrow">Your bookings</p>
            <span className="border border-coral-500/40 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.18em] text-coral-400">
              M4 · Live
            </span>
          </div>
          <h1 className="mt-4 font-display text-[clamp(3rem,6vw,5.5rem)] leading-[0.92] tracking-[-0.045em] text-ivory-100">
            The stubs
            <br />
            <span className="italic text-coral-500">you own.</span>
          </h1>
          <p className="mt-5 max-w-xl text-[13px] leading-6 text-ivory-400">
            Payment is verified on the server before any ticket is issued. Confirmed tickets carry
            a signed QR code that can only be redeemed once at the door.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className={buttonStyles({ variant: 'secondary', size: 'sm' })}
          >
            <RefreshCw size={13} />
            Refresh
          </button>
          <Link to="/events" className={buttonStyles({ size: 'sm' })}>
            Find another room
            <ArrowUpRight size={13} />
          </Link>
        </div>
      </div>

      <div className="mt-10">
        {loading ? (
          <BookingSkeleton />
        ) : error ? (
          <div
            role="alert"
            className="border border-danger-400/40 bg-danger-400/5 px-5 py-6 text-danger-400"
          >
            <p className="font-mono text-[9px] uppercase tracking-[0.18em]">Could not load</p>
            <p className="mt-2 text-[13px] leading-6">{error}</p>
          </div>
        ) : bookings.length === 0 ? (
          <div className="border border-dashed border-ivory-100/20 px-6 py-16 text-center">
            <Ticket size={28} className="mx-auto text-coral-500" />
            <h2 className="mt-4 font-display text-3xl tracking-[-0.03em] text-ivory-100">
              No bookings yet.
            </h2>
            <p className="mx-auto mt-2 max-w-md text-[13px] leading-6 text-ivory-400">
              Choose a published event, pick your seats, and hold them while you pay. Confirmed
              tickets will appear here.
            </p>
            <Link to="/events" className={cn(buttonStyles({ size: 'md' }), 'mt-7 inline-flex')}>
              Browse events
              <ArrowUpRight size={14} />
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {bookings.map((booking) => {
              const action = bookingAction(booking);

              return (
                <article
                  key={booking.id}
                  className="group grid gap-0 border border-ivory-100/10 bg-ink-900/40 transition-colors hover:border-coral-500/30 lg:grid-cols-[190px_minmax(0,1fr)_220px]"
                >
                  <div className="relative hidden min-h-[176px] overflow-hidden border-r border-ivory-100/10 lg:block">
                    {booking.event.imageUrl ? (
                      <img
                        src={booking.event.imageUrl}
                        alt=""
                        className="h-full w-full object-cover opacity-80 transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="h-full w-full bg-[radial-gradient(circle_at_25%_20%,rgba(255,90,54,0.4),transparent_60%)]" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-ink-950/80 via-transparent" />
                    <p className="absolute bottom-4 left-4 font-mono text-[8px] uppercase tracking-[0.18em] text-ivory-200">
                      {booking.reference}
                    </p>
                  </div>

                  <div className="px-5 py-5 sm:px-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ivory-400 lg:hidden">
                          {booking.reference}
                        </p>
                        <h2 className="mt-1 truncate font-display text-2xl leading-none tracking-[-0.03em] text-ivory-100 sm:text-3xl">
                          {booking.event.title}
                        </h2>
                      </div>
                      <BookingStatusBadge status={booking.status} />
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[9px] uppercase tracking-[0.1em] text-ivory-400">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays size={12} className="text-coral-500" />
                        {formatEventDateLong(booking.event.startsAt, booking.event.timezone)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin size={12} className="text-coral-500" />
                        {booking.event.venueName}, {booking.event.city}
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 border-t border-ivory-100/10 pt-3 text-[11px] text-ivory-300">
                      <span>
                        {booking.seatCount} {booking.seatCount === 1 ? 'seat' : 'seats'}
                        {booking.seats.length > 0
                          ? ` · ${booking.seats
                              .slice(0, 3)
                              .map((seat) => `${seat.rowLabel}-${seat.seatNumber}`)
                              .join(', ')}${booking.seats.length > 3 ? '…' : ''}`
                          : ''}
                      </span>
                      <span className="text-ivory-400">
                        {booking.ticketCount > 0
                          ? `${booking.ticketCount} QR ${booking.ticketCount === 1 ? 'ticket' : 'tickets'} issued`
                          : 'No tickets issued yet'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-row items-center justify-between gap-4 border-t border-ivory-100/10 px-5 py-4 lg:flex-col lg:items-end lg:justify-center lg:border-l lg:border-t-0 lg:px-6">
                    <div className="text-right">
                      <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ivory-400">
                        Total
                      </p>
                      <p className="mt-1 font-display text-3xl leading-none tracking-[-0.03em] text-ivory-100">
                        {formatMoney(booking.amountMinor, booking.currency)}
                      </p>
                    </div>
                    <Link
                      to={action.to}
                      className={buttonStyles({
                        variant: booking.status === 'PENDING_PAYMENT' ? 'primary' : 'secondary',
                        size: 'sm',
                      })}
                    >
                      {booking.status === 'PENDING_PAYMENT' ? <CreditCard size={13} /> : null}
                      {action.label}
                      <ArrowUpRight size={13} />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <p className="mt-8 font-mono text-[8px] uppercase leading-5 tracking-[0.14em] text-ivory-400/60">
        Payments run in Razorpay test mode · No real money is captured · QR codes are verified
        online at the door
      </p>
    </div>
  );
}
