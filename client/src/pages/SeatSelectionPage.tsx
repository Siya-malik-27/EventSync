import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  MapPin,
  RefreshCw,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import type { EventSeatMap, SeatHold, SeatMapSeat } from '@eventsync/shared';
import { Button } from '../components/ui/Button';
import { buttonStyles } from '../components/ui/button-styles';
import { useAuth } from '../features/auth/useAuth';
import { createBookingCheckout } from '../features/bookings/booking-api';
import { formatEventDateLong, formatMoney } from '../features/events/event-format';
import { SeatMapPanel } from '../features/seats/SeatMapPanel';
import { SeatOrderSummary } from '../features/seats/SeatOrderSummary';
import {
  createSeatHold,
  getEventSeatMap,
  getSeatHold,
  releaseSeatHold,
} from '../features/seats/seat-api';
import {
  clearStoredSeatHold,
  readStoredSeatHold,
  writeStoredSeatHold,
} from '../features/seats/seat-hold-storage';
import {
  useEventSeatSocket,
  type SeatConnectionState,
} from '../features/seats/use-event-seat-socket';
import { ApiError } from '../lib/api';
import { cn } from '../lib/cn';

const MAX_SEATS_PER_HOLD = 6;

type NoticeTone = 'info' | 'success' | 'warning' | 'error';

type Notice = {
  tone: NoticeTone;
  message: string;
};

const noticeStyles: Record<NoticeTone, string> = {
  info: 'rounded-xl border border-line bg-surface text-ink-700',
  success: 'rounded-xl border border-success-600/20 bg-success-100 text-success-700',
  warning: 'rounded-xl border border-amber-500/25 bg-amber-100 text-amber-600',
  error: 'rounded-xl border border-danger-500/25 bg-danger-100 text-danger-600',
};

const noticeLabels: Record<NoticeTone, string> = {
  info: 'Note',
  success: 'All set',
  warning: 'Heads up',
  error: 'Something went wrong',
};

function formatCountdown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.max(0, totalSeconds % 60);

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function conflictSeatIds(details: unknown): string[] {
  if (!details || typeof details !== 'object' || !('seatIds' in details)) return [];

  const candidate = (details as { seatIds?: unknown }).seatIds;
  return Array.isArray(candidate)
    ? candidate.filter((value): value is string => typeof value === 'string')
    : [];
}

function NoticeBanner({ notice, onDismiss }: { notice: Notice; onDismiss: () => void }) {
  return (
    <div
      role={notice.tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'mb-6 flex items-start justify-between gap-4 px-4 py-3',
        noticeStyles[notice.tone],
      )}
    >
      <div>
        <p className="text-[10px] font-semibold opacity-70">{noticeLabels[notice.tone]}</p>
        <p className="mt-1 text-[12px] leading-5">{notice.message}</p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="shrink-0 p-1 transition-opacity hover:opacity-70"
        aria-label="Dismiss message"
      >
        <X size={14} />
      </button>
    </div>
  );
}

function ConnectionPill({
  connection,
  isRefreshing,
}: {
  connection: SeatConnectionState;
  isRefreshing: boolean;
}) {
  if (connection === 'offline') {
    return (
      <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/25 bg-amber-100 px-3 py-1.5 text-[10px] font-semibold text-amber-600">
        <WifiOff size={12} />
        Live updates paused
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-[10px] font-semibold text-ink-500">
      <span className="relative flex h-2 w-2">
        {connection === 'live' ? (
          <span className="absolute inline-flex h-full w-full animate-ping bg-accent/50" />
        ) : null}
        <span className="relative inline-flex h-2 w-2 rounded-full bg-accent-strong" />
      </span>
      {connection === 'connecting' ? 'Connecting live updates' : 'Live seat map'}
      {isRefreshing ? <RefreshCw size={10} className="ml-1 animate-spin" /> : null}
    </span>
  );
}

function SeatPageSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="border-b border-line bg-surface">
        <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
          <div className="h-3 w-36 rounded bg-surface-soft" />
          <div className="mt-5 h-10 w-2/3 max-w-xl rounded bg-surface-soft" />
          <div className="mt-4 h-3 w-72 rounded bg-surface-soft" />
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="h-[520px] rounded-2xl border border-line bg-surface-soft" />
          <div className="h-[420px] rounded-2xl border border-line bg-surface-soft" />
        </div>
      </div>
    </div>
  );
}

export function SeatSelectionPage() {
  const { id } = useParams<{ id: string }>();
  const { user, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [seatMap, setSeatMap] = useState<EventSeatMap | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFoundState, setNotFoundState] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [hold, setHold] = useState<SeatHold | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [isHolding, setIsHolding] = useState(false);
  const [isReleasing, setIsReleasing] = useState(false);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [restoringHold, setRestoringHold] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);

  const hasLoadedRef = useRef(false);
  const serverOffsetRef = useRef(0);

  useEffect(() => {
    hasLoadedRef.current = false;
    setSeatMap(null);
    setSelectedSeatIds([]);
    setHold(null);
    setNotice(null);
    setLoadError(null);
    setNotFoundState(false);
    setActiveSectionId(null);
    setRemainingSeconds(0);
    setLoading(true);
  }, [id]);

  useEffect(() => {
    if (!id) {
      setNotFoundState(true);
      setLoading(false);
      return;
    }

    if (authLoading) return;

    let active = true;
    const initial = !hasLoadedRef.current;

    if (initial) {
      setLoading(true);
    } else {
      setIsRefreshing(true);
    }

    setLoadError(null);

    getEventSeatMap(id)
      .then((map) => {
        if (!active) return;

        hasLoadedRef.current = true;
        setSeatMap(map);
        setNotFoundState(false);
        setActiveSectionId((current) =>
          current && map.sections.some((section) => section.id === current)
            ? current
            : (map.sections[0]?.id ?? null),
        );
        serverOffsetRef.current = new Date(map.serverTime).getTime() - Date.now();
      })
      .catch((error) => {
        if (!active) return;

        if (error instanceof ApiError && error.status === 404) {
          setNotFoundState(true);
        } else {
          setLoadError(
            error instanceof ApiError ? error.message : 'Could not load the live seat map.',
          );
        }
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
        setIsRefreshing(false);
      });

    return () => {
      active = false;
    };
  }, [id, authLoading, user?.id, refreshKey]);

  useEffect(() => {
    if (!id || authLoading || !user) return;

    const stored = readStoredSeatHold(id, user.id);
    if (!stored || hold?.id === stored.holdId) return;

    let active = true;
    setRestoringHold(true);

    getSeatHold(stored.holdId)
      .then((restored) => {
        if (!active) return;

        serverOffsetRef.current = new Date(restored.serverTime).getTime() - Date.now();
        writeStoredSeatHold(id, {
          holdId: restored.id,
          userId: user.id,
          expiresAt: restored.expiresAt,
        });
        setHold(restored);
        setSelectedSeatIds(restored.seatIds);
      })
      .catch((error) => {
        if (!active) return;

        if (
          (error instanceof ApiError && error.status === 404) ||
          (error instanceof ApiError && error.status === 403)
        ) {
          clearStoredSeatHold(id);
          return;
        }

        setNotice({
          tone: 'error',
          message: 'We could not restore your saved hold. Try refreshing this page in a moment.',
        });
      })
      .finally(() => {
        if (active) setRestoringHold(false);
      });

    return () => {
      active = false;
    };
  }, [id, authLoading, user, hold?.id]);

  useEffect(() => {
    if (!seatMap) return;

    if (hold) {
      const sameSelection =
        selectedSeatIds.length === hold.seatIds.length &&
        selectedSeatIds.every((seatId) => hold.seatIds.includes(seatId));

      if (!sameSelection) setSelectedSeatIds(hold.seatIds);
      return;
    }

    const available = new Set(
      seatMap.sections
        .flatMap((section) => section.rows)
        .flatMap((row) => row.seats)
        .filter((seat) => seat.status === 'AVAILABLE')
        .map((seat) => seat.id),
    );

    const next = selectedSeatIds.filter((seatId) => available.has(seatId));

    if (next.length !== selectedSeatIds.length) {
      setSelectedSeatIds(next);
      setNotice({
        tone: 'warning',
        message: 'Some selected seats were taken while you were choosing. They were removed.',
      });
    }
  }, [seatMap, hold, selectedSeatIds]);

  useEffect(() => {
    if (!hold) {
      setRemainingSeconds(0);
      return;
    }

    let expired = false;
    let recheckTimer: number | undefined;
    const activeHold = hold;

    function updateCountdown() {
      const nowMs = Date.now() + serverOffsetRef.current;
      const remaining = Math.max(
        0,
        Math.ceil((new Date(activeHold.expiresAt).getTime() - nowMs) / 1000),
      );

      setRemainingSeconds(remaining);

      if (remaining <= 0 && !expired) {
        expired = true;

        if (id) clearStoredSeatHold(id);
        setHold(null);
        setSelectedSeatIds([]);
        setNotice({
          tone: 'warning',
          message: 'Your hold expired. The seats are back on the map for everyone.',
        });
        setRefreshKey((key) => key + 1);

        recheckTimer = window.setTimeout(() => {
          setRefreshKey((key) => key + 1);
        }, 1_200);
      }
    }

    updateCountdown();
    const interval = window.setInterval(updateCountdown, 1_000);

    return () => {
      window.clearInterval(interval);
      if (recheckTimer) window.clearTimeout(recheckTimer);
    };
  }, [hold, id]);

  const allSeats = useMemo(
    () => seatMap?.sections.flatMap((section) => section.rows.flatMap((row) => row.seats)) ?? [],
    [seatMap],
  );

  const seatLookup = useMemo(() => new Map(allSeats.map((seat) => [seat.id, seat])), [allSeats]);

  const maxSeats = Math.min(
    MAX_SEATS_PER_HOLD,
    seatMap?.event.maxSeatsPerOrder ?? MAX_SEATS_PER_HOLD,
  );

  const selectionIds = hold ? hold.seatIds : selectedSeatIds;
  const selectedSeats = selectionIds
    .map((seatId) => seatLookup.get(seatId))
    .filter((seat): seat is SeatMapSeat => Boolean(seat));

  const totalMinor = selectedSeats.reduce((sum, seat) => sum + seat.priceMinor, 0);
  const currency = selectedSeats[0]?.currency ?? seatMap?.event.currency ?? 'INR';
  const hasOwnHoldElsewhere = Boolean(
    seatMap && !hold && !restoringHold && allSeats.some((seat) => seat.heldByMe),
  );

  useEffect(() => {
    if (!seatMap || !hold) return;

    const heldSeats = hold.seatIds
      .map((seatId) => seatLookup.get(seatId))
      .filter((seat): seat is SeatMapSeat => Boolean(seat));

    if (heldSeats.length !== hold.seatIds.length) return;

    const mapIsNewer = new Date(seatMap.serverTime).getTime() > new Date(hold.createdAt).getTime();

    if (!mapIsNewer || !heldSeats.every((seat) => seat.status === 'AVAILABLE')) return;

    // A stale snapshot can race a brand-new hold, so confirm with the hold
    // endpoint before clearing anything locally.
    let active = true;

    getSeatHold(hold.id).catch((error) => {
      if (!active) return;
      if (error instanceof ApiError && (error.status === 404 || error.status === 403)) {
        if (id) clearStoredSeatHold(id);
        setHold(null);
        setSelectedSeatIds([]);
        setNotice({
          tone: 'warning',
          message: 'Your hold was released elsewhere. The seats are open again.',
        });
      }
    });

    return () => {
      active = false;
    };
  }, [seatMap, seatLookup, hold, id]);

  const refreshSeats = useCallback(() => {
    setRefreshKey((key) => key + 1);
  }, []);

  const { connection, retry } = useEventSeatSocket(id, refreshSeats);

  useEffect(() => {
    if (connection !== 'offline' || !id) return;

    const interval = window.setInterval(() => {
      setRefreshKey((key) => key + 1);
    }, 20_000);

    return () => window.clearInterval(interval);
  }, [connection, id]);

  useEffect(() => {
    function handleFocus() {
      setRefreshKey((key) => key + 1);
    }

    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, []);

  function handleToggleSeat(seat: SeatMapSeat) {
    if (hold) {
      setNotice({
        tone: 'info',
        message: 'Release your current hold before choosing different seats.',
      });
      return;
    }

    if (seat.status !== 'AVAILABLE') return;

    if (!selectedSeatIds.includes(seat.id) && selectedSeatIds.length >= maxSeats) {
      setNotice({
        tone: 'info',
        message: `You can choose up to ${maxSeats} seats for this event.`,
      });
      return;
    }

    setSelectedSeatIds((current) => {
      if (current.includes(seat.id)) {
        return current.filter((seatId) => seatId !== seat.id);
      }

      if (current.length >= maxSeats) return current;
      return [...current, seat.id];
    });
    setNotice(null);
  }

  function handleSignIn() {
    navigate('/login', { state: { from: `/events/${id ?? ''}/seats` } });
  }

  async function handleHold() {
    if (!id || !seatMap) return;

    if (!user) {
      handleSignIn();
      return;
    }

    if (selectedSeatIds.length === 0) return;

    setIsHolding(true);
    setNotice(null);

    try {
      const created = await createSeatHold(id, selectedSeatIds);

      serverOffsetRef.current = new Date(created.serverTime).getTime() - Date.now();
      writeStoredSeatHold(id, {
        holdId: created.id,
        userId: user.id,
        expiresAt: created.expiresAt,
      });
      setHold(created);
      setSelectedSeatIds(created.seatIds);
      setNotice({
        tone: 'success',
        message: `${created.seatCount} ${
          created.seatCount === 1 ? 'seat is' : 'seats are'
        } held for 5 minutes. Continue to checkout to extend your window and pay.`,
      });
      setRefreshKey((key) => key + 1);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          setNotice({
            tone: 'error',
            message: 'Your session expired. Sign in again to hold seats.',
          });
        } else if (error.status === 409) {
          const conflicts = conflictSeatIds(error.details);

          if (conflicts.length > 0) {
            setSelectedSeatIds((current) =>
              current.filter((seatId) => !conflicts.includes(seatId)),
            );
          } else {
            setSelectedSeatIds([]);
          }

          setNotice({
            tone: 'warning',
            message: 'Some of those seats were just taken. Choose another one from the map.',
          });
          setRefreshKey((key) => key + 1);
        } else if (error.status === 503) {
          setNotice({
            tone: 'error',
            message:
              'Seat holds are briefly unavailable. Nothing was reserved, so it is safe to try again.',
          });
        } else {
          setNotice({ tone: 'error', message: error.message });
        }
      } else {
        setNotice({
          tone: 'error',
          message: 'We could not hold those seats. Check your connection and try again.',
        });
      }
    } finally {
      setIsHolding(false);
    }
  }

  async function handleRelease() {
    if (!hold) return;

    setIsReleasing(true);
    setNotice(null);

    try {
      await releaseSeatHold(hold.id);

      if (id) clearStoredSeatHold(id);
      setHold(null);
      setSelectedSeatIds([]);
      setNotice({
        tone: 'success',
        message: 'Seats released. They are back on the map for everyone.',
      });
      setRefreshKey((key) => key + 1);
    } catch (error) {
      setNotice({
        tone: 'error',
        message:
          error instanceof ApiError
            ? error.message
            : 'We could not release the hold. It will expire automatically.',
      });
    } finally {
      setIsReleasing(false);
    }
  }

  async function handleCheckout() {
    if (!hold) return;

    setIsCheckingOut(true);
    setNotice(null);

    try {
      const response = await createBookingCheckout({ holdId: hold.id });
      if (id) clearStoredSeatHold(id);
      navigate(`/checkout/${response.booking.id}`);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 404) {
          if (id) clearStoredSeatHold(id);
          setHold(null);
          setSelectedSeatIds([]);
          setRefreshKey((key) => key + 1);
          setNotice({
            tone: 'warning',
            message:
              'This hold is no longer active. It may have expired elsewhere. Pick your seats again.',
          });
        } else if (error.status === 409) {
          setNotice({ tone: 'warning', message: error.message });
          setRefreshKey((key) => key + 1);
        } else if (error.status === 401) {
          setNotice({
            tone: 'error',
            message: 'Your session expired. Sign in again to continue to checkout.',
          });
        } else if (error.status === 503) {
          setNotice({
            tone: 'error',
            message:
              'Checkout is briefly unavailable. Your seats are still held, so it is safe to try again.',
          });
        } else {
          setNotice({ tone: 'error', message: error.message });
        }
      } else {
        setNotice({
          tone: 'error',
          message:
            'We could not start checkout. Your seats are still held, so check your connection and try again.',
        });
      }
    } finally {
      setIsCheckingOut(false);
    }
  }

  if (loading) {
    return <SeatPageSkeleton />;
  }

  if (notFoundState) {
    return (
      <div className="mx-auto flex min-h-[70svh] max-w-3xl flex-col justify-center px-5 py-20 sm:px-8">
        <p className="eyebrow">Live seating</p>
        <h1 className="mt-3 font-display text-[42px] font-extrabold leading-[1] tracking-[-0.045em] text-ink-950 sm:text-[54px]">
          This floor plan is closed.
        </h1>
        <p className="mt-4 max-w-lg text-[13px] leading-6 text-ink-600">
          The event may have been unpublished, or the link is old. Head back to discovery to find
          another event.
        </p>
        <Link to="/events" className={`${buttonStyles({ size: 'md' })} mt-7 self-start`}>
          <ArrowLeft size={14} />
          Back to discovery
        </Link>
      </div>
    );
  }

  if (!seatMap) {
    return (
      <div className="mx-auto flex min-h-[60svh] max-w-3xl flex-col justify-center px-5 py-20 sm:px-8">
        <p className="eyebrow">Live seating</p>
        <h1 className="mt-3 font-display text-[38px] font-extrabold leading-[1] tracking-[-0.045em] text-ink-950">
          We lost the floor plan for a second.
        </h1>
        <p className="mt-4 text-[13px] leading-6 text-danger-600">
          {loadError ?? 'Could not load the live seat map.'}
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Button type="button" size="md" onClick={() => setRefreshKey((key) => key + 1)}>
            <RefreshCw size={14} />
            Try again
          </Button>
          <Link
            to={id ? `/events/${id}` : '/events'}
            className={buttonStyles({ variant: 'secondary', size: 'md' })}
          >
            Back to event
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto max-w-7xl px-5 py-7 sm:px-8 sm:py-9">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to={`/events/${seatMap.event.id}`}
              className="inline-flex items-center gap-2 text-[11px] font-medium text-ink-500 transition-colors hover:text-action-hover"
            >
              <ArrowLeft size={13} />
              Back to event
            </Link>
            <ConnectionPill connection={connection} isRefreshing={isRefreshing} />
          </div>

          <div className="mt-5 flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-3xl">
              <p className="eyebrow">Box office · choose your seat</p>
              <h1 className="mt-2 font-display text-[clamp(2.1rem,4.6vw,3.9rem)] font-extrabold leading-[0.98] tracking-[-0.05em] text-ink-950">
                {seatMap.event.title}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] font-medium text-ink-500">
                <span className="inline-flex items-center gap-2">
                  <CalendarDays size={13} className="text-accent-strong" />
                  {formatEventDateLong(seatMap.event.startsAt, seatMap.event.timezone)}
                </span>
                <span className="inline-flex items-center gap-2">
                  <MapPin size={13} className="text-accent-strong" />
                  {seatMap.event.venueName}, {seatMap.event.city}
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-canvas px-5 py-3.5 text-right">
              <p className="text-[10px] font-medium text-ink-500">House capacity</p>
              <p className="tabular mt-1 font-display text-[26px] font-extrabold leading-none tracking-[-0.04em] text-ink-950">
                {seatMap.event.seatCount}
              </p>
              <p className="mt-1 text-[10px] text-ink-400">seats · up to {maxSeats} at a time</p>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 pb-28 pt-8 sm:px-8 sm:pt-10 lg:pb-12">
        {connection !== 'live' ? (
          <div
            role="status"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-amber-100 px-4 py-3"
          >
            <div className="flex items-center gap-3">
              <WifiOff size={14} className="shrink-0 text-amber-600" />
              <p className="text-[12px] leading-5 text-amber-600">
                {connection === 'connecting'
                  ? 'Reconnecting to live seat updates. The map below is still readable.'
                  : 'Live updates are paused. We keep retrying, and you can refresh manually.'}
              </p>
            </div>
            <button
              type="button"
              onClick={retry}
              className="text-[10px] font-semibold text-amber-600 underline underline-offset-4 hover:text-amber-500"
            >
              Retry now
            </button>
          </div>
        ) : null}

        {loadError ? (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger-500/25 bg-danger-100 px-4 py-3"
          >
            <p className="text-[12px] leading-5 text-danger-600">{loadError}</p>
            <button
              type="button"
              onClick={() => setRefreshKey((key) => key + 1)}
              className="text-[10px] font-semibold text-danger-600 underline underline-offset-4 hover:text-danger-500"
            >
              Refresh map
            </button>
          </div>
        ) : null}

        {notice ? <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} /> : null}

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div>
            <SeatMapPanel
              seatMap={seatMap}
              activeSectionId={activeSectionId}
              selectedSeatIds={selectionIds}
              holdActive={Boolean(hold)}
              disabled={isHolding || restoringHold}
              onSectionChange={setActiveSectionId}
              onToggleSeat={handleToggleSeat}
            />

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {[
                {
                  number: '01',
                  title: 'Pick your seats',
                  body: `Choose up to ${maxSeats} open seats across the floor plan.`,
                },
                {
                  number: '02',
                  title: 'Hold for five minutes',
                  body: 'The seats lock for you while you decide. Checkout extends the hold to ten minutes while you pay.',
                },
                {
                  number: '03',
                  title: 'Pay, then carry the ticket',
                  body: 'Tickets are issued once payment is confirmed. Your QR entry code is ready immediately.',
                },
              ].map((step) => (
                <div key={step.number} className="rounded-2xl border border-line bg-surface p-4">
                  <p className="text-[10px] font-bold text-accent-strong">{step.number}</p>
                  <p className="mt-1.5 font-display text-[16px] font-bold tracking-[-0.02em] text-ink-950">
                    {step.title}
                  </p>
                  <p className="mt-1 text-[11px] leading-5 text-ink-500">{step.body}</p>
                </div>
              ))}
            </div>
          </div>

          <SeatOrderSummary
            userPresent={Boolean(user)}
            hold={hold}
            selectedSeats={selectedSeats}
            maxSeats={maxSeats}
            remainingSeconds={remainingSeconds}
            isHolding={isHolding}
            isReleasing={isReleasing}
            isCheckingOut={isCheckingOut}
            restoringHold={restoringHold}
            hasOwnHoldElsewhere={hasOwnHoldElsewhere}
            onHold={() => void handleHold()}
            onRelease={() => void handleRelease()}
            onCheckout={() => void handleCheckout()}
            onSignIn={handleSignIn}
          />
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
          <p className="inline-flex items-center gap-2 text-[10px] text-ink-500">
            <Users size={12} className="text-accent-strong" />
            {seatMap.event.seatCount} seats · {seatMap.sections.length} section
            {seatMap.sections.length === 1 ? '' : 's'}
          </p>
          <Link
            to={`/events/${seatMap.event.id}`}
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-ink-500 transition-colors hover:text-action-hover"
          >
            Read the event details
            <ArrowUpRight size={11} />
          </Link>
        </div>
      </div>

      {selectionIds.length > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 shadow-[0_-8px_30px_rgba(27,23,20,0.12)] backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3">
            {hold ? (
              <>
                <div>
                  <p className="text-[10px] font-medium text-ink-500">
                    Held ·{' '}
                    <span className="tabular font-semibold text-action-hover">
                      {formatCountdown(remainingSeconds)}
                    </span>{' '}
                    left
                  </p>
                  <p className="tabular mt-0.5 font-display text-[22px] font-extrabold leading-none tracking-[-0.04em] text-ink-950">
                    {formatMoney(totalMinor, currency)}
                  </p>
                </div>
                <Button
                  type="button"
                  size="md"
                  onClick={() => void handleCheckout()}
                  disabled={isCheckingOut}
                >
                  {isCheckingOut ? 'Starting…' : 'Checkout'}
                </Button>
              </>
            ) : (
              <>
                <div>
                  <p className="text-[10px] font-medium text-ink-500">
                    {selectedSeats.length} {selectedSeats.length === 1 ? 'seat' : 'seats'} selected
                  </p>
                  <p className="tabular mt-0.5 font-display text-[22px] font-extrabold leading-none tracking-[-0.04em] text-ink-950">
                    {formatMoney(totalMinor, currency)}
                  </p>
                </div>
                <Button
                  type="button"
                  size="md"
                  onClick={user ? () => void handleHold() : handleSignIn}
                  disabled={isHolding || restoringHold}
                >
                  {isHolding ? 'Holding…' : user ? 'Hold seats' : 'Sign in to hold'}
                </Button>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
