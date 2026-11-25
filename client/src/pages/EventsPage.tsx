import { useEffect, useState, type FormEvent } from 'react';
import { ArrowUpRight, MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import {
  eventCategories,
  type EventCategory,
  type EventSummary,
} from '@eventsync/shared';
import { EventCard } from '../features/events/EventCard';
import { listPublicEvents, type PublicEventQuery } from '../features/events/event-api';
import { ApiError } from '../lib/api';
import { cn } from '../lib/cn';

type DateRange = 'all' | '7' | '30';

type Filters = {
  q: string;
  city: string;
  category?: EventCategory;
  range: DateRange;
};

const defaultFilters: Filters = {
  q: '',
  city: '',
  category: undefined,
  range: 'all',
};

function rangeEnd(range: DateRange): string | undefined {
  if (range === 'all') return undefined;
  const date = new Date();
  date.setDate(date.getDate() + Number(range));
  date.setHours(23, 59, 59, 999);
  return date.toISOString();
}

function buildQuery(filters: Filters, cursor?: string): PublicEventQuery {
  return {
    q: filters.q || undefined,
    city: filters.city || undefined,
    category: filters.category,
    to: rangeEnd(filters.range),
    limit: 6,
    cursor,
  };
}

export function EventsPage() {
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [searchInput, setSearchInput] = useState('');
  const [cityInput, setCityInput] = useState('');
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const response = await listPublicEvents(buildQuery(filters));
        if (active) {
          setEvents(response.events);
          setNextCursor(response.nextCursor);
        }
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
  }, [filters, reloadKey]);

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilters((current) => ({
      ...current,
      q: searchInput.trim(),
      city: cityInput.trim(),
    }));
  }

  function chooseCategory(category?: EventCategory) {
    setFilters((current) => ({ ...current, category }));
  }

  function clearFilters() {
    setSearchInput('');
    setCityInput('');
    setFilters(defaultFilters);
  }

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);

    try {
      const response = await listPublicEvents(buildQuery(filters, nextCursor));
      setEvents((current) => [...current, ...response.events]);
      setNextCursor(response.nextCursor);
    } catch (caught) {
      setError(
        caught instanceof ApiError ? caught.message : 'Could not load more events right now.',
      );
    } finally {
      setLoadingMore(false);
    }
  }

  const hasActiveFilters = Boolean(
    filters.q || filters.city || filters.category || filters.range !== 'all',
  );

  return (
    <div>
      <section className="relative isolate overflow-hidden border-b border-ivory-100/10">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_80%_0%,rgba(255,90,54,0.2),transparent_50%)]" />
        <div className="mx-auto max-w-7xl px-5 pb-12 pt-16 sm:px-8 sm:pb-16 sm:pt-20">
          <div className="flex flex-wrap items-end justify-between gap-8">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <p className="eyebrow">Now booking · Event discovery</p>
                <span className="border border-coral-500/40 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.18em] text-coral-400">
                  M4 live
                </span>
              </div>
              <h1 className="mt-5 max-w-4xl font-display text-[clamp(3.5rem,8vw,7.5rem)] leading-[0.87] tracking-[-0.045em] text-ivory-100">
                Find the
                <br />
                <span className="italic text-coral-500">room.</span>
              </h1>
            </div>

            <div className="max-w-sm border-l border-ivory-100/15 pl-5">
              <p className="text-[13px] leading-6 text-ivory-300/80">
                A tight edit of live music, comedy, workshops, and late-night rooms. Browse the
                published inventory, choose exact seats, hold them while you check out, and walk
                in with a QR ticket.
              </p>
              <div className="mt-4 flex items-center gap-3 font-mono text-[8px] uppercase tracking-[0.16em] text-ivory-400">
                <span className="h-1.5 w-1.5 bg-coral-500" />
                Published rooms only
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-ivory-100/10 bg-ink-900/70">
        <div className="mx-auto max-w-7xl px-5 py-6 sm:px-8">
          <form onSubmit={applySearch} className="grid gap-4 lg:grid-cols-[1.5fr_1fr_auto]">
            <label className="relative block">
              <span className="sr-only">Search events</span>
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ivory-400"
              />
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search rooms, artists, venues…"
                className="h-11 w-full border border-ivory-100/15 bg-ink-950/60 pl-10 pr-3 text-[13px] text-ivory-100 outline-none transition-colors placeholder:text-ivory-400/40 focus:border-coral-500"
              />
            </label>

            <label className="relative block">
              <span className="sr-only">Filter by city</span>
              <MapPin
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ivory-400"
              />
              <input
                value={cityInput}
                onChange={(event) => setCityInput(event.target.value)}
                placeholder="City"
                className="h-11 w-full border border-ivory-100/15 bg-ink-950/60 pl-10 pr-3 text-[13px] text-ivory-100 outline-none transition-colors placeholder:text-ivory-400/40 focus:border-coral-500"
              />
            </label>

            <button
              type="submit"
              className="inline-flex h-11 items-center justify-center gap-2 bg-coral-500 px-6 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-950 transition-colors hover:bg-coral-400"
            >
              <SlidersHorizontal size={14} />
              Apply
            </button>
          </form>

          <div className="mt-5 flex flex-col gap-3 border-t border-ivory-100/10 pt-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => chooseCategory(undefined)}
                className={cn(
                  'border px-3 py-1.5 font-mono text-[8px] uppercase tracking-[0.14em] transition-colors',
                  !filters.category
                    ? 'border-coral-500 bg-coral-500 text-ink-950'
                    : 'border-ivory-100/15 text-ivory-300 hover:border-coral-500/50 hover:text-coral-400',
                )}
              >
                All rooms
              </button>
              {eventCategories.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => chooseCategory(category)}
                  className={cn(
                    'border px-3 py-1.5 font-mono text-[8px] uppercase tracking-[0.14em] transition-colors',
                    filters.category === category
                      ? 'border-coral-500 bg-coral-500 text-ink-950'
                      : 'border-ivory-100/15 text-ivory-300 hover:border-coral-500/50 hover:text-coral-400',
                  )}
                >
                  {category}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.14em] text-ivory-400">
                When
                <select
                  value={filters.range}
                  onChange={(event) =>
                    setFilters((current) => ({
                      ...current,
                      range: event.target.value as DateRange,
                    }))
                  }
                  className="border border-ivory-100/15 bg-ink-950 px-2 py-1.5 font-mono text-[8px] uppercase tracking-[0.12em] text-ivory-200 outline-none focus:border-coral-500"
                >
                  <option value="all">Any upcoming</option>
                  <option value="7">Next 7 days</option>
                  <option value="30">Next 30 days</option>
                </select>
              </label>

              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ivory-400 transition-colors hover:text-coral-400"
                >
                  <X size={11} />
                  Clear
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
        <div className="flex items-end justify-between gap-4 border-b border-ivory-100/10 pb-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ivory-400">
            {loading ? 'Reading the room…' : `${events.length} rooms in view`}
          </p>
          <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ivory-400/60">
            Soonest first
          </p>
        </div>

        {loading ? (
          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((item) => (
              <div
                key={item}
                className="aspect-[4/5] animate-pulse border border-ivory-100/10 bg-ink-900"
              />
            ))}
          </div>
        ) : error ? (
          <div className="mt-8 border border-danger-400/30 bg-danger-400/5 p-6">
            <p className="text-[13px] text-danger-400">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="mt-4 font-mono text-[9px] uppercase tracking-[0.16em] text-ivory-200 underline decoration-coral-500 underline-offset-4"
            >
              Try again
            </button>
          </div>
        ) : events.length === 0 ? (
          <div className="mt-8 border border-dashed border-ivory-100/15 px-6 py-20 text-center">
            <p className="font-display text-4xl tracking-[-0.035em] text-ivory-100">
              No room matches that.
            </p>
            <p className="mx-auto mt-3 max-w-md text-[13px] leading-6 text-ivory-400">
              Try a wider date range, a different city, or clear the category filter. New rooms
              appear as organizers publish them.
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-6 inline-flex items-center gap-2 bg-coral-500 px-5 py-2.5 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-ink-950 transition-colors hover:bg-coral-400"
              >
                Clear filters
                <X size={12} />
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {events.map((event, index) => (
                <EventCard
                  key={event.id}
                  event={event}
                  featured={events.length > 2 && index === 0}
                />
              ))}
            </div>

            {nextCursor ? (
              <div className="mt-10 flex justify-center">
                <button
                  type="button"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className="inline-flex h-11 items-center justify-center gap-2 border border-ivory-100/20 px-6 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-ivory-200 transition-colors hover:border-coral-500 hover:text-coral-400 disabled:opacity-50"
                >
                  {loadingMore ? 'Loading more…' : 'Load more rooms'}
                  {!loadingMore ? <ArrowUpRight size={13} /> : null}
                </button>
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
