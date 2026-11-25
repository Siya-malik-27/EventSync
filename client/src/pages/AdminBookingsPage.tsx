import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, RefreshCw, Search } from 'lucide-react';
import type {
  AdminBookingSummary,
  BookingStatus,
  PaymentStatus,
} from '@eventsync/shared';
import { PaperNotice } from '../components/paper/PaperNotice';
import { buttonStyles } from '../components/ui/button-styles';
import { AdminLayout } from '../features/admin/AdminLayout';
import { listAdminBookings } from '../features/admin/admin-api';
import { BookingStatusBadge } from '../features/bookings/BookingStatusBadge';
import { bookingStatusLabels, paymentStatusLabels } from '../features/bookings/booking-format';
import { formatDateTime, formatMoney } from '../features/events/event-format';
import { PaymentStatusBadge } from '../features/payments/PaymentStatusBadge';
import { ApiError } from '../lib/api';

const PAGE_SIZE = 25;

const bookingStatusOptions: BookingStatus[] = [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'PAYMENT_REVIEW',
  'EXPIRED',
  'CANCELLED',
];

const paymentStatusOptions: PaymentStatus[] = [
  'CREATED',
  'AUTHORIZED',
  'CAPTURED',
  'FAILED',
  'REFUND_REQUIRED',
  'REFUNDED',
];

function isBookingStatus(value: string | null): value is BookingStatus {
  return bookingStatusOptions.some((status) => status === value);
}

function isPaymentStatus(value: string | null): value is PaymentStatus {
  return paymentStatusOptions.some((status) => status === value);
}

export function AdminBookingsPage() {
  const [searchParams] = useSearchParams();
  const initialStatus = searchParams.get('status');
  const initialPaymentStatus = searchParams.get('paymentStatus');
  const [searchInput, setSearchInput] = useState(searchParams.get('q') ?? '');
  const [q, setQ] = useState(searchParams.get('q') ?? '');
  const [status, setStatus] = useState<'' | BookingStatus>(
    isBookingStatus(initialStatus) ? initialStatus : '',
  );
  const [paymentStatus, setPaymentStatus] = useState<'' | PaymentStatus>(
    isPaymentStatus(initialPaymentStatus) ? initialPaymentStatus : '',
  );
  const [offset, setOffset] = useState(0);
  const [bookings, setBookings] = useState<AdminBookingSummary[]>([]);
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
        const response = await listAdminBookings({
          q: q || undefined,
          status: status || undefined,
          paymentStatus: paymentStatus || undefined,
          limit: PAGE_SIZE,
          offset,
        });

        if (!active) return;
        setBookings(response.bookings);
        setTotal(response.total);
      } catch (caught) {
        if (active) {
          setError(
            caught instanceof ApiError
              ? caught.message
              : 'Could not load bookings right now.',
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
  }, [q, status, paymentStatus, offset, reloadKey]);

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOffset(0);
    setQ(searchInput.trim());
  }

  const rangeStart = total === 0 ? 0 : offset + 1;
  const rangeEnd = Math.min(offset + bookings.length, total);

  return (
    <AdminLayout
      title={
        <>
          Every booking,
          <br />
          <span className="italic text-coral-600">traceable.</span>
        </>
      }
      description="Search by reference, customer, or event. Open a booking to see its payment, seats, tickets, and complete audit trail before taking any action."
    >
      <form
        onSubmit={applySearch}
        className="grid gap-4 border-y border-ink-950/15 py-4 lg:grid-cols-[minmax(0,1fr)_190px_200px_auto] lg:items-end"
        role="search"
      >
        <div>
          <label
            htmlFor="admin-booking-search"
            className="block font-mono text-[9px] uppercase tracking-[0.18em] text-ink-950/55"
          >
            Search reference, customer, event
          </label>
          <div className="mt-2 flex items-center gap-2 border-b border-ink-950/20 focus-within:border-coral-500">
            <Search size={13} className="shrink-0 text-ink-950/35" aria-hidden="true" />
            <input
              id="admin-booking-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="e.g. ES-… or asha@example.com"
              className="w-full bg-transparent py-2.5 text-[13px] text-ink-950 outline-none placeholder:text-ink-950/30"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="admin-booking-status"
            className="block font-mono text-[9px] uppercase tracking-[0.18em] text-ink-950/55"
          >
            Booking status
          </label>
          <select
            id="admin-booking-status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as '' | BookingStatus);
              setOffset(0);
            }}
            className="mt-2 w-full border-b border-ink-950/20 bg-transparent py-2.5 text-[13px] text-ink-950 outline-none focus:border-coral-500"
          >
            <option value="">All statuses</option>
            {bookingStatusOptions.map((option) => (
              <option key={option} value={option}>
                {bookingStatusLabels[option]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="admin-booking-payment-status"
            className="block font-mono text-[9px] uppercase tracking-[0.18em] text-ink-950/55"
          >
            Payment status
          </label>
          <select
            id="admin-booking-payment-status"
            value={paymentStatus}
            onChange={(event) => {
              setPaymentStatus(event.target.value as '' | PaymentStatus);
              setOffset(0);
            }}
            className="mt-2 w-full border-b border-ink-950/20 bg-transparent py-2.5 text-[13px] text-ink-950 outline-none focus:border-coral-500"
          >
            <option value="">All payments</option>
            {paymentStatusOptions.map((option) => (
              <option key={option} value={option}>
                {paymentStatusLabels[option]}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          className="h-10 border border-ink-950 bg-ink-950 px-5 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-ivory-100 transition-colors hover:bg-ink-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral-500"
        >
          Apply filters
        </button>
      </form>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-ink-950/15 pb-3">
        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-950/50">
          {loading ? 'Loading bookings' : `${total} ${total === 1 ? 'booking' : 'bookings'}`}
        </p>
        <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/35">
          Showing {rangeStart}–{rangeEnd}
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
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="h-20 animate-pulse bg-ink-950/5" />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="mt-6 border border-dashed border-ink-950/20 px-6 py-14 text-center">
          <p className="font-display text-3xl tracking-[-0.03em]">No bookings match.</p>
          <p className="mt-3 text-[13px] text-ink-950/55">
            Try a broader search or clear the status filters.
          </p>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[1000px] border-collapse text-left">
            <caption className="sr-only">
              Bookings with customer, event, status, payment, seats, and amount
            </caption>
            <thead>
              <tr className="border-b border-ink-950/15">
                {[
                  'Reference',
                  'Customer',
                  'Event',
                  'Status',
                  'Payment',
                  'Seats',
                  'Amount',
                  '',
                ].map((heading, index) => (
                  <th
                    key={`${heading}-${index}`}
                    scope="col"
                    className="py-2 pr-4 font-mono text-[8px] font-semibold uppercase tracking-[0.16em] text-ink-950/40"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-950/10">
              {bookings.map((booking) => (
                <tr key={booking.id} className="align-middle">
                  <td className="py-3 pr-4">
                    <p className="font-mono text-[10px] font-semibold tracking-[0.06em] text-ink-950">
                      {booking.reference}
                    </p>
                    <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.06em] text-ink-950/40">
                      {formatDateTime(booking.createdAt)}
                    </p>
                  </td>
                  <td className="py-3 pr-4">
                    <p className="text-[11px] text-ink-950/70">{booking.customer.name}</p>
                    <p className="mt-0.5 text-[10px] text-ink-950/40">
                      {booking.customer.email}
                    </p>
                  </td>
                  <td className="py-3 pr-4">
                    <p className="max-w-56 truncate text-[11px] text-ink-950/70">
                      {booking.event.title}
                    </p>
                    <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.06em] text-ink-950/40">
                      {booking.event.city}
                    </p>
                  </td>
                  <td className="py-3 pr-4">
                    <BookingStatusBadge status={booking.status} variant="paper" />
                  </td>
                  <td className="py-3 pr-4">
                    {booking.payment ? (
                      <PaymentStatusBadge status={booking.payment.status} />
                    ) : (
                      <span className="font-mono text-[9px] text-ink-950/30">No payment</span>
                    )}
                  </td>
                  <td className="py-3 pr-4 font-mono text-[10px] text-ink-950/60">
                    {booking.seatCount}
                    <span className="text-ink-950/35"> · {booking.ticketCount} tickets</span>
                  </td>
                  <td className="py-3 pr-4 font-mono text-[10px] text-ink-950/60">
                    {formatMoney(booking.amountMinor, booking.currency)}
                  </td>
                  <td className="py-3">
                    <Link
                      to={`/admin/bookings/${booking.id}`}
                      className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}
                      aria-label={`Open booking ${booking.reference}`}
                    >
                      Open
                      <ArrowUpRight size={12} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
