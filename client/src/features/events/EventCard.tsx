import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, MapPin, Users } from 'lucide-react';
import type { EventSummary } from '@eventsync/shared';
import { cn } from '../../lib/cn';
import { formatEventDate, formatEventDay, formatMoney } from './event-format';

function EventImage({
  event,
  className,
}: {
  event: EventSummary;
  className?: string;
}) {
  if (event.imageUrl) {
    return (
      <img
        src={event.imageUrl}
        alt={`${event.title} cover`}
        loading="lazy"
        className={cn('h-full w-full object-cover', className)}
      />
    );
  }

  return (
    <div
      className={cn(
        'flex h-full w-full items-end bg-ember-900 p-5 text-white',
        className,
      )}
    >
      <div>
        <p className="text-[11px] font-medium text-white/60">{event.category}</p>
        <p className="mt-1 font-display text-lg font-bold leading-tight">{event.title}</p>
      </div>
    </div>
  );
}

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
        className="group relative isolate flex min-h-[420px] flex-col justify-end overflow-hidden rounded-3xl bg-ember-950 p-6 text-white shadow-[var(--shadow-float)] sm:p-8 md:col-span-2"
      >
        <EventImage
          event={event}
          className="absolute inset-0 -z-20 transition duration-700 group-hover:scale-[1.03]"
        />
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-black/90 via-black/35 to-black/5" />

        <div className="absolute left-6 top-6 flex items-center gap-2 sm:left-8 sm:top-8">
          <span className="rounded-full bg-sun-400 px-3 py-1.5 text-[10px] font-bold text-ember-950">
            Featured
          </span>
          <span className="rounded-full bg-black/35 px-3 py-1.5 text-[10px] font-semibold text-white backdrop-blur-sm">
            {event.category}
          </span>
        </div>

        <div className="max-w-2xl">
          <p className="flex items-center gap-2 text-[12px] font-medium text-white/80">
            <CalendarDays size={14} />
            {formatEventDate(event.startsAt, event.timezone)}
          </p>
          <h3 className="mt-3 font-display text-[28px] font-extrabold leading-[1.05] tracking-[-0.04em] sm:text-[38px]">
            {event.title}
          </h3>
          <p className="mt-3 flex items-center gap-2 text-[13px] text-white/75">
            <MapPin size={14} />
            {event.venueName}, {event.city}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <span className="rounded-full bg-white px-4 py-2 text-[12px] font-bold text-ink-950">
              From {formatMoney(event.minPriceMinor, event.currency)}
            </span>
            <span className="inline-flex items-center gap-2 text-[12px] font-semibold text-white">
              View event
              <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/30 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                <ArrowUpRight size={14} />
              </span>
            </span>
          </div>
        </div>
      </Link>
    );
  }

  return (
    <Link
      to={`/events/${event.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)] transition duration-300 hover:-translate-y-1 hover:border-line-strong hover:shadow-[var(--shadow-float)]"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-surface-soft">
        <EventImage
          event={event}
          className="transition duration-700 group-hover:scale-[1.04]"
        />
        <div className="absolute inset-0 bg-linear-to-t from-black/30 via-transparent to-transparent" />

        <span className="absolute left-3 top-3 rounded-full bg-surface/95 px-2.5 py-1 text-[10px] font-semibold text-ink-800">
          {event.category}
        </span>

        <div className="absolute bottom-3 right-3 flex flex-col items-center rounded-xl bg-surface px-2.5 py-2 text-center shadow-sm">
          <span className="tabular text-[17px] font-bold leading-none text-ink-950">{day.day}</span>
          <span className="mt-0.5 text-[9px] font-bold tracking-[0.08em] text-ink-500">
            {day.month}
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-display text-[18px] font-bold leading-snug tracking-[-0.025em] text-ink-950 transition-colors group-hover:text-ember-800">
          {event.title}
        </h3>

        <p className="mt-2 flex items-center gap-1.5 text-[12px] text-ink-500">
          <MapPin size={13} className="shrink-0" />
          <span className="truncate">
            {event.venueName}, {event.city}
          </span>
        </p>
        <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-ink-500">
          <CalendarDays size={13} className="shrink-0" />
          {formatEventDate(event.startsAt, event.timezone)}
        </p>

        <div className="mt-auto flex items-end justify-between border-t border-line pt-4">
          <div>
            <p className="text-[10px] font-medium text-ink-500">From</p>
            <p className="tabular text-[15px] font-bold text-ink-950">
              {formatMoney(event.minPriceMinor, event.currency)}
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-ink-500">
            <Users size={13} />
            {event.seatCount.toLocaleString('en-IN')} seats
          </div>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-soft text-ink-700 transition-colors group-hover:bg-ember-900 group-hover:text-white">
            <ArrowUpRight size={15} />
          </span>
        </div>
      </div>
    </Link>
  );
}
