import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, RefreshCw, Search } from 'lucide-react';
import type { AdminBookingSummary, BookingStatus, PaymentStatus } from '@eventsync/shared';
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
            caught instanceof ApiError ? caught.message : 'Could not load bookings right now.',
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
      eyebrow="Booking ledger"
      title="Every booking, traceable."
      description="Search by reference, customer, or event. Open a booking to see its payment, seats, tickets, and complete audit trail before taking any action."
    >
      <form
        onSubmit={applySearch}
        className="rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5"
        role="search"
      >
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_190px_200px_auto] lg:items-end">
          <div>
            <label htmlFor="admin-booking-search" className="field-label">
              Search reference, customer, event
            </label>
            <div className="relative">
              <Search
                size={14}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400"
                aria-hidden="true"
              />
              <input
                id="admin-booking-search"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Reference, customer, or event"
                className="field-input pl-9"
              />
            </div>
          </div>

          <div>
            <label htmlFor="admin-booking-status" className="field-label">
              Booking status
            </label>
            <select
              id="admin-booking-status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as '' | BookingStatus);
                setOffset(0);
              }}
              className="field-input"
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
            <label htmlFor="admin-booking-payment-status" className="field-label">
              Payment status
            </label>
            <select
              id="admin-booking-payment-status"
              value={paymentStatus}
              onChange={(event) => {
                setPaymentStatus(event.target.value as '' | PaymentStatus);
                setOffset(0);
              }}
              className="field-input"
            >
              <option value="">All payments</option>
              {paymentStatusOptions.map((option) => (
                <option key={option} value={option}>
                  {paymentStatusLabels[option]}
                </option>
              ))}
            </select>
          </div>

          <button type="submit" className={buttonStyles({ size: 'md' })}>
            Apply filters
          </button>
        </div>
      </form>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[12px] font-semibold text-ink-700">
          {loading ? 'Loading bookings…' : `${total} ${total === 1 ? 'booking' : 'bookings'}`}
        </p>
        <p className="text-[10px] text-ink-400">
          Showing {rangeStart}–{rangeEnd}
        </p>
      </div>

      {error ? (
        <PaperNotice tone="error" className="mt-3">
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
        <div className="mt-3 space-y-2" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="h-20 animate-pulse rounded-xl border border-line bg-surface-soft"
            />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
          <p className="font-display text-[24px] font-bold tracking-[-0.03em] text-ink-950">
            No bookings match.
          </p>
          <p className="mt-2 text-[12px] text-ink-500">
            Try a broader search or clear the status filters.
          </p>
        </div>
      ) : (
        <div className="mt-3 overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] border-collapse text-left">
              <caption className="sr-only">
                Bookings with customer, event, status, payment, seats, and amount
              </caption>
              <thead>
                <tr className="border-b border-line">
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
                      className="px-3 py-2.5 text-[9px] font-semibold text-ink-400 first:pl-5 last:pr-5"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {bookings.map((booking) => (
                  <tr
                    key={booking.id}
                    className="align-middle transition-colors hover:bg-surface-soft/50"
                  >
                    <td className="px-3 py-3.5 first:pl-5">
                      <p className="tabular text-[10px] font-semibold text-ink-900">
                        {booking.reference}
                      </p>
                      <p className="mt-0.5 text-[9px] text-ink-400">
                        {formatDateTime(booking.createdAt)}
                      </p>
                    </td>
                    <td className="px-3 py-3.5">
                      <p className="text-[11px] font-medium text-ink-800">
                        {booking.customer.name}
                      </p>
                      <p className="mt-0.5 text-[10px] text-ink-400">{booking.customer.email}</p>
                    </td>
                    <td className="px-3 py-3.5">
                      <p className="max-w-56 truncate text-[11px] text-ink-700">
                        {booking.event.title}
                      </p>
                      <p className="mt-0.5 text-[9px] text-ink-400">{booking.event.city}</p>
                    </td>
                    <td className="px-3 py-3.5">
                      <BookingStatusBadge status={booking.status} variant="paper" />
                    </td>
                    <td className="px-3 py-3.5">
                      {booking.payment ? (
                        <PaymentStatusBadge status={booking.payment.status} />
                      ) : (
                        <span className="text-[10px] text-ink-300">No payment</span>
                      )}
                    </td>
                    <td className="tabular px-3 py-3.5 text-[11px] text-ink-600">
                      {booking.seatCount}
                      <span className="text-ink-300"> · {booking.ticketCount} tickets</span>
                    </td>
                    <td className="tabular px-3 py-3.5 text-[11px] font-medium text-ink-800">
                      {formatMoney(booking.amountMinor, booking.currency)}
                    </td>
                    <td className="px-3 py-3.5 last:pr-5">
                      <Link
                        to={`/admin/bookings/${booking.id}`}
                        className={buttonStyles({
                          variant: 'secondary',
                          size: 'sm',
                          className: 'h-8',
                        })}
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
