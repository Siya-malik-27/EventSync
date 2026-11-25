import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight, CalendarPlus, MapPin, ScanLine, Users } from 'lucide-react';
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
      title={
        <>
          Your rooms,
          <br />
          <span className="italic text-coral-600">under one roof.</span>
        </>
      }
      description="Create an event, shape the room, and publish only when the details are ready. Seat layout and pricing freeze after publishing."
      actions={
        <>
          <Link to="/organizer/tickets" className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}>
            <ScanLine size={14} />
            Door desk
          </Link>
          <Link to="/organizer" className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}>
            Dashboard
          </Link>
          <Link to="/organizer/events/new" className={buttonStyles({ variant: 'paper', size: 'sm' })}>
            <CalendarPlus size={14} />
            Create event
          </Link>
        </>
      }
      backTo="/organizer"
      backLabel="Dashboard"
    >
      {justCreated ? (
        <div className="mb-8 border border-coral-500/30 bg-coral-500/10 px-4 py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-coral-600">
          Draft created. Add seat sections before publishing.
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-px border border-ink-950/15 bg-ink-950/10 sm:grid-cols-4">
        {[
          ['Events', events.length],
          ['Published', published],
          ['Drafts', drafts],
          ['Seats shaped', seats],
        ].map(([label, value]) => (
          <div key={String(label)} className="bg-paper-100 px-4 py-5 sm:px-5">
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45">
              {label}
            </p>
            <p className="mt-2 font-display text-4xl leading-none tracking-[-0.04em]">{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-10">
        <div className="flex items-end justify-between gap-4 border-b border-ink-950/15 pb-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-950/50">
            {loading ? 'Loading rooms' : `${events.length} rooms`}
          </p>
          <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/40">
            Newest edit first
          </p>
        </div>

        {loading ? (
          <div className="mt-6 space-y-3">
            {[1, 2, 3].map((item) => (
              <div key={item} className="h-28 animate-pulse border border-ink-950/10 bg-ink-950/5" />
            ))}
          </div>
        ) : error ? (
          <div className="mt-6 border border-danger-400/30 bg-danger-400/10 p-6">
            <p className="text-[13px] text-coral-600">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="mt-4 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-950 underline decoration-coral-500 underline-offset-4"
            >
              Try again
            </button>
          </div>
        ) : events.length === 0 ? (
          <div className="mt-6 border border-dashed border-ink-950/20 px-6 py-16 text-center">
            <p className="font-display text-3xl tracking-[-0.03em]">No rooms yet.</p>
            <p className="mx-auto mt-3 max-w-md text-[13px] leading-6 text-ink-950/55">
              Start with a draft. Add the story, the venue, and the seat sections, then publish when
              it feels like a real night out.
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
          <div className="mt-2 divide-y divide-ink-950/10">
            {events.map((event) => (
              <div
                key={event.id}
                className="group grid gap-4 py-5 sm:grid-cols-[132px_1fr_auto] sm:items-center"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-ink-900 sm:aspect-[4/3]">
                  {event.imageUrl ? (
                    <img
                      src={event.imageUrl}
                      alt=""
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center font-mono text-[8px] uppercase tracking-[0.16em] text-ivory-400">
                      No image
                    </div>
                  )}
                  <div className="absolute inset-0 bg-linear-to-t from-ink-950/50 to-transparent" />
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <EventStatusBadge status={event.status} />
                    <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/40">
                      {event.category}
                    </span>
                  </div>
                  <h2 className="mt-2 truncate font-display text-2xl tracking-[-0.02em] text-ink-950">
                    {event.title}
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[9px] text-ink-950/50">
                    <span>{formatEventDate(event.startsAt)}</span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={11} />
                      {event.city}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Users size={11} />
                      {event.seatCount} seats · {event.sectionCount}{' '}
                      {event.sectionCount === 1 ? 'section' : 'sections'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                  <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/40">
                    Edited {formatUpdatedAt(event.updatedAt)}
                  </p>
                  <Link
                    to={`/organizer/events/${event.id}`}
                    className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}
                  >
                    Manage
                    <ArrowUpRight size={13} />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </OrganizerLayout>
  );
}
