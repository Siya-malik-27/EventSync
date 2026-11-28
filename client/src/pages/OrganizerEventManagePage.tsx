import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Check,
  Circle,
  EyeOff,
  Globe2,
  MapPin,
  Users,
} from 'lucide-react';
import type { CreateEventInput, OrganizerEventDetail } from '@eventsync/shared';
import { Button } from '../components/ui/Button';
import { buttonStyles } from '../components/ui/button-styles';
import { EventForm } from '../features/events/EventForm';
import { EventStatusBadge } from '../features/events/EventStatusBadge';
import { OrganizerLayout } from '../features/events/OrganizerLayout';
import { SeatSectionEditor } from '../features/events/SeatSectionEditor';
import {
  archiveOrganizerEvent,
  getOrganizerEvent,
  publishOrganizerEvent,
  unpublishOrganizerEvent,
  updateOrganizerEvent,
} from '../features/events/event-api';
import { formatEventDateLong, formatMoney, toDatetimeLocal } from '../features/events/event-format';
import { ApiError } from '../lib/api';
import { cn } from '../lib/cn';

type PublishCheck = {
  label: string;
  ok: boolean;
  detail?: string;
};

function checksFor(event: OrganizerEventDetail): PublishCheck[] {
  return [
    {
      label: 'Description of at least 40 characters',
      ok: event.description.trim().length >= 40,
      detail: `${event.description.trim().length}/40`,
    },
    {
      label: 'Cover image URL',
      ok: Boolean(event.imageUrl),
      detail: event.imageUrl ? 'Added' : 'Missing',
    },
    {
      label: 'Start time in the future',
      ok: new Date(event.startsAt).getTime() > Date.now(),
      detail: formatEventDateLong(event.startsAt, event.timezone),
    },
    {
      label: 'At least one seat section',
      ok: event.sections.length > 0,
      detail: `${event.sections.length} section${event.sections.length === 1 ? '' : 's'}`,
    },
    {
      label: 'Seat map ready',
      ok: event.seatCount > 0,
      detail: `${event.seatCount} seats`,
    },
    {
      label: 'Max seats per order fits the room',
      ok: event.maxSeatsPerOrder <= event.seatCount && event.seatCount > 0,
      detail: `${event.maxSeatsPerOrder} per order`,
    },
  ];
}

function extractIssues(error: ApiError): string[] {
  const details = error.details as { issues?: unknown } | undefined;

  if (!details || !Array.isArray(details.issues)) {
    return [];
  }

  return details.issues
    .map((issue) => {
      if (issue && typeof issue === 'object' && 'message' in issue) {
        return String((issue as { message: unknown }).message);
      }
      return null;
    })
    .filter((message): message is string => Boolean(message));
}

export function OrganizerEventManagePage() {
  const { id } = useParams<{ id: string }>();
  const [event, setEvent] = useState<OrganizerEventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFoundState, setNotFoundState] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [publishIssues, setPublishIssues] = useState<string[]>([]);
  const [busyAction, setBusyAction] = useState<'publish' | 'unpublish' | 'archive' | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      if (!id) {
        setNotFoundState(true);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      setNotFoundState(false);

      try {
        const response = await getOrganizerEvent(id);
        if (active) setEvent(response);
      } catch (caught) {
        if (caught instanceof ApiError && caught.status === 404) {
          if (active) setNotFoundState(true);
        } else if (active) {
          setError(caught instanceof ApiError ? caught.message : 'Could not load this event.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [id, reloadKey]);

  async function saveMetadata(input: CreateEventInput) {
    if (!event) return;
    setFormError(null);
    setNotice(null);

    try {
      const updated = await updateOrganizerEvent(event.id, input);
      setEvent(updated);
      setNotice('Room details saved.');
    } catch (caught) {
      setFormError(
        caught instanceof ApiError ? caught.message : 'Could not save these details right now.',
      );
    }
  }

  async function publish() {
    if (!event) return;
    setBusyAction('publish');
    setActionError(null);
    setPublishIssues([]);
    setNotice(null);

    try {
      const updated = await publishOrganizerEvent(event.id);
      setEvent(updated);
      setNotice('Published. The room is now visible in discovery.');
    } catch (caught) {
      if (caught instanceof ApiError) {
        setPublishIssues(extractIssues(caught));
        setActionError(caught.message);
      } else {
        setActionError('Could not publish this event right now.');
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function unpublish() {
    if (!event) return;
    if (!window.confirm('Take this event off public discovery?')) return;

    setBusyAction('unpublish');
    setActionError(null);
    setNotice(null);

    try {
      const updated = await unpublishOrganizerEvent(event.id);
      setEvent(updated);
      setNotice('Unpublished. The public page is now hidden.');
    } catch (caught) {
      setActionError(
        caught instanceof ApiError ? caught.message : 'Could not unpublish this event right now.',
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function archive() {
    if (!event) return;
    if (
      !window.confirm(
        'Archive this event? It will be removed from discovery and the organizer list becomes read-only for this room.',
      )
    ) {
      return;
    }

    setBusyAction('archive');
    setActionError(null);
    setNotice(null);

    try {
      const updated = await archiveOrganizerEvent(event.id);
      setEvent(updated);
      setNotice('Archived. Existing data is kept, but this room is now closed.');
    } catch (caught) {
      setActionError(
        caught instanceof ApiError ? caught.message : 'Could not archive this event right now.',
      );
    } finally {
      setBusyAction(null);
    }
  }

  if (loading) {
    return (
      <OrganizerLayout
        eyebrow="Manage room"
        title="Opening the room…"
        description="Loading the latest event details and seat map."
        backTo="/organizer/events"
        backLabel="All events"
      >
        <div className="animate-pulse space-y-5" aria-hidden="true">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="h-[92px] rounded-2xl border border-line bg-surface-soft" />
            ))}
          </div>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="h-[32rem] rounded-2xl border border-line bg-surface-soft" />
            <div className="h-96 rounded-2xl border border-line bg-surface-soft" />
          </div>
        </div>
      </OrganizerLayout>
    );
  }

  if (notFoundState) {
    return (
      <OrganizerLayout
        eyebrow="Manage room"
        title="That room is not yours."
        description="It may have been removed, or it belongs to a different organizer."
        backTo="/organizer/events"
        backLabel="All events"
      >
        <Link to="/organizer/events" className={buttonStyles({ size: 'md' })}>
          <ArrowLeft size={14} />
          Back to your events
        </Link>
      </OrganizerLayout>
    );
  }

  if (error || !event) {
    return (
      <OrganizerLayout
        eyebrow="Manage room"
        title="The desk lost this file."
        description={error ?? 'Could not load this event.'}
        backTo="/organizer/events"
        backLabel="All events"
      >
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" size="md" onClick={() => setReloadKey((key) => key + 1)}>
            Try again
          </Button>
          <Link
            to="/organizer/events"
            className={buttonStyles({ variant: 'secondary', size: 'md' })}
          >
            All events
          </Link>
        </div>
      </OrganizerLayout>
    );
  }

  const checks = checksFor(event);
  const ready = checks.every((check) => check.ok);
  const archived = event.status === 'ARCHIVED';
  const floorPrice =
    event.sections.length > 0
      ? Math.min(...event.sections.map((section) => section.priceMinor))
      : null;

  return (
    <OrganizerLayout
      eyebrow={`Manage room · ${event.category}`}
      backTo="/organizer/events"
      backLabel="All events"
      title={event.title}
      description={`${formatEventDateLong(event.startsAt, event.timezone)} · ${
        event.venueName
      }, ${event.city}`}
      actions={
        <>
          <EventStatusBadge status={event.status} />
          <Link
            to={`/organizer/events/${event.id}/analytics`}
            className={buttonStyles({ variant: 'secondary', size: 'sm' })}
          >
            <BarChart3 size={13} />
            Analytics
          </Link>
          {event.status === 'PUBLISHED' ? (
            <Link
              to={`/events/${event.id}`}
              className={buttonStyles({ variant: 'secondary', size: 'sm' })}
            >
              <Globe2 size={13} />
              Public page
            </Link>
          ) : null}
        </>
      }
    >
      {notice ? (
        <div
          role="status"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-success-600/20 bg-success-100 px-4 py-3 text-[12px] leading-5 text-success-700"
        >
          <Check size={15} className="mt-0.5 shrink-0" />
          {notice}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Status', value: event.status.toLowerCase(), icon: Globe2 },
          {
            label: 'Starts',
            value: formatEventDateLong(event.startsAt, event.timezone),
            icon: CalendarDays,
          },
          {
            label: 'Seats',
            value: `${event.seatCount.toLocaleString('en-IN')} in ${event.sectionCount}`,
            icon: Users,
          },
          {
            label: 'Floor',
            value:
              floorPrice !== null
                ? `from ${formatMoney(floorPrice, event.currency)}`
                : 'No pricing',
            icon: MapPin,
          },
        ].map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="min-w-0 rounded-2xl border border-line bg-surface px-4 py-4 shadow-[var(--shadow-card)] sm:px-5"
          >
            <p className="flex items-center gap-1.5 text-[10px] font-medium text-ink-400">
              <Icon size={11} className="shrink-0 text-accent-strong" aria-hidden="true" />
              {label}
            </p>
            <p className="mt-2 truncate text-[12px] font-semibold text-ink-900">{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          {archived ? (
            <div className="rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-card)] sm:p-8">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-soft px-3 py-1 text-[10px] font-semibold text-ink-500">
                <Archive size={12} />
                Archived room
              </span>
              <p className="mt-4 font-display text-[26px] font-extrabold tracking-[-0.04em] text-ink-950">
                This event is closed.
              </p>
              <p className="mt-2 max-w-lg text-[12px] leading-6 text-ink-500">
                Archived events keep their history but cannot be edited, republished, or shown in
                discovery. Create a new draft if the room is coming back.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-4 text-[11px] text-ink-500">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays size={12} className="text-accent-strong" />
                  {formatEventDateLong(event.startsAt, event.timezone)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={12} className="text-accent-strong" />
                  {event.city}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users size={12} className="text-accent-strong" />
                  {event.seatCount} seats
                </span>
              </div>
            </div>
          ) : (
            <EventForm
              defaultValues={{
                title: event.title,
                description: event.description,
                category: event.category,
                venueName: event.venueName,
                address: event.address ?? '',
                city: event.city,
                imageUrl: event.imageUrl ?? '',
                startsAt: toDatetimeLocal(event.startsAt),
                endsAt: toDatetimeLocal(event.endsAt),
                timezone: event.timezone,
                maxSeatsPerOrder: event.maxSeatsPerOrder,
              }}
              submitLabel="Save changes"
              submittingLabel="Saving…"
              onSubmit={saveMetadata}
              serverError={formError}
            />
          )}
        </div>

        <aside className="h-fit lg:sticky lg:top-[96px]">
          <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <p className="text-[12px] font-semibold text-ink-900">Release desk</p>
                <p className="mt-0.5 text-[10px] text-ink-400">Publish state &amp; guardrails</p>
              </div>
              <EventStatusBadge status={event.status} />
            </div>

            <div className="px-5 py-5">
              {event.status === 'PUBLISHED' ? (
                <>
                  <p className="inline-flex items-center gap-1.5 rounded-full bg-success-100 px-2.5 py-1 text-[10px] font-semibold text-success-700">
                    <Globe2 size={12} />
                    Live in discovery
                  </p>
                  <p className="mt-3 text-[12px] leading-5 text-ink-500">
                    The room is public and cannot change its seat layout or pricing. Metadata edits
                    still go live immediately.
                  </p>
                  {event.publishedAt ? (
                    <p className="mt-3 text-[10px] text-ink-400">
                      Published {new Date(event.publishedAt).toLocaleDateString('en-IN')}
                    </p>
                  ) : null}
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    className="mt-5 w-full"
                    onClick={() => void unpublish()}
                    disabled={busyAction !== null}
                  >
                    <EyeOff size={13} />
                    {busyAction === 'unpublish' ? 'Unpublishing…' : 'Unpublish'}
                  </Button>
                </>
              ) : event.status === 'ARCHIVED' ? (
                <>
                  <p className="inline-flex items-center gap-1.5 rounded-full bg-surface-soft px-2.5 py-1 text-[10px] font-semibold text-ink-500">
                    <Archive size={12} />
                    Archived
                  </p>
                  <p className="mt-3 text-[12px] leading-5 text-ink-500">
                    This room is closed. Its data is preserved for records but nothing can be edited
                    or republished.
                  </p>
                </>
              ) : (
                <>
                  <p className="text-[10px] font-semibold text-ink-500">
                    {event.status === 'DRAFT' ? 'Not published yet' : 'Currently off sale'}
                  </p>
                  <p className="mt-2 text-[12px] leading-5 text-ink-500">
                    {ready
                      ? 'Everything on the checklist is complete. Publishing opens the room in public discovery.'
                      : 'Complete the checklist before this room can open in public discovery.'}
                  </p>

                  <ul className="mt-4 space-y-2.5">
                    {checks.map((check) => (
                      <li key={check.label} className="flex items-start gap-2.5">
                        {check.ok ? (
                          <Check size={13} className="mt-0.5 shrink-0 text-success-600" />
                        ) : (
                          <Circle size={13} className="mt-0.5 shrink-0 text-ink-300" />
                        )}
                        <span className="min-w-0">
                          <span
                            className={cn(
                              'block text-[11px] leading-5',
                              check.ok ? 'text-ink-700' : 'text-ink-500',
                            )}
                          >
                            {check.label}
                          </span>
                          {check.detail ? (
                            <span className="mt-0.5 block truncate text-[9px] text-ink-400">
                              {check.detail}
                            </span>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <Button
                    type="button"
                    size="md"
                    className="mt-5 w-full"
                    onClick={() => void publish()}
                    disabled={!ready || busyAction !== null}
                  >
                    <Globe2 size={13} />
                    {busyAction === 'publish'
                      ? 'Publishing…'
                      : event.status === 'UNPUBLISHED'
                        ? 'Republish'
                        : 'Publish event'}
                  </Button>
                  {!ready ? (
                    <p className="mt-2 text-center text-[10px] text-ink-400">
                      Checklist incomplete
                    </p>
                  ) : null}
                </>
              )}

              {actionError ? (
                <div
                  role="alert"
                  className="mt-5 rounded-xl border border-danger-500/25 bg-danger-100 px-3.5 py-3"
                >
                  <p className="inline-flex items-start gap-1.5 text-[11px] leading-5 text-danger-600">
                    <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                    {actionError}
                  </p>
                  {publishIssues.length > 0 ? (
                    <ul className="mt-2 list-inside list-disc space-y-1 pl-1 text-[10px] leading-4 text-danger-600">
                      {publishIssues.map((issue) => (
                        <li key={issue}>{issue}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </div>

            {!archived ? (
              <div className="border-t border-line px-5 py-3.5">
                <button
                  type="button"
                  onClick={() => void archive()}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 text-[10px] font-medium text-ink-400 transition-colors hover:text-danger-500 disabled:opacity-50"
                >
                  <Archive size={12} />
                  {busyAction === 'archive' ? 'Archiving…' : 'Archive this room'}
                </button>
              </div>
            ) : null}
          </div>

          <div className="mt-4 rounded-2xl bg-night p-5 text-white">
            <p className="text-[12px] font-semibold">Layout locks on publish</p>
            <p className="mt-1.5 text-[11px] leading-5 text-white/55">
              Seat sections and prices freeze the moment the room goes live, so no customer ever
              sees a map change under them. Unpublish only if you intend to reshape the room.
            </p>
          </div>
        </aside>
      </div>

      <div className="mt-10 border-t border-line pt-8">
        <SeatSectionEditor
          event={event}
          onEventChange={(updated) => {
            setEvent(updated);
            setActionError(null);
            setPublishIssues([]);
          }}
          onNotice={(message) => {
            setNotice(message);
            setFormError(null);
          }}
        />
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
        <Link
          to="/organizer/events"
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-500 transition-colors hover:text-action-hover"
        >
          <ArrowLeft size={12} />
          All events
        </Link>
        {event.status === 'PUBLISHED' ? (
          <Link
            to={`/events/${event.id}`}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-500 transition-colors hover:text-action-hover"
          >
            View customer page
            <ArrowUpRight size={12} />
          </Link>
        ) : null}
      </div>
    </OrganizerLayout>
  );
}
