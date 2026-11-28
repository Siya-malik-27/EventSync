import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarDays,
  MapPin,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  eventCategories,
  type EventCategory,
  type EventSummary,
} from '@eventsync/shared';
import { EventCard } from '../features/events/EventCard';
import { listPublicEvents, type PublicEventQuery } from '../features/events/event-api';
import { buttonStyles } from '../components/ui/button-styles';
import { ApiError } from '../lib/api';
import { cn } from '../lib/cn';

type DateRange = 'all' | '7' | '30';

type Filters = {
  q: string;
  city: string;
  category?: EventCategory;
  range: DateRange;
};

function parseFilters(params: URLSearchParams): Filters {
  const category = params.get('category');
  const range = params.get('range');

  return {
    q: params.get('q') ?? '',
    city: params.get('city') ?? '',
    category: eventCategories.includes(category as EventCategory)
      ? (category as EventCategory)
      : undefined,
    range: range === '7' || range === '30' ? range : 'all',
  };
}

function toParams(filters: Filters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.city) params.set('city', filters.city);
  if (filters.category) params.set('category', filters.category);
  if (filters.range !== 'all') params.set('range', filters.range);
  return params;
}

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
    limit: 9,
    cursor,
  };
}

export function EventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);
  const [searchInput, setSearchInput] = useState(filters.q);
  const [cityInput, setCityInput] = useState(filters.city);
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setSearchInput(filters.q);
    setCityInput(filters.city);
  }, [filters.q, filters.city]);

  useEffect(() => {
    let active = true;

    listPublicEvents({ limit: 24 })
      .then((response) => {
        if (!active) return;
        setCities(
          Array.from(new Set(response.events.map((event) => event.city))).sort((a, b) =>
            a.localeCompare(b),
          ),
        );
      })
      .catch(() => {
        // City suggestions are a convenience; search still works without them.
      });

    return () => {
      active = false;
    };
  }, []);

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

  function updateFilters(patch: Partial<Filters>) {
    setSearchParams(toParams({ ...filters, ...patch }), { replace: true });
  }

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    updateFilters({
      q: searchInput.trim(),
      city: cityInput.trim(),
    });
  }

  function chooseCategory(category?: EventCategory) {
    updateFilters({ category });
  }

  function clearFilters() {
    setSearchInput('');
    setCityInput('');
    setSearchParams(new URLSearchParams(), { replace: true });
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
    <div className="bg-canvas">
      <section className="border-b border-line bg-surface">
        <div className="mx-auto max-w-7xl px-5 pb-8 pt-10 sm:px-8 sm:pb-10 sm:pt-14">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="eyebrow">Discover</p>
              <h1 className="mt-2 max-w-3xl font-display text-[38px] font-extrabold leading-[1] tracking-[-0.05em] text-ink-950 sm:text-[56px]">
                Find your next room.
              </h1>
              <p className="mt-3 max-w-xl text-[13px] leading-6 text-ink-600">
                Browse published live events, pick exact seats, and hold them while you check out.
              </p>
            </div>

            <div className="flex items-center gap-2 rounded-full border border-line bg-canvas px-4 py-2 text-[11px] font-medium text-ink-600">
              <span className="h-1.5 w-1.5 rounded-full bg-volt-strong" aria-hidden="true" />
              Live public listings only
            </div>
          </div>

          <form
            onSubmit={applySearch}
            className="mt-7 grid gap-2 rounded-2xl border border-line bg-canvas p-2 lg:grid-cols-[1.4fr_0.8fr_auto_auto]"
          >
            <label className="relative block">
              <span className="sr-only">Search events</span>
              <Search
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400"
              />
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search events, artists, or venues"
                className="h-11 w-full rounded-xl border border-transparent bg-surface pl-10 pr-3 text-[13px] text-ink-950 outline-none transition placeholder:text-ink-400 focus:border-accent-strong"
              />
            </label>

            <label className="relative block">
              <span className="sr-only">Filter by city</span>
              <MapPin
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400"
              />
              <input
                value={cityInput}
                onChange={(event) => setCityInput(event.target.value)}
                placeholder="City"
                list="events-city-options"
                className="h-11 w-full rounded-xl border border-transparent bg-surface pl-10 pr-3 text-[13px] text-ink-950 outline-none transition placeholder:text-ink-400 focus:border-accent-strong"
              />
              <datalist id="events-city-options">
                {cities.map((city) => (
                  <option key={city} value={city} />
                ))}
              </datalist>
            </label>

            <label className="relative block">
              <span className="sr-only">Filter by date</span>
              <CalendarDays
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400"
              />
              <select
                value={filters.range}
                onChange={(event) =>
                  updateFilters({ range: event.target.value as DateRange })
                }
                className="h-11 w-full rounded-xl border border-transparent bg-surface pl-10 pr-8 text-[13px] font-medium text-ink-800 outline-none transition focus:border-accent-strong lg:w-[170px]"
              >
                <option value="all">Any upcoming</option>
                <option value="7">Next 7 days</option>
                <option value="30">Next 30 days</option>
              </select>
            </label>

            <button type="submit" className={buttonStyles({ size: 'md', className: 'w-full' })}>
              <SlidersHorizontal size={15} />
              Apply filters
            </button>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => chooseCategory(undefined)}
              className={cn(
                'rounded-full border px-3.5 py-1.5 text-[11px] font-semibold transition-colors',
                !filters.category
                  ? 'border-action bg-action text-on-action'
                  : 'border-line bg-surface text-ink-600 hover:border-action-hover hover:text-action-hover',
              )}
            >
              All events
            </button>
            {eventCategories.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => chooseCategory(category)}
                className={cn(
                  'rounded-full border px-3.5 py-1.5 text-[11px] font-semibold transition-colors',
                  filters.category === category
                    ? 'border-action bg-action text-on-action'
                    : 'border-line bg-surface text-ink-600 hover:border-action-hover hover:text-action-hover',
                )}
              >
                {category}
              </button>
            ))}
          </div>

          {hasActiveFilters ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
              <span className="text-[10px] font-semibold text-ink-400">Active filters</span>
              {filters.q ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-soft px-2.5 py-1 text-[10px] font-medium text-ink-700">
                  “{filters.q}”
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      updateFilters({ q: '' });
                    }}
                    aria-label="Clear search filter"
                    className="text-ink-400 hover:text-ink-900"
                  >
                    <X size={11} />
                  </button>
                </span>
              ) : null}
              {filters.city ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-soft px-2.5 py-1 text-[10px] font-medium text-ink-700">
                  {filters.city}
                  <button
                    type="button"
                    onClick={() => {
                      setCityInput('');
                      updateFilters({ city: '' });
                    }}
                    aria-label="Clear city filter"
                    className="text-ink-400 hover:text-ink-900"
                  >
                    <X size={11} />
                  </button>
                </span>
              ) : null}
              {filters.category ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-soft px-2.5 py-1 text-[10px] font-medium text-ink-700">
                  {filters.category}
                  <button
                    type="button"
                    onClick={() => updateFilters({ category: undefined })}
                    aria-label="Clear category filter"
                    className="text-ink-400 hover:text-ink-900"
                  >
                    <X size={11} />
                  </button>
                </span>
              ) : null}
              {filters.range !== 'all' ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-soft px-2.5 py-1 text-[10px] font-medium text-ink-700">
                  Next {filters.range} days
                  <button
                    type="button"
                    onClick={() => updateFilters({ range: 'all' })}
                    aria-label="Clear date filter"
                    className="text-ink-400 hover:text-ink-900"
                  >
                    <X size={11} />
                  </button>
                </span>
              ) : null}
              <button
                type="button"
                onClick={clearFilters}
                className="ml-auto inline-flex items-center gap-1 text-[10px] font-semibold text-ink-500 transition-colors hover:text-ink-950"
              >
                Clear all
                <X size={11} />
              </button>
            </div>
          ) : null}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
          <div>
            <p className="text-[13px] font-semibold text-ink-900">
              {loading ? 'Loading events…' : `${events.length} event${events.length === 1 ? '' : 's'} in view`}
            </p>
            <p className="mt-1 text-[11px] text-ink-500">Sorted by the soonest start time.</p>
          </div>
          {!loading && events.length > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-[10px] font-medium text-ink-500">
              <CalendarDays size={12} />
              Live availability
            </span>
          ) : null}
        </div>

        {loading ? (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((item) => (
              <div
                key={item}
                className="h-[390px] animate-pulse rounded-2xl border border-line bg-surface-soft"
              />
            ))}
          </div>
        ) : error ? (
          <div className="mt-6 rounded-2xl border border-danger-500/20 bg-danger-100 p-6">
            <p className="text-[13px] text-danger-600">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className={buttonStyles({ variant: 'secondary', size: 'sm', className: 'mt-4' })}
            >
              <RefreshCw size={14} />
              Try again
            </button>
          </div>
        ) : events.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-16 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent-wash-soft text-action-hover">
              <Search size={21} />
            </div>
            <p className="mt-4 font-display text-[24px] font-bold tracking-[-0.03em] text-ink-950">
              No event matches that.
            </p>
            <p className="mx-auto mt-2 max-w-md text-[12px] leading-6 text-ink-500">
              Try a wider date range, a different city, or clear the category filter. New events
              appear as organizers publish them.
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className={buttonStyles({ size: 'sm', className: 'mt-5' })}
              >
                Clear filters
                <X size={13} />
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {events.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>

            {nextCursor ? (
              <div className="mt-10 flex justify-center">
                <button
                  type="button"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className={buttonStyles({ variant: 'secondary', size: 'md' })}
                >
                  {loadingMore ? 'Loading more…' : 'Load more events'}
                  {!loadingMore ? <ArrowUpRight size={14} /> : null}
                </button>
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
