import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Banknote,
  BarChart3,
  CalendarDays,
  CalendarPlus,
  RefreshCw,
  ScanLine,
  Ticket,
  UsersRound,
} from 'lucide-react';
import type { OrganizerDashboard } from '@eventsync/shared';
import { PaperNotice } from '../components/paper/PaperNotice';
import { buttonStyles } from '../components/ui/button-styles';
import { BookingStatusBadge } from '../features/bookings/BookingStatusBadge';
import { EventStatusBadge } from '../features/events/EventStatusBadge';
import { OrganizerLayout } from '../features/events/OrganizerLayout';
import { formatEventDate, formatMoney, formatUpdatedAt } from '../features/events/event-format';
import { getOrganizerDashboard } from '../features/organizer-dashboard/organizer-dashboard-api';
import { PaymentStatusBadge } from '../features/payments/PaymentStatusBadge';
import { ApiError } from '../lib/api';
import { cn } from '../lib/cn';

function DashboardSkeleton() {
  return (
    <div className="animate-pulse space-y-5" aria-hidden="true">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="h-[118px] rounded-2xl border border-line bg-surface-soft" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="h-72 rounded-2xl border border-line bg-surface-soft" />
        <div className="h-72 rounded-2xl border border-line bg-surface-soft" />
      </div>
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
  const revenueEvents = [...(dashboard?.events ?? [])]
    .filter((event) => event.revenueMinor > 0)
    .sort((a, b) => b.revenueMinor - a.revenueMinor)
    .slice(0, 6);
  const maxRevenue = Math.max(1, ...revenueEvents.map((event) => event.revenueMinor));
  const sellThroughEvents = [...(dashboard?.events ?? [])]
    .sort((a, b) => b.sellThroughPct - a.sellThroughPct)
    .slice(0, 6);

  return (
    <OrganizerLayout
      eyebrow="Organizer dashboard"
      backTo={null}
      title="Every seat, accounted for."
      description="Live totals across every room you run: revenue, confirmed bookings, seat sell-through, and door check-ins."
      actions={
        <>
          <Link
            to="/organizer/events"
            className={buttonStyles({ variant: 'secondary', size: 'sm' })}
          >
            Manage events
            <ArrowUpRight size={13} />
          </Link>
          <Link to="/organizer/events/new" className={buttonStyles({ size: 'sm' })}>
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
            className="mt-3 inline-flex items-center gap-2 text-[11px] font-semibold underline underline-offset-4"
          >
            <RefreshCw size={11} />
            Try again
          </button>
        </PaperNotice>
      ) : dashboard && totals ? (
        <div className="space-y-5">
          <section aria-labelledby="organizer-totals">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="organizer-totals" className="text-[12px] font-semibold text-ink-700">
                Captured across all rooms
              </h2>
              <p className="text-[10px] text-ink-400">
                Updated {formatUpdatedAt(dashboard.generatedAt)}
              </p>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Captured revenue"
                value={formatMoney(totals.revenueMinor, totals.currency)}
                hint="Paid, confirmed bookings only"
                icon={<Banknote size={16} />}
                accent
              />
              <MetricCard
                label="Seats sold"
                value={`${totals.seatsSold} / ${totals.capacity}`}
                hint={
                  totals.capacity > 0
                    ? `${Math.round((totals.seatsSold / totals.capacity) * 1_000) / 10}% sell-through`
                    : 'No seats shaped yet'
                }
                icon={<UsersRound size={16} />}
              />
              <MetricCard
                label="Confirmed bookings"
                value={totals.confirmedBookings}
                hint={`${totals.pendingBookings} awaiting payment`}
                icon={<Ticket size={16} />}
              />
              <MetricCard
                label="Tickets redeemed"
                value={`${totals.ticketsRedeemed} / ${totals.ticketsIssued}`}
                hint={`${totals.ticketsValid} still valid at the door`}
                icon={<ScanLine size={16} />}
              />
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-4 sm:p-5">
              {[
                ['Events', totals.eventCount],
                ['Published', totals.publishedEvents],
                ['Upcoming', totals.upcomingEvents],
                ['In payment review', totals.reviewBookings],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <p className="text-[10px] font-medium text-ink-400">{label}</p>
                  <p className="tabular mt-1 text-[18px] font-bold text-ink-900">{value}</p>
                </div>
              ))}
            </div>

            {totals.reviewBookings > 0 ? (
              <PaperNotice tone="warning" className="mt-3">
                {totals.reviewBookings}{' '}
                {totals.reviewBookings === 1 ? 'booking is' : 'bookings are'} in payment review. An
                admin must confirm the refund with the payment provider before the booking closes.
                No seats or revenue are counted for it here.
              </PaperNotice>
            ) : null}
          </section>

          <div className="grid gap-4 xl:grid-cols-2">
            <section
              aria-labelledby="revenue-chart"
              className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2
                    id="revenue-chart"
                    className="font-display text-[18px] font-bold tracking-[-0.025em] text-ink-950"
                  >
                    Revenue by event
                  </h2>
                  <p className="mt-1 text-[11px] text-ink-500">Captured payments, top rooms</p>
                </div>
                <BarChart3 size={17} className="shrink-0 text-accent-strong" aria-hidden="true" />
              </div>

              {revenueEvents.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-line-strong px-4 py-10 text-center">
                  <p className="text-[12px] font-medium text-ink-600">No captured revenue yet.</p>
                  <p className="mx-auto mt-1 max-w-xs text-[11px] leading-5 text-ink-400">
                    Bars appear as soon as a confirmed payment is verified on one of your events.
                  </p>
                </div>
              ) : (
                <ul className="mt-5 space-y-4">
                  {revenueEvents.map((event) => (
                    <li key={event.id}>
                      <div className="flex items-baseline justify-between gap-3">
                        <Link
                          to={`/organizer/events/${event.id}/analytics`}
                          className="truncate text-[11px] font-semibold text-ink-800 transition-colors hover:text-action-hover"
                        >
                          {event.title}
                        </Link>
                        <span className="tabular shrink-0 text-[11px] font-semibold text-ink-600">
                          {formatMoney(event.revenueMinor, event.currency)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-soft">
                        <div
                          className="h-full rounded-full bg-action"
                          style={{
                            width: `${Math.max(3, (event.revenueMinor / maxRevenue) * 100)}%`,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section
              aria-labelledby="sell-through-chart"
              className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2
                    id="sell-through-chart"
                    className="font-display text-[18px] font-bold tracking-[-0.025em] text-ink-950"
                  >
                    Sell-through by event
                  </h2>
                  <p className="mt-1 text-[11px] text-ink-500">Seats sold against capacity</p>
                </div>
                <UsersRound size={17} className="shrink-0 text-accent-strong" aria-hidden="true" />
              </div>

              {sellThroughEvents.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-line-strong px-4 py-10 text-center">
                  <p className="text-[12px] font-medium text-ink-600">No rooms shaped yet.</p>
                  <p className="mx-auto mt-1 max-w-xs text-[11px] leading-5 text-ink-400">
                    Create an event and add seat sections to start tracking capacity.
                  </p>
                </div>
              ) : (
                <ul className="mt-5 space-y-4">
                  {sellThroughEvents.map((event) => (
                    <li key={event.id}>
                      <div className="flex items-baseline justify-between gap-3">
                        <Link
                          to={`/organizer/events/${event.id}/analytics`}
                          className="truncate text-[11px] font-semibold text-ink-800 transition-colors hover:text-action-hover"
                        >
                          {event.title}
                        </Link>
                        <span className="tabular shrink-0 text-[11px] font-semibold text-ink-600">
                          {event.seatsSold}/{event.capacity} · {event.sellThroughPct}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-soft">
                        <div
                          className={cn(
                            'h-full rounded-full',
                            event.sellThroughPct >= 75 ? 'bg-volt-strong' : 'bg-accent-strong',
                          )}
                          style={{ width: `${Math.min(100, Math.max(2, event.sellThroughPct))}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section
            aria-labelledby="event-performance"
            className="rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div>
                <h2
                  id="event-performance"
                  className="font-display text-[18px] font-bold tracking-[-0.025em] text-ink-950"
                >
                  Event performance
                </h2>
                <p className="mt-0.5 text-[11px] text-ink-500">
                  {dashboard.events.length} {dashboard.events.length === 1 ? 'room' : 'rooms'} in
                  your workspace
                </p>
              </div>
              <Link
                to="/organizer/events"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-action-hover transition-colors hover:text-accent-strong"
              >
                Open event desk
                <ArrowUpRight size={12} />
              </Link>
            </div>

            {dashboard.events.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="font-display text-[24px] font-bold tracking-[-0.03em] text-ink-950">
                  No rooms yet.
                </p>
                <p className="mx-auto mt-2 max-w-md text-[12px] leading-6 text-ink-500">
                  Create an event, set up your seats, and publish. Your dashboard will fill with
                  real bookings and door activity.
                </p>
                <Link
                  to="/organizer/events/new"
                  className={buttonStyles({ size: 'md', className: 'mt-5' })}
                >
                  Create your first event
                  <ArrowUpRight size={14} />
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-line">
                {dashboard.events.map((event) => (
                  <article
                    key={event.id}
                    className="grid gap-4 px-5 py-4 sm:px-6 lg:grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(0,0.5fr))_auto] lg:items-center"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="relative hidden h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-surface-soft sm:block">
                        {event.imageUrl ? (
                          <img src={event.imageUrl} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-night text-white/50">
                            <CalendarDays size={15} />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <EventStatusBadge status={event.status} />
                          <span className="text-[10px] text-ink-400">
                            {formatEventDate(event.startsAt)}
                          </span>
                        </div>
                        <h3 className="mt-1 truncate font-display text-[16px] font-bold tracking-[-0.02em] text-ink-950">
                          {event.title}
                        </h3>
                        <p className="mt-0.5 truncate text-[10px] text-ink-400">
                          {event.city} · {event.sectionCount}{' '}
                          {event.sectionCount === 1 ? 'section' : 'sections'}
                        </p>
                        <div className="mt-2 flex items-center gap-2">
                          <div
                            className="h-1.5 w-full max-w-40 overflow-hidden rounded-full bg-surface-soft"
                            role="img"
                            aria-label={`${event.sellThroughPct}% of seats sold`}
                          >
                            <div
                              className="h-full rounded-full bg-action"
                              style={{ width: `${Math.min(100, event.sellThroughPct)}%` }}
                            />
                          </div>
                          <span className="tabular text-[10px] font-semibold text-ink-500">
                            {event.sellThroughPct}%
                          </span>
                        </div>
                      </div>
                    </div>

                    {[
                      ['Sold', `${event.seatsSold} / ${event.capacity}`],
                      ['Revenue', formatMoney(event.revenueMinor, event.currency)],
                      ['Bookings', event.confirmedBookings],
                      ['Redeemed', `${event.ticketsRedeemed} / ${event.ticketsIssued}`],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <p className="text-[9px] font-medium text-ink-400">{label}</p>
                        <p className="tabular mt-1 text-[11px] font-semibold text-ink-800">
                          {value}
                        </p>
                      </div>
                    ))}

                    <Link
                      to={`/organizer/events/${event.id}/analytics`}
                      className={buttonStyles({ variant: 'secondary', size: 'sm' })}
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

          <section
            aria-labelledby="recent-bookings"
            className="overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div>
                <h2
                  id="recent-bookings"
                  className="font-display text-[18px] font-bold tracking-[-0.025em] text-ink-950"
                >
                  Recent bookings
                </h2>
                <p className="mt-0.5 text-[11px] text-ink-500">Newest first · latest 10</p>
              </div>
              <Link
                to="/organizer/events"
                className="text-[11px] font-semibold text-action-hover transition-colors hover:text-accent-strong"
              >
                All events
              </Link>
            </div>

            {dashboard.recentBookings.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-[12px] text-ink-500">
                  No bookings yet. The first one will appear here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left">
                  <caption className="sr-only">
                    Latest bookings across your events, with payment status and amount
                  </caption>
                  <thead>
                    <tr className="border-b border-line">
                      {[
                        'Reference',
                        'Customer',
                        'Event',
                        'Seats',
                        'Amount',
                        'Status',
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
                    {dashboard.recentBookings.map((booking) => (
                      <tr
                        key={booking.id}
                        className="align-top transition-colors hover:bg-surface-soft/50"
                      >
                        <td className="px-3 py-3 first:pl-5 sm:first:pl-6">
                          <Link
                            to={`/organizer/events/${booking.event.id}/analytics`}
                            className="text-[10px] font-semibold text-ink-800 underline decoration-line-strong underline-offset-4 transition-colors hover:text-action-hover"
                          >
                            {booking.reference}
                          </Link>
                        </td>
                        <td className="px-3 py-3 text-[11px] text-ink-600">
                          {booking.customerName}
                        </td>
                        <td className="max-w-52 truncate px-3 py-3 text-[11px] text-ink-600">
                          {booking.event.title}
                        </td>
                        <td className="tabular px-3 py-3 text-[11px] text-ink-600">
                          {booking.seatCount}
                        </td>
                        <td className="tabular px-3 py-3 text-[11px] font-medium text-ink-800">
                          {formatMoney(booking.amountMinor, booking.currency)}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <BookingStatusBadge status={booking.status} variant="paper" />
                            {booking.paymentStatus ? (
                              <PaymentStatusBadge status={booking.paymentStatus} />
                            ) : null}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-[10px] text-ink-400 last:pr-5 sm:last:pr-6">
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
