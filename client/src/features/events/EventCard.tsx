import { Link } from 'react-router-dom';
import { ArrowUpRight, MapPin, Users } from 'lucide-react';
import type { EventSummary } from '@eventsync/shared';
import { cn } from '../../lib/cn';
import { formatEventDate, formatEventDay, formatMoney } from './event-format';

export function EventCard({
  event,
  featured = false,
}: {
  event: EventSummary;
  featured?: boolean;
}) {
  const day = formatEventDay(event.startsAt, event.timezone);

  if (featured) {
    return (
      <Link
        to={`/events/${event.id}`}
        className="group relative isolate flex min-h-[430px] flex-col justify-end overflow-hidden border border-ivory-100/10 bg-ink-900 p-6 sm:p-8 md:col-span-2"
      >
        {event.imageUrl ? (
          <img
            src={event.imageUrl}
            alt={`${event.title} cover image`}
            className="absolute inset-0 -z-20 h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]"
          />
        ) : null}
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-ink-950 via-ink-950/55 to-ink-950/10" />

        <div className="absolute left-5 top-5 flex items-stretch border border-ivory-100/20 bg-ink-950/80 backdrop-blur-sm sm:left-6 sm:top-6">
          <div className="flex min-w-14 flex-col items-center justify-center bg-coral-500 px-3 py-2 text-ink-950">
            <span className="font-display text-2xl leading-none">{day.day}</span>
            <span className="mt-1 font-mono text-[8px] font-semibold tracking-[0.16em]">
              {day.month}
            </span>
          </div>
          <div className="flex flex-col justify-center px-3 py-2">
            <span className="font-mono text-[7px] uppercase tracking-[0.18em] text-ivory-400">
              {event.category}
            </span>
            <span className="mt-1 font-mono text-[8px] uppercase tracking-[0.12em] text-ivory-200">
              {formatEventDate(event.startsAt, event.timezone)}
            </span>
          </div>
        </div>

        <div className="max-w-2xl">
          <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-coral-400">
            Featured room
          </p>
          <h2 className="mt-3 font-display text-4xl leading-[0.94] tracking-[-0.035em] text-ivory-100 sm:text-5xl">
            {event.title}
          </h2>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[9px] uppercase tracking-[0.12em] text-ivory-300/85">
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={12} />
              {event.venueName}, {event.city}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users size={12} />
              {event.seatCount} seats
            </span>
          </div>

          <div className="mt-6 flex items-end justify-between gap-4 border-t border-ivory-100/15 pt-4">
            <div>
              <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ivory-400">
                From
              </p>
              <p className="mt-1 font-mono text-[15px] font-semibold tracking-[0.04em] text-ivory-100">
                {formatMoney(event.minPriceMinor, event.currency)}
              </p>
            </div>
            <span className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-coral-400 transition-colors group-hover:text-coral-500">
              View room
              <ArrowUpRight size={14} />
            </span>
          </div>
        </div>
      </Link>
    );
  }

  return (
    <Link
      to={`/events/${event.id}`}
      className="group flex flex-col border border-ivory-100/10 bg-ink-900/60 transition-colors duration-300 hover:border-coral-500/40"
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-ink-900">
        {event.imageUrl ? (
          <img
            src={event.imageUrl}
            alt={`${event.title} cover image`}
            className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.035]"
          />
        ) : null}
        <div className="absolute inset-0 bg-linear-to-t from-ink-950/75 via-transparent to-ink-950/10" />
        <div className="absolute left-4 top-4 flex flex-col items-center bg-ivory-100 px-3 py-2 text-ink-950">
          <span className="font-display text-2xl leading-none">{day.day}</span>
          <span className="mt-1 font-mono text-[7px] font-semibold tracking-[0.16em]">
            {day.month}
          </span>
        </div>
        <span className="absolute right-4 top-4 border border-ivory-100/20 bg-ink-950/65 px-2 py-1 font-mono text-[7px] uppercase tracking-[0.16em] text-ivory-200 backdrop-blur-sm">
          {event.category}
        </span>
        <p className="absolute bottom-4 left-4 right-4 font-mono text-[8px] uppercase tracking-[0.14em] text-ivory-300/80">
          {formatEventDate(event.startsAt, event.timezone)}
        </p>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-display text-2xl leading-[1.02] tracking-[-0.025em] text-ivory-100">
          {event.title}
        </h3>
        <p className="mt-3 inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-ivory-400">
          <MapPin size={11} />
          {event.venueName}, {event.city}
        </p>

        <div className="mt-auto flex items-end justify-between gap-4 border-t border-ivory-100/10 pt-4">
          <div>
            <p className="font-mono text-[7px] uppercase tracking-[0.16em] text-ivory-400">From</p>
            <p className="mt-1 font-mono text-[13px] font-semibold tracking-[0.04em] text-ivory-100">
              {formatMoney(event.minPriceMinor, event.currency)}
            </p>
          </div>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.14em]',
              event.seatCount > 0 ? 'text-coral-400' : 'text-ivory-400',
            )}
          >
            {event.seatCount > 0 ? `${event.seatCount} seats` : 'Seats soon'}
            <ArrowUpRight size={12} />
          </span>
        </div>
      </div>
    </Link>
  );
}
