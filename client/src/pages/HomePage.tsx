import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Drama,
  Laugh,
  LockKeyhole,
  MapPin,
  MoonStar,
  Music2,
  Palette,
  RefreshCw,
  ScanLine,
  Search,
  ShieldCheck,
  Sparkles,
  Tent,
  Ticket,
  TimerReset,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { eventCategories, type EventCategory, type EventSummary } from '@eventsync/shared';
import { useAuth } from '../features/auth/useAuth';
import { buttonStyles } from '../components/ui/button-styles';
import { EventCard } from '../features/events/EventCard';
import { listPublicEvents } from '../features/events/event-api';
import {
  formatEventDate,
  formatEventDateLong,
  formatEventDay,
  formatMoney,
} from '../features/events/event-format';
import { ApiError } from '../lib/api';

const categoryIcons: Record<EventCategory, LucideIcon> = {
  'Live Music': Music2,
  Comedy: Laugh,
  Festivals: Tent,
  Workshops: Palette,
  Theatre: Drama,
  'Late Night': MoonStar,
  Community: UsersRound,
};

const steps = [
  {
    icon: Search,
    title: 'Find the room',
    body: 'Browse live listings by city, category, and date. Every event on EventSync is published by its organizer.',
  },
  {
    icon: TimerReset,
    title: 'Hold your seats',
    body: 'Select seats and hold them for five minutes. Everyone else sees the same live availability while you pay.',
  },
  {
    icon: ScanLine,
    title: 'Walk in with a ticket',
    body: 'Your QR entry code is issued after payment is confirmed, then checked at the door.',
  },
];

const principles = [
  {
    icon: LockKeyhole,
    title: 'One seat, one owner',
    body: 'Every seat is reserved for one person at a time, so two people can never buy the same seat.',
  },
  {
    icon: ShieldCheck,
    title: 'Holds that release',
    body: 'Short-lived holds keep abandoned checkouts from freezing a room for everyone else.',
  },
  {
    icon: Ticket,
    title: 'Tickets that verify',
    body: 'Every QR code is unique and checked at the door. A ticket is only valid once.',
  },
];

function isThisWeek(iso: string): boolean {
  const start = new Date();
  const end = new Date();
  end.setDate(end.getDate() + 7);
  const date = new Date(iso);
  return date >= start && date <= end;
}

function FeaturedSkeleton() {
  return (
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
      <div className="min-h-[360px] animate-pulse rounded-3xl bg-surface-soft md:col-span-2" />
      <div className="h-[360px] animate-pulse rounded-2xl bg-surface-soft" />
    </div>
  );
}

function CompactEventCard({ event }: { event: EventSummary }) {
  const day = formatEventDay(event.startsAt, event.timezone);

  return (
    <Link
      to={`/events/${event.id}`}
      className="group flex gap-4 rounded-2xl border border-line bg-surface p-3 transition duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--shadow-card)]"
    >
      <div className="relative h-[96px] w-[96px] shrink-0 overflow-hidden rounded-xl bg-surface-soft">
        {event.imageUrl ? (
          <img
            src={event.imageUrl}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-night text-white">
            <CalendarDays size={22} />
          </div>
        )}
        <span className="absolute left-1.5 top-1.5 rounded-md bg-surface/95 px-1.5 py-0.5 text-[9px] font-bold text-ink-800">
          {day.day} {day.month}
        </span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col py-0.5">
        <p className="text-[10px] font-semibold text-action-hover">{event.category}</p>
        <h3 className="mt-1 line-clamp-2 font-display text-[15px] font-bold leading-snug tracking-[-0.02em] text-ink-950 group-hover:text-action-hover">
          {event.title}
        </h3>
        <p className="mt-1 truncate text-[11px] text-ink-500">
          {event.venueName}, {event.city}
        </p>
        <div className="mt-auto flex items-center justify-between pt-2">
          <span className="text-[12px] font-semibold text-ink-900">
            {formatMoney(event.minPriceMinor, event.currency)}
          </span>
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-soft text-ink-600 transition-colors group-hover:bg-action group-hover:text-on-action">
            <ArrowUpRight size={13} />
          </span>
        </div>
      </div>
    </Link>
  );
}

export function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    listPublicEvents({ limit: 24 })
      .then((response) => {
        if (!active) return;
        setEvents(response.events);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof ApiError ? cause.message : 'Could not load events right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  const cities = useMemo(
    () => Array.from(new Set(events.map((event) => event.city))).sort((a, b) => a.localeCompare(b)),
    [events],
  );

  const featured = events[0] ?? null;
  const featuredRow = events.slice(0, 4);
  const featuredIds = new Set(featuredRow.map((event) => event.id));
  const weekEvents = events.filter((event) => isThisWeek(event.startsAt));
  const candidatePool = weekEvents.length > 0 ? weekEvents : events;
  let trending = candidatePool.filter((event) => !featuredIds.has(event.id)).slice(0, 4);

  if (trending.length === 0) {
    trending = events.filter((event) => !featuredIds.has(event.id)).slice(0, 4);
  }

  const hasTrending = trending.length > 0;

  const categoryCounts = useMemo(() => {
    const counts = new Map<EventCategory, number>();
    for (const event of events) {
      counts.set(event.category, (counts.get(event.category) ?? 0) + 1);
    }
    return counts;
  }, [events]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (city) params.set('city', city);
    navigate(`/events${params.toString() ? `?${params.toString()}` : ''}`);
  }

  return (
    <div className="bg-canvas">
      <section className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(ellipse_at_75%_0%,var(--color-glow-soft),transparent_55%)] opacity-70"
          aria-hidden="true"
        />
        <div className="mx-auto max-w-7xl px-5 pb-14 pt-10 sm:px-8 sm:pb-20 sm:pt-14 lg:pt-20">
          <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
            <div>
              <div className="reveal inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-[11px] font-medium text-ink-600">
                <Sparkles size={13} className="text-accent-strong" />
                Live events, real seats, verified tickets
              </div>

              <h1 className="reveal reveal-delay-1 mt-5 max-w-[640px] font-display text-[clamp(2.7rem,6.4vw,5.1rem)] font-extrabold leading-[0.95] tracking-[-0.055em] text-ink-950">
                Find your next
                <br />
                <span className="relative inline-block">
                  great night out
                  <span
                    className="absolute -bottom-1 left-0 -z-10 h-3 w-full rounded-full bg-volt/80 sm:h-4"
                    aria-hidden="true"
                  />
                </span>
                .
              </h1>

              <p className="reveal reveal-delay-2 mt-5 max-w-[520px] text-[15px] leading-7 text-ink-600">
                Discover live music, comedy, theatre, and festivals near you. Pick your exact seat,
                hold it while you pay, and carry a ticket that is verified at the door.
              </p>

              <form
                onSubmit={handleSearch}
                className="reveal reveal-delay-2 mt-7 rounded-2xl border border-line bg-surface p-2 shadow-[var(--shadow-card)] sm:flex sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2 px-3">
                  <Search size={17} className="shrink-0 text-ink-400" aria-hidden="true" />
                  <label htmlFor="home-search" className="sr-only">
                    Search events
                  </label>
                  <input
                    id="home-search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search events, artists, or venues"
                    className="h-11 w-full min-w-0 bg-transparent text-[13px] text-ink-950 outline-none placeholder:text-ink-400"
                  />
                </div>

                <div className="h-px bg-line sm:h-7 sm:w-px" />

                <div className="flex items-center gap-2 px-3 sm:w-[168px]">
                  <MapPin size={16} className="shrink-0 text-ink-400" aria-hidden="true" />
                  <label htmlFor="home-city" className="sr-only">
                    City
                  </label>
                  <select
                    id="home-city"
                    value={city}
                    onChange={(event) => setCity(event.target.value)}
                    className="h-11 w-full bg-transparent text-[13px] font-medium text-ink-800 outline-none"
                  >
                    <option value="">All cities</option>
                    {cities.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  className={buttonStyles({ size: 'md', className: 'w-full sm:w-auto' })}
                >
                  Find events
                  <ArrowRight size={15} />
                </button>
              </form>

              <div className="reveal reveal-delay-3 mt-5 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium text-ink-500">Popular:</span>
                {eventCategories.slice(0, 4).map((category) => (
                  <Link
                    key={category}
                    to={`/events?category=${encodeURIComponent(category)}`}
                    className="rounded-full border border-line bg-surface px-3 py-1.5 text-[11px] font-medium text-ink-700 transition-colors hover:border-action-hover hover:text-action-hover"
                  >
                    {category}
                  </Link>
                ))}
              </div>

              <div className="reveal reveal-delay-3 mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-ink-500">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-accent-strong" />
                  Exact seat selection
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-accent-strong" />
                  Live availability
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-accent-strong" />
                  Verified entry
                </span>
              </div>
            </div>

            <div className="reveal reveal-delay-2 relative">
              {loading ? (
                <div className="aspect-[4/4.6] w-full animate-pulse rounded-3xl bg-surface-soft" />
              ) : featured ? (
                <Link
                  to={`/events/${featured.id}`}
                  className="group relative block aspect-[4/4.6] overflow-hidden rounded-3xl bg-night shadow-[var(--shadow-float)]"
                >
                  {featured.imageUrl ? (
                    <img
                      src={featured.imageUrl}
                      alt={`${featured.title} cover`}
                      className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]"
                    />
                  ) : null}
                  <div className="absolute inset-0 bg-linear-to-t from-black/90 via-black/20 to-transparent" />

                  <span className="absolute left-4 top-4 rounded-full bg-volt px-3 py-1.5 text-[10px] font-bold text-night">
                    Featured tonight
                  </span>

                  <div className="absolute inset-x-0 bottom-0 p-5 text-white sm:p-6">
                    <p className="flex items-center gap-2 text-[11px] font-medium text-white/75">
                      <CalendarDays size={13} />
                      {formatEventDate(featured.startsAt, featured.timezone)}
                    </p>
                    <h2 className="mt-2 font-display text-[24px] font-extrabold leading-[1.08] tracking-[-0.035em] sm:text-[28px]">
                      {featured.title}
                    </h2>
                    <p className="mt-2 flex items-center gap-1.5 text-[12px] text-white/75">
                      <MapPin size={13} />
                      {featured.venueName}, {featured.city}
                    </p>
                    <div className="mt-4 flex items-center justify-between rounded-xl bg-white/10 px-3.5 py-2.5">
                      <span className="text-[12px] font-semibold">
                        From {formatMoney(featured.minPriceMinor, featured.currency)}
                      </span>
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                        View event
                        <ArrowUpRight size={13} />
                      </span>
                    </div>
                  </div>
                </Link>
              ) : (
                <div className="flex aspect-[4/4.6] flex-col items-center justify-center rounded-3xl border border-line bg-surface p-8 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-wash-soft text-action-hover">
                    <CalendarDays size={22} />
                  </div>
                  <p className="mt-4 font-display text-lg font-bold text-ink-950">
                    The next event is being prepared
                  </p>
                  <p className="mt-2 max-w-xs text-[12px] leading-6 text-ink-500">
                    Public listings will appear here as soon as an organizer publishes them.
                  </p>
                </div>
              )}

              {featured ? (
                <div className="absolute -bottom-5 left-4 hidden items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 shadow-[var(--shadow-float)] sm:flex">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-wash-soft text-action-hover">
                    <UsersRound size={17} />
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold text-ink-950">
                      {featured.seatCount.toLocaleString('en-IN')} seats in this room
                    </p>
                    <p className="text-[10px] text-ink-500">
                      Live availability, updated in real time
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-7xl px-5 py-6 sm:px-8">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {eventCategories.map((category) => {
              const Icon = categoryIcons[category];
              const count = categoryCounts.get(category) ?? 0;

              return (
                <Link
                  key={category}
                  to={`/events?category=${encodeURIComponent(category)}`}
                  className="group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-surface-soft"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-wash-soft text-action-hover transition-colors group-hover:bg-action group-hover:text-on-action">
                    <Icon size={16} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[12px] font-semibold text-ink-800">
                      {category}
                    </span>
                    <span className="block text-[10px] text-ink-400">
                      {loading ? 'Loading' : `${count} listed`}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Featured events</p>
            <h2 className="mt-2 font-display text-[30px] font-extrabold tracking-[-0.04em] text-ink-950 sm:text-[38px]">
              Rooms worth leaving home for
            </h2>
          </div>
          <Link
            to="/events"
            className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-action-hover transition-colors hover:text-accent-strong"
          >
            See all events
            <ArrowUpRight size={14} />
          </Link>
        </div>

        <div className="mt-7">
          {error ? (
            <div className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-surface p-6">
              <p className="text-[13px] text-ink-600">{error}</p>
              <button
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
                className={buttonStyles({ variant: 'secondary', size: 'sm' })}
              >
                <RefreshCw size={14} />
                Try again
              </button>
            </div>
          ) : loading ? (
            <FeaturedSkeleton />
          ) : featuredRow.length > 0 ? (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {featuredRow.map((event, index) => (
                <EventCard key={event.id} event={event} featured={index === 0} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-line-strong bg-surface p-10 text-center">
              <p className="font-display text-lg font-bold text-ink-950">No public events yet</p>
              <p className="mx-auto mt-2 max-w-md text-[12px] leading-6 text-ink-500">
                Organizers can publish a draft with seats and it will appear here immediately.
              </p>
              <Link to="/events" className={buttonStyles({ size: 'sm', className: 'mt-4' })}>
                Open discovery
              </Link>
            </div>
          )}
        </div>
      </section>

      {hasTrending ? (
        <section className="bg-surface-soft/70">
          <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
            <div className="grid gap-8 lg:grid-cols-[0.7fr_1.3fr] lg:gap-12">
              <div>
                <p className="eyebrow">
                  {weekEvents.length > 0 ? 'Trending this week' : 'Coming up next'}
                </p>
                <h2 className="mt-2 max-w-sm font-display text-[30px] font-extrabold leading-[1.02] tracking-[-0.04em] text-ink-950 sm:text-[38px]">
                  The calendar is filling up
                </h2>
                <p className="mt-3 max-w-sm text-[13px] leading-6 text-ink-600">
                  {weekEvents.length > 0
                    ? 'Live listings happening in the next seven days, pulled straight from the public calendar.'
                    : 'The next live listings on the public calendar.'}
                </p>
                <Link
                  to="/events"
                  className={buttonStyles({ variant: 'secondary', size: 'sm', className: 'mt-5' })}
                >
                  Browse the full calendar
                  <ArrowUpRight size={14} />
                </Link>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {trending.map((event) => (
                  <CompactEventCard key={event.id} event={event} />
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {eventCategories.map((category) => {
            const Icon = categoryIcons[category];
            return (
              <Link
                key={category}
                to={`/events?category=${encodeURIComponent(category)}`}
                className="group flex items-center justify-between rounded-2xl border border-line bg-surface px-5 py-4 transition duration-200 hover:-translate-y-0.5 hover:border-action-hover"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-wash-soft text-action-hover">
                    <Icon size={18} />
                  </span>
                  <div>
                    <p className="text-[13px] font-semibold text-ink-950">{category}</p>
                    <p className="text-[10px] text-ink-400">
                      {loading
                        ? 'Loading listings'
                        : `${categoryCounts.get(category) ?? 0} events listed`}
                    </p>
                  </div>
                </div>
                <ArrowUpRight
                  size={16}
                  className="text-ink-300 transition-colors group-hover:text-action-hover"
                />
              </Link>
            );
          })}

          <Link
            to="/events"
            className="group flex items-center justify-between rounded-2xl bg-night px-5 py-4 text-white transition duration-200 hover:-translate-y-0.5 hover:brightness-110"
          >
            <div>
              <p className="text-[13px] font-semibold">See everything</p>
              <p className="text-[10px] text-white/60">Search the full calendar</p>
            </div>
            <ArrowRight
              size={17}
              className="text-volt transition-transform group-hover:translate-x-1"
            />
          </Link>
        </div>
      </section>

      <section id="how" className="scroll-mt-24 border-y border-line bg-surface">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="eyebrow">How it works</p>
              <h2 className="mt-2 max-w-md font-display text-[32px] font-extrabold leading-[1.02] tracking-[-0.045em] text-ink-950 sm:text-[46px]">
                Three steps.
                <br />
                No guesswork.
              </h2>
              <p className="mt-4 max-w-sm text-[13px] leading-6 text-ink-500">
                A booking flow built around the room, not around a countdown that lies to you.
              </p>
            </div>

            <div className="space-y-3">
              {steps.map(({ icon: Icon, title, body }, index) => (
                <div
                  key={title}
                  className="flex gap-4 rounded-2xl border border-line bg-canvas p-5 sm:gap-5 sm:p-6"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-volt text-night">
                    <Icon size={19} />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-ink-400">0{index + 1}</span>
                      <h3 className="font-display text-[18px] font-bold tracking-[-0.02em] text-ink-950">
                        {title}
                      </h3>
                    </div>
                    <p className="mt-1.5 max-w-xl text-[12px] leading-6 text-ink-600">{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="ticket" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-16 sm:px-8 sm:py-24">
        <div className="grid items-center gap-12 lg:grid-cols-[1fr_0.9fr]">
          <div>
            <p className="eyebrow">The entry code</p>
            <h2 className="mt-2 max-w-xl font-display text-[32px] font-extrabold leading-[1.02] tracking-[-0.045em] text-ink-950 sm:text-[46px]">
              A ticket that behaves like a ticket.
            </h2>
            <p className="mt-5 max-w-lg text-[14px] leading-7 text-ink-600">
              No mystery attachments. No “check your email” dead ends. Your entry code is issued
              after payment is confirmed and checked every time it is scanned at the door.
            </p>

            <div className="mt-7 space-y-3 border-t border-line pt-6">
              {[
                'One ticket per confirmed seat',
                'Unique QR entry code',
                'Redeemed once at the door',
              ].map((item) => (
                <div key={item} className="flex items-center gap-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-wash-soft text-action-hover">
                    <CheckCircle2 size={12} />
                  </span>
                  <span className="text-[13px] text-ink-700">{item}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[420px]">
            <div
              className="absolute -inset-6 -z-10 rounded-[40px] bg-glow-soft/60 blur-2xl"
              aria-hidden="true"
            />
            <div className="ticket-cutouts relative rotate-[-1.5deg] overflow-hidden rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-float)] transition-transform duration-500 hover:rotate-0">
              <div className="flex items-start justify-between border-b border-line pb-4">
                <div>
                  <p className="text-[10px] font-semibold text-ink-400">Entry pass preview</p>
                  <p className="mt-1.5 font-display text-[20px] font-extrabold leading-tight tracking-[-0.03em] text-ink-950">
                    {featured?.title ?? 'Your next live event'}
                  </p>
                  <p className="mt-1 text-[11px] text-ink-500">
                    {featured
                      ? formatEventDateLong(featured.startsAt, featured.timezone)
                      : 'Date shown after booking'}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-volt px-2.5 py-1 text-[9px] font-bold text-night">
                  ADMIT ONE
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 py-5">
                <div>
                  <p className="text-[9px] font-semibold text-ink-400">Venue</p>
                  <p className="mt-1 text-[12px] font-semibold text-ink-900">
                    {featured?.venueName ?? 'The room you choose'}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] font-semibold text-ink-400">City</p>
                  <p className="mt-1 text-[12px] font-semibold text-ink-900">
                    {featured?.city ?? 'Your city'}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] font-semibold text-ink-400">Seat</p>
                  <p className="mt-1 text-[12px] font-semibold text-ink-900">Assigned at booking</p>
                </div>
                <div>
                  <p className="text-[9px] font-semibold text-ink-400">Status</p>
                  <p className="mt-1 text-[12px] font-semibold text-success-700">
                    Issued after payment
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 border-t border-dashed border-line-strong pt-5">
                <div
                  className="qr-fabric h-20 w-20 shrink-0 rounded-lg border border-line"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-[11px] font-semibold text-ink-900">QR entry code</p>
                  <p className="mt-1 text-[10px] leading-5 text-ink-500">
                    Checked against EventSync at the door. One scan, one entry.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-line bg-surface-soft/70">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="max-w-2xl">
            <p className="eyebrow">The EventSync standard</p>
            <h2 className="mt-2 font-display text-[30px] font-extrabold leading-[1.02] tracking-[-0.04em] text-ink-950 sm:text-[38px]">
              Built for the room.
            </h2>
            <p className="mt-3 text-[13px] leading-6 text-ink-600">
              Every seat has one owner, every hold has a clock, and every payment is accounted for.
            </p>
          </div>

          <div className="mt-8 grid gap-3 md:grid-cols-3">
            {principles.map(({ icon: Icon, title, body }) => (
              <div key={title} className="rounded-2xl border border-line bg-surface p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-wash-soft text-action-hover">
                  <Icon size={18} />
                </span>
                <h3 className="mt-5 font-display text-[17px] font-bold tracking-[-0.02em] text-ink-950">
                  {title}
                </h3>
                <p className="mt-2 text-[12px] leading-6 text-ink-500">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
        <div className="relative overflow-hidden rounded-3xl bg-night px-6 py-10 text-white sm:px-10 sm:py-14">
          <div
            className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-volt/20 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative flex flex-col gap-7 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-[11px] font-semibold text-glow-strong">The rooms are open</p>
              <h2 className="mt-2 max-w-2xl font-display text-[30px] font-extrabold leading-[1.02] tracking-[-0.045em] sm:text-[42px]">
                Be early to the good rooms.
              </h2>
              <p className="mt-3 max-w-lg text-[13px] leading-6 text-white/65">
                Discover what is on, pick the seat you actually want, and let the hold clock do the
                rest.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                to={user?.role === 'ORGANIZER' ? '/organizer' : '/events'}
                className={buttonStyles({ variant: 'accent', size: 'lg' })}
              >
                {user?.role === 'ORGANIZER' ? 'Open organizer' : 'Browse events'}
                <ArrowRight size={15} />
              </Link>
              {!user ? (
                <Link
                  to="/register"
                  className="inline-flex h-12 items-center justify-center rounded-full border border-white/25 px-6 text-[13px] font-semibold text-white transition-colors hover:border-white/50"
                >
                  Create an account
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
