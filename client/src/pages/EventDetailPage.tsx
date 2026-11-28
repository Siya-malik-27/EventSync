import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  LockKeyhole,
  MapPin,
  ScanLine,
  ShieldCheck,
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
    <div className="mx-auto max-w-7xl animate-pulse px-5 py-10 sm:px-8">
      <div className="h-[380px] rounded-3xl bg-surface-soft" />
      <div className="mt-8 grid gap-10 lg:grid-cols-[1.4fr_0.6fr]">
        <div className="space-y-4">
          <div className="h-8 w-2/3 rounded bg-surface-soft" />
          <div className="h-4 w-full rounded bg-surface-soft" />
          <div className="h-4 w-5/6 rounded bg-surface-soft" />
          <div className="h-32 w-full rounded-2xl bg-surface-soft" />
        </div>
        <div className="h-80 rounded-2xl bg-surface-soft" />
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
          setError(caught instanceof ApiError ? caught.message : 'Could not load this event.');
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
        <h1 className="mt-3 max-w-2xl font-display text-[42px] font-extrabold leading-[1] tracking-[-0.045em] text-ink-950 sm:text-[58px]">
          This event is closed or never existed.
        </h1>
        <p className="mt-4 max-w-lg text-[13px] leading-6 text-ink-600">
          Only published events appear here. The organizer may have unpublished it, or the link
          may be old.
        </p>
        <Link to="/events" className={`${buttonStyles({ size: 'md' })} mt-7 self-start`}>
          <ArrowLeft size={14} />
          Back to discovery
        </Link>
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="mx-auto flex min-h-[60svh] max-w-7xl flex-col justify-center px-5 py-20 sm:px-8">
        <h1 className="font-display text-[36px] font-extrabold tracking-[-0.04em] text-ink-950">
          We lost the event for a second.
        </h1>
        <p className="mt-3 text-[13px] leading-6 text-danger-600">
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
    <div className="bg-canvas">
      <section className="relative isolate overflow-hidden bg-night">
        {event.imageUrl ? (
          <img
            src={event.imageUrl}
            alt={`${event.title} cover`}
            className="absolute inset-0 -z-20 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 -z-20 bg-night" />
        )}
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-black/95 via-black/55 to-black/25" />

        <div className="mx-auto flex min-h-[520px] max-w-7xl flex-col justify-between px-5 pb-10 pt-6 text-white sm:min-h-[560px] sm:px-8 sm:pb-12 sm:pt-8">
          <Link
            to="/events"
            className="inline-flex items-center gap-2 self-start rounded-full bg-black/25 px-3.5 py-2 text-[11px] font-medium text-white/85 backdrop-blur-sm transition-colors hover:bg-black/40 hover:text-white"
          >
            <ArrowLeft size={13} />
            All events
          </Link>

          <div className="mt-20 flex flex-wrap items-end justify-between gap-8">
            <div className="max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-volt px-3 py-1.5 text-[10px] font-bold text-night">
                  {event.category}
                </span>
                <span className="rounded-full bg-white/15 px-3 py-1.5 text-[10px] font-medium text-white/85">
                  Presented by {event.organizerName}
                </span>
              </div>

              <h1 className="mt-4 font-display text-[clamp(2.5rem,6vw,5.2rem)] font-extrabold leading-[0.95] tracking-[-0.05em] text-white">
                {event.title}
              </h1>

              <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px] font-medium text-white/75">
                <span className="inline-flex items-center gap-2">
                  <CalendarDays size={14} className="text-glow-strong" />
                  {formatEventDateLong(event.startsAt, event.timezone)}
                </span>
                <span className="inline-flex items-center gap-2">
                  <MapPin size={14} className="text-glow-strong" />
                  {event.venueName}, {event.city}
                </span>
              </div>
            </div>

            <div className="hidden items-stretch overflow-hidden rounded-2xl border border-white/20 bg-black/25 backdrop-blur-sm sm:flex">
              <div className="flex min-w-20 flex-col items-center justify-center bg-volt px-4 py-3 text-night">
                <span className="tabular font-display text-3xl font-extrabold leading-none">
                  {day.day}
                </span>
                <span className="mt-1 text-[9px] font-bold tracking-[0.08em]">{day.month}</span>
              </div>
              <div className="flex flex-col justify-center px-4 py-3">
                <span className="text-[9px] font-medium text-white/60">Event timezone</span>
                <span className="mt-1 text-[10px] font-semibold text-white/90">
                  {event.timezone}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="relative -mt-6 grid gap-2 rounded-2xl border border-line bg-surface p-2 shadow-[var(--shadow-float)] sm:grid-cols-3">
          <div className="flex items-center gap-3 rounded-xl px-3 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-wash-soft text-action-hover">
              <CalendarDays size={16} />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-medium text-ink-400">Date</p>
              <p className="truncate text-[12px] font-semibold text-ink-900">
                {formatEventDateLong(event.startsAt, event.timezone)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl px-3 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-wash-soft text-action-hover">
              <MapPin size={16} />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-medium text-ink-400">Venue</p>
              <p className="truncate text-[12px] font-semibold text-ink-900">
                {formatVenueLine(event.venueName, event.address, event.city)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl px-3 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-wash-soft text-action-hover">
              <Users size={16} />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-medium text-ink-400">Capacity</p>
              <p className="truncate text-[12px] font-semibold text-ink-900">
                {event.seatCount.toLocaleString('en-IN')} seats · {event.sections.length} sections
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_0.6fr]">
          <div className="min-w-0">
            <div className="border-b border-line pb-3">
              <p className="eyebrow">About this event</p>
            </div>
            <p className="mt-5 whitespace-pre-line text-[14px] leading-7 text-ink-700">
              {event.description || 'The organizer has not added a description for this event yet.'}
            </p>

            <div className="mt-10 border-b border-line pb-3">
              <p className="eyebrow">Where and when</p>
            </div>
            <dl className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="flex gap-3 rounded-xl border border-line bg-surface p-4">
                <CalendarDays size={17} className="mt-0.5 shrink-0 text-accent-strong" />
                <div>
                  <dt className="text-[10px] font-medium text-ink-400">Date and time</dt>
                  <dd className="mt-1 text-[12px] leading-5 text-ink-800">
                    {formatEventDateLong(event.startsAt, event.timezone)}
                  </dd>
                </div>
              </div>
              <div className="flex gap-3 rounded-xl border border-line bg-surface p-4">
                <Clock size={17} className="mt-0.5 shrink-0 text-accent-strong" />
                <div>
                  <dt className="text-[10px] font-medium text-ink-400">Timezone</dt>
                  <dd className="mt-1 text-[12px] leading-5 text-ink-800">{event.timezone}</dd>
                </div>
              </div>
              <div className="flex gap-3 rounded-xl border border-line bg-surface p-4 sm:col-span-2">
                <MapPin size={17} className="mt-0.5 shrink-0 text-accent-strong" />
                <div>
                  <dt className="text-[10px] font-medium text-ink-400">Venue</dt>
                  <dd className="mt-1 text-[12px] leading-5 text-ink-800">
                    {formatVenueLine(event.venueName, event.address, event.city)}
                  </dd>
                </div>
              </div>
            </dl>

            <div className="mt-10 border-b border-line pb-3">
              <p className="eyebrow">Sections and pricing</p>
            </div>

            {event.sections.length === 0 ? (
              <p className="mt-5 rounded-xl border border-dashed border-line-strong bg-surface p-5 text-[12px] leading-6 text-ink-500">
                Seat sections have not been released yet. Check back closer to the date.
              </p>
            ) : (
              <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-surface">
                {event.sections.map((section, index) => (
                  <div
                    key={section.id}
                    className={
                      index === 0
                        ? 'flex flex-wrap items-center justify-between gap-4 px-5 py-4'
                        : 'flex flex-wrap items-center justify-between gap-4 border-t border-line px-5 py-4'
                    }
                  >
                    <div>
                      <p className="font-display text-[17px] font-bold tracking-[-0.02em] text-ink-950">
                        {section.name}
                      </p>
                      <p className="mt-1 inline-flex items-center gap-1.5 text-[10px] text-ink-500">
                        <Users size={11} />
                        {section.seatCount} seats · {section.rowCount} rows × {section.seatsPerRow}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[9px] font-medium text-ink-400">Per seat</p>
                      <p className="tabular mt-1 text-[15px] font-bold text-ink-950">
                        {formatMoney(section.priceMinor, section.currency)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <aside className="h-fit rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-card)] lg:sticky lg:top-24">
            <p className="text-[11px] font-medium text-ink-500">Tickets from</p>
            <p className="tabular mt-1 font-display text-[42px] font-extrabold leading-none tracking-[-0.05em] text-ink-950">
              {formatMoney(lowestPrice, event.currency)}
            </p>
            <p className="mt-2 text-[11px] text-ink-500">
              per seat · {event.seatCount.toLocaleString('en-IN')} seats · up to{' '}
              {event.maxSeatsPerOrder} per order
            </p>

            <div className="mt-5 flex items-start gap-2.5 rounded-xl bg-accent-wash-soft px-3.5 py-3">
              <Ticket size={15} className="mt-0.5 shrink-0 text-action-hover" />
              <p className="text-[11px] leading-5 text-action">
                {event.seatCount > 0
                  ? 'Pick exact seats. They are held for five minutes, then extended while you pay.'
                  : 'The seat map has not been released yet.'}
              </p>
            </div>

            {event.seatCount > 0 ? (
              <Link
                to={`/events/${event.id}/seats`}
                className={`${buttonStyles({ size: 'lg' })} mt-4 w-full`}
              >
                Choose your seats
                <ArrowUpRight size={15} />
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="mt-4 inline-flex h-12 w-full cursor-not-allowed items-center justify-center gap-2 rounded-full bg-surface-soft text-[12px] font-semibold text-ink-400"
              >
                Seats not on sale yet
              </button>
            )}

            {event.seatCount > 0 ? (
              <p className="mt-3 text-center text-[10px] text-ink-400">
                Payment is taken at checkout · test mode only
              </p>
            ) : null}

            <div className="mt-5 space-y-2.5 border-t border-line pt-4">
              <p className="flex items-center gap-2 text-[11px] text-ink-600">
                <ShieldCheck size={14} className="text-accent-strong" />
                Verified payment before tickets are issued
              </p>
              <p className="flex items-center gap-2 text-[11px] text-ink-600">
                <LockKeyhole size={14} className="text-accent-strong" />
                One owner per seat, enforced in the database
              </p>
              <p className="flex items-center gap-2 text-[11px] text-ink-600">
                <ScanLine size={14} className="text-accent-strong" />
                Signed QR entry checked at the door
              </p>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
              <div>
                <p className="text-[10px] font-medium text-ink-400">Organizer</p>
                <p className="mt-0.5 text-[12px] font-semibold text-ink-900">
                  {event.organizerName}
                </p>
              </div>
              {event.publishedAt ? (
                <p className="text-[10px] text-ink-400">
                  Published {new Date(event.publishedAt).toLocaleDateString('en-IN')}
                </p>
              ) : null}
            </div>
          </aside>
        </div>
      </section>

      <section className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6 px-5 py-10 sm:px-8">
          <div>
            <p className="eyebrow">Keep looking</p>
            <p className="mt-2 font-display text-[26px] font-bold tracking-[-0.035em] text-ink-950">
              There are more events this week.
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-500">
              <CheckCircle2 size={12} className="text-accent-strong" />
              Live listings, exact seats, verified entry
            </p>
          </div>
          <Link to="/events" className={buttonStyles({ variant: 'secondary', size: 'md' })}>
            Back to discovery
            <ArrowUpRight size={14} />
          </Link>
        </div>
      </section>
    </div>
  );
}
