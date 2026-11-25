import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarPlus, RefreshCw } from 'lucide-react';
import type { OrganizerDashboard } from '@eventsync/shared';
import { PaperNotice } from '../components/paper/PaperNotice';
import { PaperStat } from '../components/paper/PaperStat';
import { buttonStyles } from '../components/ui/button-styles';
import { BookingStatusBadge } from '../features/bookings/BookingStatusBadge';
import { EventStatusBadge } from '../features/events/EventStatusBadge';
import { OrganizerLayout } from '../features/events/OrganizerLayout';
import { formatEventDate, formatMoney, formatUpdatedAt } from '../features/events/event-format';
import { getOrganizerDashboard } from '../features/organizer-dashboard/organizer-dashboard-api';
import { PaymentStatusBadge } from '../features/payments/PaymentStatusBadge';
import { ApiError } from '../lib/api';

function DashboardSkeleton() {
  return (
    <div className="animate-pulse space-y-10" aria-hidden="true">
      <div className="grid grid-cols-2 gap-px border border-ink-950/15 bg-ink-950/10 sm:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="h-28 bg-paper-100" />
        ))}
      </div>
      <div className="h-72 border border-ink-950/10 bg-ink-950/5" />
      <div className="h-64 border border-ink-950/10 bg-ink-950/5" />
    </div>
  );
}

export function OrganizerDashboardPage() {
  const [dashboard, setDashboard] = useState<OrganizerDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const response = await getOrganizerDashboard();
        if (active) setDashboard(response);
      } catch (caught) {
        if (active) {
          setError(
            caught instanceof ApiError
              ? caught.message
              : 'Could not load your dashboard right now.',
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
  }, [reloadKey]);

  const totals = dashboard?.totals;

  return (
    <OrganizerLayout
      eyebrow="Organizer dashboard"
      backTo={null}
      title={
        <>
          Every seat,
          <br />
          <span className="italic text-coral-600">accounted for.</span>
        </>
      }
      description="Live totals from PostgreSQL: captured revenue, confirmed bookings, seat sell-through, and door redemptions across every room you own."
      actions={
        <>
          <Link
            to="/organizer/events"
            className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}
          >
            Manage events
            <ArrowUpRight size={13} />
          </Link>
          <Link
            to="/organizer/events/new"
            className={buttonStyles({ variant: 'paper', size: 'sm' })}
          >
            <CalendarPlus size={13} />
            Create event
          </Link>
        </>
      }
    >
      {loading ? (
        <DashboardSkeleton />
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
      ) : dashboard && totals ? (
        <div className="space-y-12">
          <section aria-labelledby="organizer-totals">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2
                id="organizer-totals"
                className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
              >
                Captured across all rooms
              </h2>
              <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/35">
                Generated {formatUpdatedAt(dashboard.generatedAt)}
              </p>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-px border border-ink-950/15 bg-ink-950/10 sm:grid-cols-4">
              <PaperStat
                label="Captured revenue"
                value={formatMoney(totals.revenueMinor, totals.currency)}
                hint="Paid, confirmed bookings only"
                accent
              />
              <PaperStat
                label="Seats sold"
                value={`${totals.seatsSold} / ${totals.capacity}`}
                hint={
                  totals.capacity > 0
                    ? `${Math.round((totals.seatsSold / totals.capacity) * 1_000) / 10}% sell-through`
                    : 'No seats shaped yet'
                }
              />
              <PaperStat
                label="Confirmed bookings"
                value={totals.confirmedBookings}
                hint={`${totals.pendingBookings} awaiting payment`}
              />
              <PaperStat
                label="Tickets redeemed"
                value={`${totals.ticketsRedeemed} / ${totals.ticketsIssued}`}
                hint={`${totals.ticketsValid} still valid at the door`}
              />
            </div>

            <div className="grid grid-cols-2 gap-px border-x border-b border-ink-950/15 bg-ink-950/10 sm:grid-cols-4">
              {[
                ['Events', totals.eventCount],
                ['Published', totals.publishedEvents],
                ['Upcoming', totals.upcomingEvents],
                ['In payment review', totals.reviewBookings],
              ].map(([label, value]) => (
                <div key={String(label)} className="bg-paper-100 px-4 py-4 sm:px-5">
                  <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/40">
                    {label}
                  </p>
                  <p className="mt-1.5 font-mono text-lg font-semibold text-ink-950">{value}</p>
                </div>
              ))}
            </div>

            {totals.reviewBookings > 0 ? (
              <PaperNotice tone="warning" className="mt-4">
                {totals.reviewBookings}{' '}
                {totals.reviewBookings === 1 ? 'booking is' : 'bookings are'} in payment review.
                An admin must verify the provider refund before the booking closes. No seats or
                revenue are counted for it here.
              </PaperNotice>
            ) : null}
          </section>

          <section aria-labelledby="event-performance">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-ink-950/15 pb-3">
              <h2
                id="event-performance"
                className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
              >
                Event performance
              </h2>
              <Link
                to="/organizer/events"
                className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/45 transition-colors hover:text-coral-600"
              >
                Open event desk
              </Link>
            </div>

            {dashboard.events.length === 0 ? (
              <div className="mt-6 border border-dashed border-ink-950/20 px-6 py-14 text-center">
                <p className="font-display text-3xl tracking-[-0.03em]">No rooms yet.</p>
                <p className="mx-auto mt-3 max-w-md text-[13px] leading-6 text-ink-950/55">
                  Create a draft, shape the seats, and publish. This dashboard fills itself from
                  real bookings — nothing is simulated.
                </p>
                <Link
                  to="/organizer/events/new"
                  className={buttonStyles({ variant: 'paper', size: 'md', className: 'mt-6' })}
                >
                  Create your first event
                  <ArrowUpRight size={14} />
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-ink-950/10">
                {dashboard.events.map((event) => (
                  <article
                    key={event.id}
                    className="grid gap-4 py-5 md:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,0.55fr))_auto] md:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <EventStatusBadge status={event.status} />
                        <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/40">
                          {formatEventDate(event.startsAt)}
                        </span>
                      </div>
                      <h3 className="mt-2 truncate font-display text-2xl tracking-[-0.02em]">
                        {event.title}
                      </h3>
                      <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/40">
                        {event.city} · {event.sectionCount}{' '}
                        {event.sectionCount === 1 ? 'section' : 'sections'}
                      </p>
                      <div className="mt-3 flex items-center gap-3">
                        <div
                          className="h-1 w-full max-w-44 bg-ink-950/10"
                          role="img"
                          aria-label={`${event.sellThroughPct}% of seats sold`}
                        >
                          <div
                            className="h-full bg-coral-500"
                            style={{ width: `${Math.min(100, event.sellThroughPct)}%` }}
                          />
                        </div>
                        <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink-950/45">
                          {event.sellThroughPct}%
                        </span>
                      </div>
                    </div>

                    {[
                      ['Sold', `${event.seatsSold} / ${event.capacity}`],
                      ['Revenue', formatMoney(event.revenueMinor, event.currency)],
                      ['Bookings', event.confirmedBookings],
                      ['Redeemed', `${event.ticketsRedeemed} / ${event.ticketsIssued}`],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/40">
                          {label}
                        </p>
                        <p className="mt-1 font-mono text-[11px] font-semibold text-ink-950">
                          {value}
                        </p>
                      </div>
                    ))}

                    <Link
                      to={`/organizer/events/${event.id}/analytics`}
                      className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}
                      aria-label={`Open analytics for ${event.title}`}
                    >
                      Analytics
                      <ArrowUpRight size={12} />
                    </Link>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="recent-bookings">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-ink-950/15 pb-3">
              <h2
                id="recent-bookings"
                className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50"
              >
                Recent bookings
              </h2>
              <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/35">
                Newest first · latest 10
              </p>
            </div>

            {dashboard.recentBookings.length === 0 ? (
              <div className="mt-6 border border-dashed border-ink-950/20 px-6 py-10 text-center">
                <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-950/45">
                  No bookings yet. The first one will appear here.
                </p>
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left">
                  <caption className="sr-only">
                    Latest bookings across your events, with payment status and amount
                  </caption>
                  <thead>
                    <tr className="border-b border-ink-950/15">
                      {['Reference', 'Customer', 'Event', 'Seats', 'Amount', 'Status', 'Placed'].map(
                        (heading) => (
                          <th
                            key={heading}
                            scope="col"
                            className="py-2 pr-4 font-mono text-[8px] font-semibold uppercase tracking-[0.16em] text-ink-950/40"
                          >
                            {heading}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-950/10">
                    {dashboard.recentBookings.map((booking) => (
                      <tr key={booking.id} className="align-top">
                        <td className="py-3 pr-4">
                          <Link
                            to={`/organizer/events/${booking.event.id}/analytics`}
                            className="font-mono text-[10px] font-semibold tracking-[0.06em] text-ink-950 underline decoration-ink-950/20 underline-offset-4 transition-colors hover:text-coral-600"
                          >
                            {booking.reference}
                          </Link>
                        </td>
                        <td className="py-3 pr-4 text-[11px] text-ink-950/70">
                          {booking.customerName}
                        </td>
                        <td className="max-w-52 truncate py-3 pr-4 text-[11px] text-ink-950/70">
                          {booking.event.title}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[10px] text-ink-950/60">
                          {booking.seatCount}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[10px] text-ink-950/70">
                          {formatMoney(booking.amountMinor, booking.currency)}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex flex-wrap gap-1.5">
                            <BookingStatusBadge status={booking.status} variant="paper" />
                            {booking.paymentStatus ? (
                              <PaymentStatusBadge status={booking.paymentStatus} />
                            ) : null}
                          </div>
                        </td>
                        <td className="py-3 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-950/40">
                          {formatEventDate(booking.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </OrganizerLayout>
  );
}
