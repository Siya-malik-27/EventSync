import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ExternalLink, RefreshCw, Search } from 'lucide-react';
import type { AdminEventSummary, EventStatus } from '@eventsync/shared';
import { PaperNotice } from '../components/paper/PaperNotice';
import { AdminLayout } from '../features/admin/AdminLayout';
import { listAdminEvents, moderateEvent } from '../features/admin/admin-api';
import { EventStatusBadge } from '../features/events/EventStatusBadge';
import { formatEventDate, formatMoney } from '../features/events/event-format';
import { ApiError } from '../lib/api';

type ModerationAction = 'unpublish' | 'restore' | 'archive';

const PAGE_SIZE = 25;

const confirmCopy: Record<ModerationAction, (title: string) => string> = {
  unpublish: (title) =>
    `Unpublish “${title}”?\n\nIt disappears from public sale immediately. Existing confirmed tickets stay valid.`,
  restore: (title) =>
    `Restore “${title}” to public sale?\n\nIt must not have started and must still have seats.`,
  archive: (title) =>
    `Archive “${title}”?\n\nIt leaves public sale. Existing tickets remain valid for door verification.`,
};

function isEventStatus(value: string | null): value is EventStatus {
  return value === 'DRAFT' || value === 'PUBLISHED' || value === 'UNPUBLISHED' || value === 'ARCHIVED';
}

export function AdminEventsPage() {
  const [searchParams] = useSearchParams();
  const initialStatus = searchParams.get('status');
  const [searchInput, setSearchInput] = useState(searchParams.get('q') ?? '');
  const [q, setQ] = useState(searchParams.get('q') ?? '');
  const [status, setStatus] = useState<'' | EventStatus>(
    isEventStatus(initialStatus) ? initialStatus : '',
  );
  const [offset, setOffset] = useState(0);
  const [events, setEvents] = useState<AdminEventSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const response = await listAdminEvents({
          q: q || undefined,
          status: status || undefined,
          limit: PAGE_SIZE,
          offset,
        });

        if (!active) return;
        setEvents(response.events);
        setTotal(response.total);
      } catch (caught) {
        if (active) {
          setError(
            caught instanceof ApiError ? caught.message : 'Could not load events right now.',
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
  }, [q, status, offset, reloadKey]);

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOffset(0);
    setQ(searchInput.trim());
  }

  async function moderate(event: AdminEventSummary, action: ModerationAction) {
    if (!window.confirm(confirmCopy[action](event.title))) return;

    setBusyId(event.id);
    setNotice(null);

    try {
      const response = await moderateEvent(event.id, { action });
      setEvents((current) =>
        current.map((entry) => (entry.id === event.id ? response.event : entry)),
      );
      setNotice({ tone: 'success', text: response.message });
    } catch (caught) {
      setNotice({
        tone: 'error',
        text:
          caught instanceof ApiError
            ? caught.message
            : 'Could not moderate this event right now.',
      });
    } finally {
      setBusyId(null);
    }
  }

  const rangeStart = total === 0 ? 0 : offset + 1;
  const rangeEnd = Math.min(offset + events.length, total);

  return (
    <AdminLayout
      title={
        <>
          Moderate rooms,
          <br />
          <span className="italic text-coral-600">not history.</span>
        </>
      }
      description="Unpublishing and archiving stop new sales. Confirmed tickets stay valid, and every moderation action lands in the append-only audit trail."
    >
      {notice ? (
        <PaperNotice tone={notice.tone} className="mb-6">
          {notice.text}
        </PaperNotice>
      ) : null}

      <form
        onSubmit={applySearch}
        className="grid gap-4 border-y border-ink-950/15 py-4 sm:grid-cols-[minmax(0,1fr)_210px_auto] sm:items-end"
        role="search"
      >
        <div>
          <label
            htmlFor="admin-event-search"
            className="block font-mono text-[9px] uppercase tracking-[0.18em] text-ink-950/55"
          >
            Search title, venue, city, organizer
          </label>
          <div className="mt-2 flex items-center gap-2 border-b border-ink-950/20 focus-within:border-coral-500">
            <Search size={13} className="shrink-0 text-ink-950/35" aria-hidden="true" />
            <input
              id="admin-event-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="e.g. Rooftop or Mumbai"
              className="w-full bg-transparent py-2.5 text-[13px] text-ink-950 outline-none placeholder:text-ink-950/30"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="admin-event-status"
            className="block font-mono text-[9px] uppercase tracking-[0.18em] text-ink-950/55"
          >
            Status
          </label>
          <select
            id="admin-event-status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as '' | EventStatus);
              setOffset(0);
            }}
            className="mt-2 w-full border-b border-ink-950/20 bg-transparent py-2.5 text-[13px] text-ink-950 outline-none focus:border-coral-500"
          >
            <option value="">All statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="PUBLISHED">Published</option>
            <option value="UNPUBLISHED">Unpublished</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </div>

        <button
          type="submit"
          className="h-10 border border-ink-950 bg-ink-950 px-5 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-ivory-100 transition-colors hover:bg-ink-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral-500"
        >
          Apply filters
        </button>
      </form>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-ink-950/15 pb-3">
        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-950/50">
          {loading ? 'Loading events' : `${total} ${total === 1 ? 'event' : 'events'}`}
        </p>
        <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/35">
          Showing {rangeStart}–{rangeEnd}
        </p>
      </div>

      {error ? (
        <PaperNotice tone="error" className="mt-6">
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
      ) : loading ? (
        <div className="mt-5 space-y-2" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="h-20 animate-pulse bg-ink-950/5" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="mt-6 border border-dashed border-ink-950/20 px-6 py-14 text-center">
          <p className="font-display text-3xl tracking-[-0.03em]">No events match.</p>
          <p className="mt-3 text-[13px] text-ink-950/55">
            Try a broader search or a different status.
          </p>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[1000px] border-collapse text-left">
            <caption className="sr-only">
              Platform events with organizer, status, seat sales, revenue, and moderation actions
            </caption>
            <thead>
              <tr className="border-b border-ink-950/15">
                {['Event', 'Organizer', 'Status', 'Starts', 'Sold', 'Revenue', 'Actions'].map(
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
              {events.map((event) => {
                const busy = busyId === event.id;

                return (
                  <tr key={event.id} className="align-middle">
                    <td className="py-3 pr-4">
                      <p className="max-w-64 truncate text-[12px] font-medium text-ink-950">
                        {event.title}
                      </p>
                      <p className="mt-0.5 max-w-64 truncate font-mono text-[8px] uppercase tracking-[0.08em] text-ink-950/40">
                        {event.venueName} · {event.city} · {event.seatCount} seats
                      </p>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="text-[11px] text-ink-950/70">{event.organizer.name}</p>
                      <p className="mt-0.5 text-[10px] text-ink-950/40">
                        {event.organizer.email}
                      </p>
                    </td>
                    <td className="py-3 pr-4">
                      <EventStatusBadge status={event.status} />
                    </td>
                    <td className="py-3 pr-4 font-mono text-[9px] uppercase tracking-[0.06em] text-ink-950/45">
                      {formatEventDate(event.startsAt)}
                    </td>
                    <td className="py-3 pr-4 font-mono text-[10px] text-ink-950/60">
                      {event.seatsSold} / {event.seatCount}
                    </td>
                    <td className="py-3 pr-4 font-mono text-[10px] text-ink-950/60">
                      {formatMoney(event.revenueMinor, event.currency)}
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {event.status === 'PUBLISHED' ? (
                          <>
                            <Link
                              to={`/events/${event.id}`}
                              className="inline-flex h-8 items-center gap-1 border border-ink-950/20 px-2 font-mono text-[8px] uppercase tracking-[0.1em] text-ink-950/60 transition-colors hover:border-coral-500 hover:text-coral-600"
                              aria-label={`Open public page for ${event.title}`}
                            >
                              <ExternalLink size={10} />
                              View
                            </Link>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void moderate(event, 'unpublish')}
                              className="h-8 border border-ink-950/20 px-2 font-mono text-[8px] uppercase tracking-[0.1em] text-ink-950/60 transition-colors hover:border-coral-500 hover:text-coral-600 disabled:opacity-40"
                            >
                              Unpublish
                            </button>
                          </>
                        ) : null}

                        {event.status === 'UNPUBLISHED' ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void moderate(event, 'restore')}
                            className="h-8 border border-coral-500 bg-coral-500/10 px-2 font-mono text-[8px] uppercase tracking-[0.1em] text-coral-600 transition-colors hover:bg-coral-500/20 disabled:opacity-40"
                          >
                            Restore
                          </button>
                        ) : null}

                        {event.status !== 'ARCHIVED' ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void moderate(event, 'archive')}
                            className="h-8 border border-ink-950/20 px-2 font-mono text-[8px] uppercase tracking-[0.1em] text-ink-950/45 transition-colors hover:border-danger-400 hover:text-coral-600 disabled:opacity-40"
                          >
                            Archive
                          </button>
                        ) : (
                          <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-ink-950/30">
                            No actions
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-6 flex items-center justify-between gap-3 border-t border-ink-950/15 pt-4">
        <button
          type="button"
          onClick={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))}
          disabled={offset === 0 || loading}
          className="h-9 border border-ink-950/25 px-4 font-mono text-[8px] font-semibold uppercase tracking-[0.14em] text-ink-950 transition-colors hover:border-coral-500 hover:text-coral-600 disabled:cursor-not-allowed disabled:opacity-35"
        >
          Previous
        </button>
        <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/35">
          Page {Math.floor(offset / PAGE_SIZE) + 1} of{' '}
          {Math.max(1, Math.ceil(total / PAGE_SIZE))}
        </p>
        <button
          type="button"
          onClick={() => setOffset((current) => current + PAGE_SIZE)}
          disabled={offset + PAGE_SIZE >= total || loading}
          className="h-9 border border-ink-950/25 px-4 font-mono text-[8px] font-semibold uppercase tracking-[0.14em] text-ink-950 transition-colors hover:border-coral-500 hover:text-coral-600 disabled:cursor-not-allowed disabled:opacity-35"
        >
          Next
        </button>
      </div>
    </AdminLayout>
  );
}
