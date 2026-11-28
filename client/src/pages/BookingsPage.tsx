import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, CreditCard, MapPin, RefreshCw, Ticket } from 'lucide-react';
import type { BookingStatus, BookingSummary } from '@eventsync/shared';
import { buttonStyles } from '../components/ui/button-styles';
import { BookingStatusBadge } from '../features/bookings/BookingStatusBadge';
import { bookingStatusLabels } from '../features/bookings/booking-format';
import { listMyBookings } from '../features/bookings/booking-api';
import { formatEventDateLong, formatEventDay, formatMoney } from '../features/events/event-format';
import { ApiError } from '../lib/api';
import { cn } from '../lib/cn';

type FilterKey = 'all' | BookingStatus | 'ended';

const filters: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All bookings' },
  { key: 'CONFIRMED', label: bookingStatusLabels.CONFIRMED },
  { key: 'PENDING_PAYMENT', label: bookingStatusLabels.PENDING_PAYMENT },
  { key: 'PAYMENT_REVIEW', label: bookingStatusLabels.PAYMENT_REVIEW },
  { key: 'ended', label: 'Ended' },
];

function matchesFilter(booking: BookingSummary, filter: FilterKey): boolean {
  if (filter === 'all') return true;
  if (filter === 'ended') return booking.status === 'EXPIRED' || booking.status === 'CANCELLED';
  return booking.status === filter;
}

function BookingSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      {[0, 1, 2].map((row) => (
        <div
          key={row}
          className="h-[190px] animate-pulse rounded-2xl border border-line bg-surface-soft"
        />
      ))}
    </div>
  );
}

function bookingAction(booking: BookingSummary) {
  if (booking.status === 'PENDING_PAYMENT') {
    return { label: 'Complete payment', to: `/checkout/${booking.id}`, icon: CreditCard };
  }

  if (booking.status === 'CONFIRMED') {
    return { label: 'View tickets', to: `/bookings/${booking.id}`, icon: Ticket };
  }

  return { label: 'View booking', to: `/bookings/${booking.id}`, icon: ArrowUpRight };
}

export function BookingsPage() {
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState<FilterKey>('all');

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

  const counts = useMemo(() => {
    const next = new Map<FilterKey, number>();
    for (const item of filters) {
      next.set(item.key, bookings.filter((booking) => matchesFilter(booking, item.key)).length);
    }
    return next;
  }, [bookings]);

  const visibleBookings = useMemo(
    () => bookings.filter((booking) => matchesFilter(booking, filter)),
    [bookings, filter],
  );

  return (
    <div className="bg-canvas">
      <section className="border-b border-line bg-surface">
        <div className="mx-auto max-w-7xl px-5 pb-8 pt-10 sm:px-8 sm:pb-10 sm:pt-14">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="eyebrow">Your bookings</p>
              <h1 className="mt-2 font-display text-[38px] font-extrabold leading-[1] tracking-[-0.05em] text-ink-950 sm:text-[54px]">
                Every seat you own.
              </h1>
              <p className="mt-3 max-w-xl text-[13px] leading-6 text-ink-600">
                Tickets are issued once payment is confirmed. Every confirmed pass carries a QR
                entry code that works once at the door.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
                className={buttonStyles({ variant: 'secondary', size: 'sm' })}
              >
                <RefreshCw size={13} />
                Refresh
              </button>
              <Link to="/events" className={buttonStyles({ size: 'sm' })}>
                Find another event
                <ArrowUpRight size={13} />
              </Link>
            </div>
          </div>

          {!loading && !error && bookings.length > 0 ? (
            <div
              className="mt-7 flex flex-wrap gap-2 border-t border-line pt-5"
              role="tablist"
              aria-label="Filter bookings by status"
            >
              {filters.map((item) => {
                const isActive = filter === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setFilter(item.key)}
                    className={cn(
                      'shrink-0 rounded-full border px-3.5 py-1.5 text-[11px] font-semibold transition-colors',
                      isActive
                        ? 'border-action bg-action text-on-action'
                        : 'border-line bg-surface text-ink-600 hover:border-action-hover hover:text-action-hover',
                    )}
                  >
                    {item.label}
                    <span
                      className={cn(
                        'ml-1.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold',
                        isActive
                          ? 'bg-on-action/15 text-on-action'
                          : 'bg-surface-soft text-ink-500',
                      )}
                    >
                      {counts.get(item.key) ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
        {loading ? (
          <BookingSkeleton />
        ) : error ? (
          <div role="alert" className="rounded-2xl border border-danger-500/25 bg-danger-100 p-6">
            <p className="text-[10px] font-semibold text-danger-600">Could not load bookings</p>
            <p className="mt-2 text-[13px] leading-6 text-danger-600">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className={buttonStyles({ variant: 'secondary', size: 'sm', className: 'mt-4' })}
            >
              <RefreshCw size={14} />
              Try again
            </button>
          </div>
        ) : bookings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-16 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent-wash-soft text-action-hover">
              <Ticket size={22} />
            </div>
            <h2 className="mt-4 font-display text-[26px] font-bold tracking-[-0.03em] text-ink-950">
              No bookings yet.
            </h2>
            <p className="mx-auto mt-2 max-w-md text-[12px] leading-6 text-ink-500">
              Choose a published event, pick your seats, and hold them while you pay. Confirmed
              tickets appear here the moment payment is confirmed.
            </p>
            <Link to="/events" className={buttonStyles({ size: 'md', className: 'mt-6' })}>
              Browse events
              <ArrowUpRight size={14} />
            </Link>
          </div>
        ) : visibleBookings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
            <p className="font-display text-[24px] font-bold tracking-[-0.03em] text-ink-950">
              Nothing in this view.
            </p>
            <p className="mx-auto mt-2 max-w-sm text-[12px] leading-6 text-ink-500">
              You have {bookings.length} {bookings.length === 1 ? 'booking' : 'bookings'} in total,
              but none match this status.
            </p>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={buttonStyles({ variant: 'secondary', size: 'sm', className: 'mt-5' })}
            >
              Show all bookings
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleBookings.map((booking) => {
              const action = bookingAction(booking);
              const ActionIcon = action.icon;
              const day = formatEventDay(booking.event.startsAt, booking.event.timezone);
              const seats = booking.seats
                .slice(0, 3)
                .map((seat) => `${seat.rowLabel}-${seat.seatNumber}`)
                .join(', ');
              const moreSeats = booking.seats.length > 3;

              return (
                <article
                  key={booking.id}
                  className="group overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)] transition-colors hover:border-line-strong"
                >
                  <div className="grid lg:grid-cols-[220px_minmax(0,1fr)_230px]">
                    <Link
                      to={`/bookings/${booking.id}`}
                      className="relative block h-40 overflow-hidden bg-surface-soft sm:h-44 lg:h-auto"
                      aria-label={`Open booking for ${booking.event.title}`}
                    >
                      {booking.event.imageUrl ? (
                        <img
                          src={booking.event.imageUrl}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.04]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-night text-white/50">
                          <Ticket size={28} />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-linear-to-t from-black/55 via-black/5 to-transparent" />
                      <div className="absolute bottom-3 left-3 flex flex-col items-center rounded-xl bg-surface px-2.5 py-2 text-center shadow-sm">
                        <span className="tabular text-[16px] font-bold leading-none text-ink-950">
                          {day.day}
                        </span>
                        <span className="mt-0.5 text-[9px] font-bold tracking-[0.08em] text-ink-500">
                          {day.month}
                        </span>
                      </div>
                    </Link>

                    <div className="min-w-0 px-5 py-5 sm:px-6">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[10px] font-medium text-ink-400">
                            {booking.reference}
                          </p>
                          <h2 className="mt-1.5 truncate font-display text-[22px] font-extrabold leading-tight tracking-[-0.03em] text-ink-950 sm:text-[26px]">
                            <Link
                              to={`/bookings/${booking.id}`}
                              className="transition-colors hover:text-action-hover"
                            >
                              {booking.event.title}
                            </Link>
                          </h2>
                        </div>
                        <BookingStatusBadge status={booking.status} />
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-ink-500">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays size={12} className="text-accent-strong" />
                          {formatEventDateLong(booking.event.startsAt, booking.event.timezone)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin size={12} className="text-accent-strong" />
                          {booking.event.venueName}, {booking.event.city}
                        </span>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-3.5 text-[11px]">
                        <span className="font-medium text-ink-700">
                          {booking.seatCount} {booking.seatCount === 1 ? 'seat' : 'seats'}
                          {seats ? (
                            <span className="font-normal text-ink-500">
                              {' '}
                              · {seats}
                              {moreSeats ? '…' : ''}
                            </span>
                          ) : null}
                        </span>
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium',
                            booking.ticketCount > 0
                              ? 'bg-success-100 text-success-700'
                              : 'bg-surface-soft text-ink-500',
                          )}
                        >
                          <Ticket size={10} />
                          {booking.ticketCount > 0
                            ? `${booking.ticketCount} QR ${booking.ticketCount === 1 ? 'ticket' : 'tickets'}`
                            : 'No tickets issued'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-row items-center justify-between gap-4 border-t border-line px-5 py-4 sm:px-6 lg:flex-col lg:items-end lg:justify-center lg:border-l lg:border-t-0">
                      <div className="text-right">
                        <p className="text-[10px] font-medium text-ink-400">Total</p>
                        <p className="tabular mt-0.5 font-display text-[26px] font-extrabold leading-none tracking-[-0.04em] text-ink-950">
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
                        <ActionIcon size={13} />
                        {action.label}
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <p className="mt-8 text-[10px] leading-5 text-ink-400">
          Test payments only · No real money is charged · QR codes are checked online at the door
        </p>
      </section>
    </div>
  );
}
