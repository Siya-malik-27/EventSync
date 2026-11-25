import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Clock,
  MapPin,
  Ticket,
  Users,
} from 'lucide-react';
import type { EventDetail } from '@eventsync/shared';
import { buttonStyles } from '../components/ui/button-styles';
import { getPublicEvent } from '../features/events/event-api';
import {
  formatEventDateLong,
  formatEventDay,
  formatMoney,
  formatVenueLine,
} from '../features/events/event-format';
import { ApiError } from '../lib/api';

function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-7xl animate-pulse px-5 py-14 sm:px-8">
      <div className="h-4 w-28 bg-ink-800" />
      <div className="mt-8 grid gap-10 lg:grid-cols-[1.4fr_0.6fr]">
        <div className="aspect-[16/9] bg-ink-900" />
        <div className="space-y-4">
          <div className="h-8 w-2/3 bg-ink-800" />
          <div className="h-4 w-full bg-ink-850" />
          <div className="h-4 w-5/6 bg-ink-850" />
          <div className="h-24 w-full bg-ink-900" />
        </div>
      </div>
    </div>
  );
}

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFoundState, setNotFoundState] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      if (!id) {
        setNotFoundState(true);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      setNotFoundState(false);

      try {
        const response = await getPublicEvent(id);
        if (active) setEvent(response);
      } catch (caught) {
        if (caught instanceof ApiError && caught.status === 404) {
          if (active) setNotFoundState(true);
        } else if (active) {
          setError(caught instanceof ApiError ? caught.message : 'Could not load this room.');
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

  if (loading) {
    return <DetailSkeleton />;
  }

  if (notFoundState) {
    return (
      <div className="mx-auto flex min-h-[70svh] max-w-7xl flex-col justify-center px-5 py-20 sm:px-8">
        <p className="eyebrow">Not on sale</p>
        <h1 className="mt-4 max-w-2xl font-display text-5xl leading-[0.92] tracking-[-0.04em] text-ivory-100 sm:text-6xl">
          This room is closed or never existed.
        </h1>
        <p className="mt-5 max-w-lg text-[13px] leading-6 text-ivory-400">
          Only published events appear here. The organizer may have unpublished it, or the link
          may be old.
        </p>
        <Link to="/events" className={`${buttonStyles({ size: 'md' })} mt-8 self-start`}>
          <ArrowLeft size={14} />
          Back to discovery
        </Link>
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="mx-auto flex min-h-[60svh] max-w-7xl flex-col justify-center px-5 py-20 sm:px-8">
        <h1 className="font-display text-4xl tracking-[-0.03em] text-ivory-100">
          We lost the room for a second.
        </h1>
        <p className="mt-3 text-[13px] leading-6 text-danger-400">
          {error ?? 'Could not load this event.'}
        </p>
        <button
          type="button"
          onClick={() => setReloadKey((key) => key + 1)}
          className={`${buttonStyles({ size: 'md' })} mt-7 self-start`}
        >
          Try again
        </button>
      </div>
    );
  }

  const day = formatEventDay(event.startsAt, event.timezone);
  const lowestPrice =
    event.sections.length > 0
      ? Math.min(...event.sections.map((section) => section.priceMinor))
      : event.minPriceMinor;

  return (
    <div>
      <section className="relative isolate min-h-[62svh] overflow-hidden border-b border-ivory-100/10">
        {event.imageUrl ? (
          <img
            src={event.imageUrl}
            alt={`${event.title} cover image`}
            className="absolute inset-0 -z-30 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 -z-30 bg-ink-900" />
        )}
        <div className="absolute inset-0 -z-20 bg-linear-to-t from-ink-950 via-ink-950/70 to-ink-950/30" />
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_15%_90%,rgba(255,90,54,0.16),transparent_55%)]" />

        <div className="mx-auto flex min-h-[62svh] max-w-7xl flex-col justify-between px-5 pb-10 pt-8 sm:px-8 sm:pb-14 sm:pt-10">
          <Link
            to="/events"
            className="inline-flex items-center gap-2 self-start font-mono text-[9px] uppercase tracking-[0.18em] text-ivory-300 transition-colors hover:text-coral-400"
          >
            <ArrowLeft size={12} />
            All rooms
          </Link>

          <div className="mt-14 flex flex-wrap items-end justify-between gap-8">
            <div className="max-w-3xl">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-2 border border-coral-500 bg-coral-500 px-3 py-1.5 font-mono text-[8px] font-semibold uppercase tracking-[0.18em] text-ink-950">
                  {event.category}
                </span>
                <span className="font-mono text-[8px] uppercase tracking-[0.18em] text-ivory-300">
                  Presented by {event.organizerName}
                </span>
              </div>

              <h1 className="mt-5 font-display text-[clamp(2.9rem,7vw,6rem)] leading-[0.9] tracking-[-0.045em] text-ivory-100">
                {event.title}
              </h1>

              <div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-3 font-mono text-[10px] uppercase tracking-[0.12em] text-ivory-300">
                <span className="inline-flex items-center gap-2">
                  <CalendarDays size={13} className="text-coral-400" />
                  {formatEventDateLong(event.startsAt, event.timezone)}
                </span>
                <span className="inline-flex items-center gap-2">
                  <MapPin size={13} className="text-coral-400" />
                  {event.venueName}, {event.city}
                </span>
              </div>
            </div>

            <div className="flex items-stretch border border-ivory-100/20 bg-ink-950/70 backdrop-blur-sm">
              <div className="flex min-w-20 flex-col items-center justify-center bg-coral-500 px-4 py-3 text-ink-950">
                <span className="font-display text-4xl leading-none">{day.day}</span>
                <span className="mt-1 font-mono text-[9px] font-semibold tracking-[0.18em]">
                  {day.month}
                </span>
              </div>
              <div className="flex flex-col justify-center px-4 py-3">
                <span className="font-mono text-[7px] uppercase tracking-[0.18em] text-ivory-400">
                  Doors open
                </span>
                <span className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-ivory-200">
                  {event.timezone}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_0.6fr]">
          <div>
            <div className="border-b border-ivory-100/10 pb-3">
              <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-coral-400">
                The room
              </p>
            </div>
            <p className="mt-6 whitespace-pre-line text-[15px] leading-7 text-ivory-200/85">
              {event.description}
            </p>

            <div className="mt-12 border-b border-ivory-100/10 pb-3">
              <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-coral-400">
                Where and when
              </p>
            </div>
            <dl className="mt-6 grid gap-6 sm:grid-cols-2">
              <div className="flex gap-3">
                <CalendarDays size={16} className="mt-0.5 shrink-0 text-coral-400" />
                <div>
                  <dt className="font-mono text-[8px] uppercase tracking-[0.16em] text-ivory-400">
                    Date
                  </dt>
                  <dd className="mt-1 text-[13px] leading-6 text-ivory-200">
                    {formatEventDateLong(event.startsAt, event.timezone)}
                  </dd>
                </div>
              </div>
              <div className="flex gap-3">
                <Clock size={16} className="mt-0.5 shrink-0 text-coral-400" />
                <div>
                  <dt className="font-mono text-[8px] uppercase tracking-[0.16em] text-ivory-400">
                    Timezone
                  </dt>
                  <dd className="mt-1 text-[13px] leading-6 text-ivory-200">{event.timezone}</dd>
                </div>
              </div>
              <div className="flex gap-3 sm:col-span-2">
                <MapPin size={16} className="mt-0.5 shrink-0 text-coral-400" />
                <div>
                  <dt className="font-mono text-[8px] uppercase tracking-[0.16em] text-ivory-400">
                    Venue
                  </dt>
                  <dd className="mt-1 text-[13px] leading-6 text-ivory-200">
                    {formatVenueLine(event.venueName, event.address, event.city)}
                  </dd>
                </div>
              </div>
            </dl>

            <div className="mt-12 border-b border-ivory-100/10 pb-3">
              <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-coral-400">
                Sections and pricing
              </p>
            </div>

            {event.sections.length === 0 ? (
              <p className="mt-6 text-[13px] leading-6 text-ivory-400">
                Seat sections have not been released yet. Check back closer to the date.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-ivory-100/10">
                {event.sections.map((section) => (
                  <div
                    key={section.id}
                    className="flex flex-wrap items-center justify-between gap-4 py-4"
                  >
                    <div>
                      <p className="font-display text-2xl tracking-[-0.02em] text-ivory-100">
                        {section.name}
                      </p>
                      <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ivory-400">
                        <Users size={11} />
                        {section.seatCount} seats · {section.rowCount} rows ×{' '}
                        {section.seatsPerRow}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-[7px] uppercase tracking-[0.16em] text-ivory-400">
                        Per seat
                      </p>
                      <p className="mt-1 font-mono text-[15px] font-semibold tracking-[0.04em] text-ivory-100">
                        {formatMoney(section.priceMinor, section.currency)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <aside className="h-fit border border-ivory-100/15 bg-ink-900/60 p-6 lg:sticky lg:top-24">
            <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-ivory-400">
              From
            </p>
            <p className="mt-2 font-display text-5xl leading-none tracking-[-0.04em] text-ivory-100">
              {formatMoney(lowestPrice, event.currency)}
            </p>
            <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.14em] text-ivory-400">
              per seat · {event.seatCount} seats · up to {event.maxSeatsPerOrder} per order
            </p>

            <div className="mt-6 flex items-center gap-2 border border-ivory-100/10 px-3 py-2.5">
              <Ticket size={14} className="shrink-0 text-coral-400" />
              <p className="font-mono text-[8px] uppercase leading-4 tracking-[0.12em] text-ivory-300">
                {event.seatCount > 0
                  ? 'Pick exact seats · held for 5 minutes, extended at checkout'
                  : 'Seat map has not been released yet'}
              </p>
            </div>

            {event.seatCount > 0 ? (
              <Link
                to={`/events/${event.id}/seats`}
                className={`${buttonStyles({ size: 'md' })} mt-4 w-full`}
              >
                Choose your seats
                <ArrowUpRight size={14} />
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="mt-4 inline-flex h-12 w-full cursor-not-allowed items-center justify-center gap-2 bg-ivory-100/10 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ivory-400"
              >
                Seats not on sale yet
              </button>
            )}

            {event.seatCount > 0 ? (
              <p className="mt-3 text-center font-mono text-[7px] uppercase tracking-[0.14em] text-ivory-400/60">
                Payment is taken at checkout · test mode only
              </p>
            ) : null}

            <div className="mt-6 border-t border-ivory-100/10 pt-4">
              <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ivory-400">
                Organizer
              </p>
              <p className="mt-1.5 text-[13px] text-ivory-200">{event.organizerName}</p>
            </div>

            {event.publishedAt ? (
              <p className="mt-4 font-mono text-[7px] uppercase tracking-[0.14em] text-ivory-400/60">
                Published {new Date(event.publishedAt).toLocaleDateString('en-IN')}
              </p>
            ) : null}
          </aside>
        </div>
      </section>

      <section className="border-t border-ivory-100/10 bg-ink-900/50">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6 px-5 py-10 sm:px-8">
          <div>
            <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-ivory-400">
              Keep looking
            </p>
            <p className="mt-2 font-display text-3xl tracking-[-0.03em] text-ivory-100">
              There are more rooms this week.
            </p>
          </div>
          <Link
            to="/events"
            className={buttonStyles({ variant: 'secondary', size: 'md' })}
          >
            Back to discovery
            <ArrowUpRight size={14} />
          </Link>
        </div>
      </section>
    </div>
  );
}
