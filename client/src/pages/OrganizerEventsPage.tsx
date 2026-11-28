import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  MapPin,
  RefreshCw,
  ScanLine,
  Users,
} from 'lucide-react';
import type { OrganizerEventSummary } from '@eventsync/shared';
import { buttonStyles } from '../components/ui/button-styles';
import { EventStatusBadge } from '../features/events/EventStatusBadge';
import { OrganizerLayout } from '../features/events/OrganizerLayout';
import { listOrganizerEvents } from '../features/events/event-api';
import { formatEventDate, formatUpdatedAt } from '../features/events/event-format';
import { ApiError } from '../lib/api';

export function OrganizerEventsPage() {
  const location = useLocation();
  const [events, setEvents] = useState<OrganizerEventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const justCreated = Boolean((location.state as { created?: boolean } | null)?.created);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const response = await listOrganizerEvents();
        if (active) setEvents(response.events);
      } catch (caught) {
        if (active) {
          setError(
            caught instanceof ApiError ? caught.message : 'Could not load your events right now.',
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

  const published = events.filter((event) => event.status === 'PUBLISHED').length;
  const drafts = events.filter((event) => event.status === 'DRAFT').length;
  const seats = events.reduce((total, event) => total + event.seatCount, 0);

  return (
    <OrganizerLayout
      eyebrow="Event desk"
      title="Your rooms, under one roof."
      description="Create an event, shape the room, and publish only when the details are ready. Seat layout and pricing freeze after publishing."
      actions={
        <>
          <Link
            to="/organizer/tickets"
            className={buttonStyles({ variant: 'secondary', size: 'sm' })}
          >
            <ScanLine size={14} />
            Door desk
          </Link>
          <Link to="/organizer/events/new" className={buttonStyles({ size: 'sm' })}>
            <CalendarPlus size={14} />
            Create event
          </Link>
        </>
      }
      backTo="/organizer"
      backLabel="Dashboard"
    >
      {justCreated ? (
        <div
          role="status"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-success-600/20 bg-success-100 px-4 py-3 text-[12px] leading-5 text-success-700"
        >
          <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
          Draft created. Add seat sections before publishing.
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Events', events.length],
          ['Published', published],
          ['Drafts', drafts],
          ['Seats shaped', seats.toLocaleString('en-IN')],
        ].map(([label, value]) => (
          <div
            key={String(label)}
            className="rounded-2xl border border-line bg-surface px-4 py-4 shadow-[var(--shadow-card)] sm:px-5"
          >
            <p className="text-[10px] font-medium text-ink-400">{label}</p>
            <p className="tabular mt-1.5 font-display text-[24px] font-extrabold leading-none tracking-[-0.04em] text-ink-950">
              {value}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[12px] font-semibold text-ink-700">
              {loading
                ? 'Loading rooms…'
                : `${events.length} ${events.length === 1 ? 'room' : 'rooms'}`}
            </p>
            <p className="mt-0.5 text-[10px] text-ink-400">Newest edit first</p>
          </div>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className={buttonStyles({ variant: 'ghost', size: 'sm' })}
          >
            <RefreshCw size={13} />
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-[330px] animate-pulse rounded-2xl border border-line bg-surface-soft"
              />
            ))}
          </div>
        ) : error ? (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-danger-500/25 bg-danger-100 p-5"
          >
            <p className="text-[12px] leading-5 text-danger-600">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className={buttonStyles({ variant: 'secondary', size: 'sm', className: 'mt-3' })}
            >
              Try again
            </button>
          </div>
        ) : events.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-16 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent-wash-soft text-action-hover">
              <CalendarDays size={22} />
            </div>
            <p className="mt-4 font-display text-[26px] font-bold tracking-[-0.03em] text-ink-950">
              No rooms yet.
            </p>
            <p className="mx-auto mt-2 max-w-md text-[12px] leading-6 text-ink-500">
              Start with a draft. Add the story, the venue, and the seat sections, then publish when
              it feels like a real night out.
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
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {events.map((event) => (
              <article
                key={event.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)] transition duration-300 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--shadow-float)]"
              >
                <div className="relative aspect-[16/9] overflow-hidden bg-surface-soft">
                  {event.imageUrl ? (
                    <img
                      src={event.imageUrl}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-night text-white/45">
                      <CalendarDays size={26} />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-linear-to-t from-black/45 via-transparent to-transparent" />
                  <div className="absolute left-3 top-3">
                    <EventStatusBadge status={event.status} />
                  </div>
                  <span className="absolute bottom-3 left-3 rounded-full bg-surface/95 px-2.5 py-1 text-[10px] font-semibold text-ink-700">
                    {event.category}
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <h2 className="line-clamp-2 font-display text-[18px] font-bold leading-snug tracking-[-0.025em] text-ink-950">
                    {event.title}
                  </h2>

                  <div className="mt-2.5 space-y-1.5 text-[11px] text-ink-500">
                    <p className="flex items-center gap-1.5">
                      <CalendarDays size={12} className="shrink-0 text-accent-strong" />
                      {formatEventDate(event.startsAt)}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin size={12} className="shrink-0 text-accent-strong" />
                      <span className="truncate">{event.city}</span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Users size={12} className="shrink-0 text-accent-strong" />
                      {event.seatCount} seats · {event.sectionCount}{' '}
                      {event.sectionCount === 1 ? 'section' : 'sections'}
                    </p>
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4">
                    <p className="text-[9px] text-ink-400">
                      Edited {formatUpdatedAt(event.updatedAt)}
                    </p>
                    <Link
                      to={`/organizer/events/${event.id}`}
                      className={buttonStyles({ variant: 'secondary', size: 'sm' })}
                    >
                      Manage
                      <ArrowUpRight size={12} />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </OrganizerLayout>
  );
}
