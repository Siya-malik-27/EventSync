import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ExternalLink, RefreshCw, Search } from 'lucide-react';
import type { AdminEventSummary, EventStatus } from '@eventsync/shared';
import { PaperNotice } from '../components/paper/PaperNotice';
import { buttonStyles } from '../components/ui/button-styles';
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
  return (
    value === 'DRAFT' || value === 'PUBLISHED' || value === 'UNPUBLISHED' || value === 'ARCHIVED'
  );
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
          caught instanceof ApiError ? caught.message : 'Could not moderate this event right now.',
      });
    } finally {
      setBusyId(null);
    }
  }

  const rangeStart = total === 0 ? 0 : offset + 1;
  const rangeEnd = Math.min(offset + events.length, total);

  return (
    <AdminLayout
      eyebrow="Moderation"
      title="Moderate rooms, not history."
      description="Unpublishing and archiving stop new sales. Confirmed tickets stay valid, and every moderation action lands in the permanent audit trail."
    >
      {notice ? (
        <PaperNotice tone={notice.tone} className="mb-5">
          {notice.text}
        </PaperNotice>
      ) : null}

      <form
        onSubmit={applySearch}
        className="rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5"
        role="search"
      >
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_210px_auto] sm:items-end">
          <div>
            <label htmlFor="admin-event-search" className="field-label">
              Search title, venue, city, organizer
            </label>
            <div className="relative">
              <Search
                size={14}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400"
                aria-hidden="true"
              />
              <input
                id="admin-event-search"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="e.g. Rooftop or Mumbai"
                className="field-input pl-9"
              />
            </div>
          </div>

          <div>
            <label htmlFor="admin-event-status" className="field-label">
              Status
            </label>
            <select
              id="admin-event-status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as '' | EventStatus);
                setOffset(0);
              }}
              className="field-input"
            >
              <option value="">All statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="PUBLISHED">Published</option>
              <option value="UNPUBLISHED">Unpublished</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>

          <button type="submit" className={buttonStyles({ size: 'md' })}>
            Apply filters
          </button>
        </div>
      </form>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[12px] font-semibold text-ink-700">
          {loading ? 'Loading events…' : `${total} ${total === 1 ? 'event' : 'events'}`}
        </p>
        <p className="text-[10px] text-ink-400">
          Showing {rangeStart}–{rangeEnd}
        </p>
      </div>

      {error ? (
        <PaperNotice tone="error" className="mt-3">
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
      ) : loading ? (
        <div className="mt-3 space-y-2" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="h-20 animate-pulse rounded-xl border border-line bg-surface-soft"
            />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
          <p className="font-display text-[24px] font-bold tracking-[-0.03em] text-ink-950">
            No events match.
          </p>
          <p className="mt-2 text-[12px] text-ink-500">
            Try a broader search or a different status.
          </p>
        </div>
      ) : (
        <div className="mt-3 overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] border-collapse text-left">
              <caption className="sr-only">
                Platform events with organizer, status, seat sales, revenue, and moderation actions
              </caption>
              <thead>
                <tr className="border-b border-line">
                  {['Event', 'Organizer', 'Status', 'Starts', 'Sold', 'Revenue', 'Actions'].map(
                    (heading) => (
                      <th
                        key={heading}
                        scope="col"
                        className="px-3 py-2.5 text-[9px] font-semibold text-ink-400 first:pl-5 last:pr-5"
                      >
                        {heading}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {events.map((event) => {
                  const busy = busyId === event.id;

                  return (
                    <tr
                      key={event.id}
                      className="align-middle transition-colors hover:bg-surface-soft/50"
                    >
                      <td className="px-3 py-3.5 first:pl-5">
                        <p className="max-w-64 truncate text-[12px] font-medium text-ink-900">
                          {event.title}
                        </p>
                        <p className="mt-0.5 max-w-64 truncate text-[9px] text-ink-400">
                          {event.venueName} · {event.city} · {event.seatCount} seats
                        </p>
                      </td>
                      <td className="px-3 py-3.5">
                        <p className="text-[11px] text-ink-700">{event.organizer.name}</p>
                        <p className="mt-0.5 text-[10px] text-ink-400">{event.organizer.email}</p>
                      </td>
                      <td className="px-3 py-3.5">
                        <EventStatusBadge status={event.status} />
                      </td>
                      <td className="px-3 py-3.5 text-[10px] text-ink-500">
                        {formatEventDate(event.startsAt)}
                      </td>
                      <td className="tabular px-3 py-3.5 text-[11px] text-ink-600">
                        {event.seatsSold} / {event.seatCount}
                      </td>
                      <td className="tabular px-3 py-3.5 text-[11px] font-medium text-ink-800">
                        {formatMoney(event.revenueMinor, event.currency)}
                      </td>
                      <td className="px-3 py-3.5 last:pr-5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {event.status === 'PUBLISHED' ? (
                            <>
                              <Link
                                to={`/events/${event.id}`}
                                className={buttonStyles({
                                  variant: 'secondary',
                                  size: 'sm',
                                  className: 'h-8',
                                })}
                                aria-label={`Open public page for ${event.title}`}
                              >
                                <ExternalLink size={10} />
                                View
                              </Link>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void moderate(event, 'unpublish')}
                                className={buttonStyles({
                                  variant: 'secondary',
                                  size: 'sm',
                                  className: 'h-8',
                                })}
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
                              className={buttonStyles({ size: 'sm', className: 'h-8' })}
                            >
                              Restore
                            </button>
                          ) : null}

                          {event.status !== 'ARCHIVED' ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void moderate(event, 'archive')}
                              className={buttonStyles({
                                variant: 'ghost',
                                size: 'sm',
                                className: 'h-8 hover:text-danger-500',
                              })}
                            >
                              Archive
                            </button>
                          ) : (
                            <span className="text-[10px] text-ink-300">No actions</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4">
        <button
          type="button"
          onClick={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))}
          disabled={offset === 0 || loading}
          className={buttonStyles({ variant: 'secondary', size: 'sm' })}
        >
          Previous
        </button>
        <p className="text-[10px] text-ink-400">
          Page {Math.floor(offset / PAGE_SIZE) + 1} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}
        </p>
        <button
          type="button"
          onClick={() => setOffset((current) => current + PAGE_SIZE)}
          disabled={offset + PAGE_SIZE >= total || loading}
          className={buttonStyles({ variant: 'secondary', size: 'sm' })}
        >
          Next
        </button>
      </div>
    </AdminLayout>
  );
}
