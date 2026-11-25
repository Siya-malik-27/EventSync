import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, RefreshCw, Settings2 } from 'lucide-react';
import type { OrganizerEventAnalytics } from '@eventsync/shared';
import { PaperNotice } from '../components/paper/PaperNotice';
import { PaperStat } from '../components/paper/PaperStat';
import { buttonStyles } from '../components/ui/button-styles';
import { BookingStatusBadge } from '../features/bookings/BookingStatusBadge';
import { EventStatusBadge } from '../features/events/EventStatusBadge';
import { OrganizerLayout } from '../features/events/OrganizerLayout';
import {
  formatDateTime,
  formatEventDateLong,
  formatMoney,
} from '../features/events/event-format';
import { getOrganizerEventAnalytics } from '../features/organizer-dashboard/organizer-dashboard-api';
import { PaymentStatusBadge } from '../features/payments/PaymentStatusBadge';
import { TicketStatusBadge } from '../features/tickets/TicketStatusBadge';
import { ApiError } from '../lib/api';

function AnalyticsSkeleton() {
  return (
    <div className="animate-pulse space-y-10" aria-hidden="true">
      <div className="grid grid-cols-2 gap-px border border-ink-950/15 bg-ink-950/10 sm:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="h-28 bg-paper-100" />
        ))}
      </div>
      <div className="h-48 border border-ink-950/10 bg-ink-950/5" />
      <div className="h-64 border border-ink-950/10 bg-ink-950/5" />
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
        <Link to="/organizer/events" className={buttonStyles({ variant: 'paper', size: 'md' })}>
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
              className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}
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
            className="mt-3 inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] underline decoration-coral-500 underline-offset-4"
          >
            <RefreshCw size={11} />
            Try again
          </button>
        </PaperNotice>
      ) : analytics && summary ? (
        <div className="space-y-12">
          <section aria-labelledby="analytics-summary">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2
                id="analytics-summary"
                className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
              >
                Captured for this room
              </h2>
              <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/35">
                Generated {formatDateTime(analytics.generatedAt)}
              </p>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-px border border-ink-950/15 bg-ink-950/10 sm:grid-cols-4">
              <PaperStat
                label="Captured revenue"
                value={formatMoney(summary.revenueMinor, summary.currency)}
                hint="Confirmed, captured payments"
                accent
              />
              <PaperStat
                label="Seats sold"
                value={`${summary.seatsSold} / ${summary.capacity}`}
                hint={`${summary.sellThroughPct}% sell-through`}
              />
              <PaperStat
                label="Confirmed bookings"
                value={summary.confirmedBookings}
                hint={`${summary.pendingBookings} awaiting payment`}
              />
              <PaperStat
                label="Tickets redeemed"
                value={`${summary.ticketsRedeemed} / ${summary.ticketsIssued}`}
                hint={`${summary.ticketsValid} still valid at the door`}
              />
            </div>

            {summary.reviewBookings > 0 ? (
              <PaperNotice tone="warning" className="mt-4">
                {summary.reviewBookings}{' '}
                {summary.reviewBookings === 1 ? 'booking is' : 'bookings are'} in payment review.
                These seats are not counted as sold or confirmed until an admin verifies the
                provider outcome.
              </PaperNotice>
            ) : null}
          </section>

          <section aria-labelledby="section-performance">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-ink-950/15 pb-3">
              <h2
                id="section-performance"
                className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
              >
                Section performance
              </h2>
              <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/35">
                {analytics.sections.length}{' '}
                {analytics.sections.length === 1 ? 'section' : 'sections'}
              </p>
            </div>

            {analytics.sections.length === 0 ? (
              <p className="mt-6 border border-dashed border-ink-950/20 px-4 py-8 text-center font-mono text-[9px] uppercase tracking-[0.16em] text-ink-950/45">
                This room has no seat sections.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left">
                  <caption className="sr-only">
                    Seat sections with price, capacity, sold seats, and sell-through
                  </caption>
                  <thead>
                    <tr className="border-b border-ink-950/15">
                      {[
                        'Section',
                        'Price',
                        'Capacity',
                        'Sold',
                        'Available',
                        'Sell-through',
                      ].map((heading) => (
                        <th
                          key={heading}
                          scope="col"
                          className="py-2 pr-4 font-mono text-[8px] font-semibold uppercase tracking-[0.16em] text-ink-950/40"
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-950/10">
                    {analytics.sections.map((section) => (
                      <tr key={section.id}>
                        <td className="py-3 pr-4 font-display text-lg tracking-[-0.02em]">
                          {section.name}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[10px] text-ink-950/70">
                          {formatMoney(section.priceMinor, section.currency)}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[10px] text-ink-950/60">
                          {section.seatCount}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[10px] text-ink-950/60">
                          {section.sold}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[10px] text-ink-950/60">
                          {section.available}
                        </td>
                        <td className="py-3">
                          <div className="flex items-center gap-3">
                            <div
                              className="h-1 w-28 bg-ink-950/10"
                              role="img"
                              aria-label={`${section.sellThroughPct}% of ${section.name} seats sold`}
                            >
                              <div
                                className="h-full bg-coral-500"
                                style={{ width: `${Math.min(100, section.sellThroughPct)}%` }}
                              />
                            </div>
                            <span className="font-mono text-[9px] text-ink-950/50">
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

          <section aria-labelledby="analytics-bookings">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-ink-950/15 pb-3">
              <h2
                id="analytics-bookings"
                className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
              >
                Bookings
              </h2>
              <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/35">
                Newest first · showing {analytics.bookings.length}
              </p>
            </div>

            {analytics.bookings.length === 0 ? (
              <p className="mt-6 border border-dashed border-ink-950/20 px-4 py-8 text-center font-mono text-[9px] uppercase tracking-[0.16em] text-ink-950/45">
                No bookings for this event yet.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[860px] border-collapse text-left">
                  <caption className="sr-only">
                    Bookings for this event with customer, payment, seat, and ticket details
                  </caption>
                  <thead>
                    <tr className="border-b border-ink-950/15">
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
                          className="py-2 pr-4 font-mono text-[8px] font-semibold uppercase tracking-[0.16em] text-ink-950/40"
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-950/10">
                    {analytics.bookings.map((booking) => (
                      <tr key={booking.id} className="align-top">
                        <td className="py-3 pr-4 font-mono text-[10px] font-semibold tracking-[0.06em] text-ink-950">
                          {booking.reference}
                        </td>
                        <td className="py-3 pr-4">
                          <p className="text-[11px] text-ink-950/70">{booking.customer.name}</p>
                          <p className="mt-0.5 text-[10px] text-ink-950/40">
                            {booking.customer.email}
                          </p>
                        </td>
                        <td className="py-3 pr-4">
                          <BookingStatusBadge status={booking.status} variant="paper" />
                        </td>
                        <td className="py-3 pr-4">
                          {booking.paymentStatus ? (
                            <PaymentStatusBadge status={booking.paymentStatus} />
                          ) : (
                            <span className="font-mono text-[9px] text-ink-950/35">—</span>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[10px] text-ink-950/60">
                          {booking.seatCount}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[10px] text-ink-950/60">
                          {booking.ticketCount} · {booking.ticketsRedeemed} redeemed
                        </td>
                        <td className="py-3 pr-4 font-mono text-[10px] text-ink-950/70">
                          {formatMoney(booking.amountMinor, booking.currency)}
                        </td>
                        <td className="py-3 font-mono text-[9px] uppercase tracking-[0.06em] text-ink-950/40">
                          {formatDateTime(booking.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-labelledby="attendees">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-ink-950/15 pb-3">
              <h2
                id="attendees"
                className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
              >
                Attendees
              </h2>
              <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/35">
                Newest issue first · showing {analytics.attendees.length}
              </p>
            </div>

            {analytics.attendees.length === 0 ? (
              <p className="mt-6 border border-dashed border-ink-950/20 px-4 py-8 text-center font-mono text-[9px] uppercase tracking-[0.16em] text-ink-950/45">
                Tickets appear here once a booking is confirmed.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse text-left">
                  <caption className="sr-only">
                    Issued tickets with attendee, seat, booking reference, and redemption time
                  </caption>
                  <thead>
                    <tr className="border-b border-ink-950/15">
                      {[
                        'Ticket',
                        'Attendee',
                        'Seat',
                        'Booking',
                        'Issued',
                        'Redeemed',
                      ].map((heading) => (
                        <th
                          key={heading}
                          scope="col"
                          className="py-2 pr-4 font-mono text-[8px] font-semibold uppercase tracking-[0.16em] text-ink-950/40"
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-950/10">
                    {analytics.attendees.map((attendee) => (
                      <tr key={attendee.ticketId} className="align-top">
                        <td className="py-3 pr-4">
                          <TicketStatusBadge status={attendee.status} />
                        </td>
                        <td className="py-3 pr-4">
                          <p className="text-[11px] text-ink-950/70">{attendee.customerName}</p>
                          <p className="mt-0.5 text-[10px] text-ink-950/40">
                            {attendee.customerEmail}
                          </p>
                        </td>
                        <td className="py-3 pr-4">
                          <p className="font-mono text-[10px] text-ink-950/65">
                            {attendee.sectionName}
                          </p>
                          <p className="mt-0.5 font-mono text-[9px] text-ink-950/40">
                            {attendee.seatLabel}
                          </p>
                        </td>
                        <td className="py-3 pr-4 font-mono text-[10px] text-ink-950/60">
                          {attendee.bookingReference}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[9px] uppercase tracking-[0.06em] text-ink-950/40">
                          {formatDateTime(attendee.issuedAt)}
                        </td>
                        <td className="py-3 font-mono text-[9px] uppercase tracking-[0.06em] text-ink-950/40">
                          {attendee.redeemedAt ? formatDateTime(attendee.redeemedAt) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-ink-950/15 pt-6">
            <Link
              to="/organizer/events"
              className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-950/50 transition-colors hover:text-coral-600"
            >
              <ArrowLeft size={12} />
              All events
            </Link>
            <Link
              to={`/events/${analytics.event.id}`}
              className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-950/50 transition-colors hover:text-coral-600"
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
