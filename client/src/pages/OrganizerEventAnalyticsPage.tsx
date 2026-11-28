import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Banknote,
  RefreshCw,
  ScanLine,
  Settings2,
  Ticket,
  UsersRound,
} from 'lucide-react';
import type { OrganizerEventAnalytics } from '@eventsync/shared';
import { PaperNotice } from '../components/paper/PaperNotice';
import { buttonStyles } from '../components/ui/button-styles';
import { BookingStatusBadge } from '../features/bookings/BookingStatusBadge';
import { EventStatusBadge } from '../features/events/EventStatusBadge';
import { OrganizerLayout } from '../features/events/OrganizerLayout';
import { formatDateTime, formatEventDateLong, formatMoney } from '../features/events/event-format';
import { getOrganizerEventAnalytics } from '../features/organizer-dashboard/organizer-dashboard-api';
import { PaymentStatusBadge } from '../features/payments/PaymentStatusBadge';
import { TicketStatusBadge } from '../features/tickets/TicketStatusBadge';
import { ApiError } from '../lib/api';
import { cn } from '../lib/cn';

function AnalyticsSkeleton() {
  return (
    <div className="animate-pulse space-y-5" aria-hidden="true">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="h-[118px] rounded-2xl border border-line bg-surface-soft" />
        ))}
      </div>
      <div className="h-64 rounded-2xl border border-line bg-surface-soft" />
      <div className="h-64 rounded-2xl border border-line bg-surface-soft" />
    </div>
  );
}

function MetricCard({
  label,
  value,
  hint,
  icon,
  accent = false,
}: {
  label: string;
  value: ReactNode;
  hint: ReactNode;
  icon: ReactNode;
  accent?: boolean;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border p-5',
        accent
          ? 'border-action bg-action text-on-action shadow-[var(--shadow-card)]'
          : 'border-line bg-surface shadow-[var(--shadow-card)]',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className={cn('text-[11px] font-medium', accent ? 'text-on-action/60' : 'text-ink-500')}>
          {label}
        </p>
        <span
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
            accent ? 'bg-on-action/10 text-on-action' : 'bg-accent-wash-soft text-action-hover',
          )}
        >
          {icon}
        </span>
      </div>
      <p
        className={cn(
          'tabular mt-3 font-display text-[28px] font-extrabold leading-none tracking-[-0.04em]',
          accent ? 'text-on-action' : 'text-ink-950',
        )}
      >
        {value}
      </p>
      <p className={cn('mt-2 text-[10px]', accent ? 'text-on-action/50' : 'text-ink-400')}>
        {hint}
      </p>
    </div>
  );
}

export function OrganizerEventAnalyticsPage() {
  const { id } = useParams<{ id: string }>();
  const [analytics, setAnalytics] = useState<OrganizerEventAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      if (!id) return;
      setLoading(true);
      setError(null);
      setNotFound(false);

      try {
        const response = await getOrganizerEventAnalytics(id);
        if (active) setAnalytics(response);
      } catch (caught) {
        if (!active) return;

        if (caught instanceof ApiError && caught.status === 404) {
          setNotFound(true);
        } else {
          setError(
            caught instanceof ApiError
              ? caught.message
              : 'Could not load analytics for this event.',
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

  if (notFound) {
    return (
      <OrganizerLayout
        eyebrow="Event analytics"
        title="That room is not yours."
        description="The event may have been removed, or it belongs to a different organizer."
        backTo="/organizer/events"
        backLabel="All events"
      >
        <Link to="/organizer/events" className={buttonStyles({ size: 'md' })}>
          <ArrowLeft size={14} />
          Back to your events
        </Link>
      </OrganizerLayout>
    );
  }

  const summary = analytics?.summary;

  return (
    <OrganizerLayout
      eyebrow="Event analytics"
      backTo="/organizer/events"
      backLabel="All events"
      title={analytics?.event.title ?? 'Reading the room'}
      description={
        analytics
          ? `${formatEventDateLong(analytics.event.startsAt)} · ${analytics.event.venueName}, ${analytics.event.city}`
          : 'Live bookings, seat sell-through, and door redemption for this event.'
      }
      actions={
        analytics ? (
          <>
            <EventStatusBadge status={analytics.event.status} />
            <Link
              to={`/organizer/events/${analytics.event.id}`}
              className={buttonStyles({ variant: 'secondary', size: 'sm' })}
            >
              <Settings2 size={13} />
              Manage event
            </Link>
          </>
        ) : null
      }
    >
      {loading ? (
        <AnalyticsSkeleton />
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
      ) : analytics && summary ? (
        <div className="space-y-6">
          <section aria-labelledby="analytics-summary">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="analytics-summary" className="text-[12px] font-semibold text-ink-700">
                Captured for this room
              </h2>
              <p className="text-[10px] text-ink-400">
                Updated {formatDateTime(analytics.generatedAt)}
              </p>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Captured revenue"
                value={formatMoney(summary.revenueMinor, summary.currency)}
                hint="Confirmed, captured payments"
                icon={<Banknote size={16} />}
                accent
              />
              <MetricCard
                label="Seats sold"
                value={`${summary.seatsSold} / ${summary.capacity}`}
                hint={`${summary.sellThroughPct}% sell-through`}
                icon={<UsersRound size={16} />}
              />
              <MetricCard
                label="Confirmed bookings"
                value={summary.confirmedBookings}
                hint={`${summary.pendingBookings} awaiting payment`}
                icon={<Ticket size={16} />}
              />
              <MetricCard
                label="Tickets redeemed"
                value={`${summary.ticketsRedeemed} / ${summary.ticketsIssued}`}
                hint={`${summary.ticketsValid} still valid at the door`}
                icon={<ScanLine size={16} />}
              />
            </div>

            {summary.reviewBookings > 0 ? (
              <PaperNotice tone="warning" className="mt-3">
                {summary.reviewBookings}{' '}
                {summary.reviewBookings === 1 ? 'booking is' : 'bookings are'} in payment review.
                These seats are not counted as sold or confirmed until an admin confirms the payment
                outcome.
              </PaperNotice>
            ) : null}
          </section>

          <section
            aria-labelledby="section-performance"
            className="rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div>
                <h2
                  id="section-performance"
                  className="font-display text-[18px] font-bold tracking-[-0.025em] text-ink-950"
                >
                  Section performance
                </h2>
                <p className="mt-0.5 text-[11px] text-ink-500">
                  {analytics.sections.length}{' '}
                  {analytics.sections.length === 1 ? 'section' : 'sections'} · price, capacity and
                  sell-through
                </p>
              </div>
            </div>

            {analytics.sections.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-[12px] text-ink-500">This room has no seat sections.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left">
                  <caption className="sr-only">
                    Seat sections with price, capacity, sold seats, and sell-through
                  </caption>
                  <thead>
                    <tr className="border-b border-line">
                      {['Section', 'Price', 'Capacity', 'Sold', 'Available', 'Sell-through'].map(
                        (heading) => (
                          <th
                            key={heading}
                            scope="col"
                            className="px-3 py-2.5 text-[9px] font-semibold text-ink-400 first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6"
                          >
                            {heading}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {analytics.sections.map((section) => (
                      <tr key={section.id} className="transition-colors hover:bg-surface-soft/50">
                        <td className="px-3 py-3.5 font-display text-[14px] font-bold tracking-[-0.02em] text-ink-950 first:pl-5 sm:first:pl-6">
                          {section.name}
                        </td>
                        <td className="tabular px-3 py-3.5 text-[11px] font-medium text-ink-700">
                          {formatMoney(section.priceMinor, section.currency)}
                        </td>
                        <td className="tabular px-3 py-3.5 text-[11px] text-ink-600">
                          {section.seatCount}
                        </td>
                        <td className="tabular px-3 py-3.5 text-[11px] text-ink-600">
                          {section.sold}
                        </td>
                        <td className="tabular px-3 py-3.5 text-[11px] text-ink-600">
                          {section.available}
                        </td>
                        <td className="px-3 py-3.5 last:pr-5 sm:last:pr-6">
                          <div className="flex items-center gap-3">
                            <div
                              className="h-1.5 w-28 overflow-hidden rounded-full bg-surface-soft"
                              role="img"
                              aria-label={`${section.sellThroughPct}% of ${section.name} seats sold`}
                            >
                              <div
                                className={cn(
                                  'h-full rounded-full',
                                  section.sellThroughPct >= 75 ? 'bg-action' : 'bg-action/55',
                                )}
                                style={{ width: `${Math.min(100, section.sellThroughPct)}%` }}
                              />
                            </div>
                            <span className="tabular text-[10px] font-semibold text-ink-500">
                              {section.sellThroughPct}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section
            aria-labelledby="analytics-bookings"
            className="rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div>
                <h2
                  id="analytics-bookings"
                  className="font-display text-[18px] font-bold tracking-[-0.025em] text-ink-950"
                >
                  Bookings
                </h2>
                <p className="mt-0.5 text-[11px] text-ink-500">Newest first</p>
              </div>
              <span className="rounded-full bg-surface-soft px-2.5 py-1 text-[10px] font-semibold text-ink-500">
                {analytics.bookings.length} shown
              </span>
            </div>

            {analytics.bookings.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-[12px] text-ink-500">No bookings for this event yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] border-collapse text-left">
                  <caption className="sr-only">
                    Bookings for this event with customer, payment, seat, and ticket details
                  </caption>
                  <thead>
                    <tr className="border-b border-line">
                      {[
                        'Reference',
                        'Customer',
                        'Status',
                        'Payment',
                        'Seats',
                        'Tickets',
                        'Amount',
                        'Placed',
                      ].map((heading) => (
                        <th
                          key={heading}
                          scope="col"
                          className="px-3 py-2.5 text-[9px] font-semibold text-ink-400 first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6"
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {analytics.bookings.map((booking) => (
                      <tr
                        key={booking.id}
                        className="align-top transition-colors hover:bg-surface-soft/50"
                      >
                        <td className="px-3 py-3 first:pl-5 sm:first:pl-6">
                          <span className="tabular text-[10px] font-semibold text-ink-800">
                            {booking.reference}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <p className="text-[11px] font-medium text-ink-800">
                            {booking.customer.name}
                          </p>
                          <p className="mt-0.5 text-[10px] text-ink-400">
                            {booking.customer.email}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <BookingStatusBadge status={booking.status} variant="paper" />
                        </td>
                        <td className="px-3 py-3">
                          {booking.paymentStatus ? (
                            <PaymentStatusBadge status={booking.paymentStatus} />
                          ) : (
                            <span className="text-[10px] text-ink-300">—</span>
                          )}
                        </td>
                        <td className="tabular px-3 py-3 text-[11px] text-ink-600">
                          {booking.seatCount}
                        </td>
                        <td className="tabular px-3 py-3 text-[11px] text-ink-600">
                          {booking.ticketCount} · {booking.ticketsRedeemed} redeemed
                        </td>
                        <td className="tabular px-3 py-3 text-[11px] font-medium text-ink-800">
                          {formatMoney(booking.amountMinor, booking.currency)}
                        </td>
                        <td className="px-3 py-3 text-[10px] text-ink-400 last:pr-5 sm:last:pr-6">
                          {formatDateTime(booking.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section
            aria-labelledby="attendees"
            className="rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div>
                <h2
                  id="attendees"
                  className="font-display text-[18px] font-bold tracking-[-0.025em] text-ink-950"
                >
                  Attendees
                </h2>
                <p className="mt-0.5 text-[11px] text-ink-500">Newest issue first</p>
              </div>
              <span className="rounded-full bg-surface-soft px-2.5 py-1 text-[10px] font-semibold text-ink-500">
                {analytics.attendees.length} tickets
              </span>
            </div>

            {analytics.attendees.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-[12px] text-ink-500">
                  Tickets appear here once a booking is confirmed.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse text-left">
                  <caption className="sr-only">
                    Issued tickets with attendee, seat, booking reference, and redemption time
                  </caption>
                  <thead>
                    <tr className="border-b border-line">
                      {['Ticket', 'Attendee', 'Seat', 'Booking', 'Issued', 'Redeemed'].map(
                        (heading) => (
                          <th
                            key={heading}
                            scope="col"
                            className="px-3 py-2.5 text-[9px] font-semibold text-ink-400 first:pl-5 last:pr-5 sm:first:pl-6 sm:last:pr-6"
                          >
                            {heading}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {analytics.attendees.map((attendee) => (
                      <tr
                        key={attendee.ticketId}
                        className="align-top transition-colors hover:bg-surface-soft/50"
                      >
                        <td className="px-3 py-3 first:pl-5 sm:first:pl-6">
                          <TicketStatusBadge status={attendee.status} />
                        </td>
                        <td className="px-3 py-3">
                          <p className="text-[11px] font-medium text-ink-800">
                            {attendee.customerName}
                          </p>
                          <p className="mt-0.5 text-[10px] text-ink-400">
                            {attendee.customerEmail}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="text-[11px] font-medium text-ink-700">
                            {attendee.sectionName}
                          </p>
                          <p className="mt-0.5 text-[10px] text-ink-400">{attendee.seatLabel}</p>
                        </td>
                        <td className="tabular px-3 py-3 text-[10px] text-ink-600">
                          {attendee.bookingReference}
                        </td>
                        <td className="px-3 py-3 text-[10px] text-ink-400">
                          {formatDateTime(attendee.issuedAt)}
                        </td>
                        <td className="px-3 py-3 text-[10px] text-ink-400 last:pr-5 sm:last:pr-6">
                          {attendee.redeemedAt ? formatDateTime(attendee.redeemedAt) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
            <Link
              to="/organizer/events"
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-500 transition-colors hover:text-action-hover"
            >
              <ArrowLeft size={12} />
              All events
            </Link>
            <Link
              to={`/events/${analytics.event.id}`}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-500 transition-colors hover:text-action-hover"
            >
              Customer page
              <ArrowUpRight size={12} />
            </Link>
          </div>
        </div>
      ) : null}
    </OrganizerLayout>
  );
}
