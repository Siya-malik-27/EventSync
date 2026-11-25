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
      label: 'Seats generated',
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
      <div className="paper-noise min-h-[calc(100svh-5rem)] bg-paper-100">
        <div className="mx-auto max-w-7xl animate-pulse px-5 py-14 sm:px-8">
          <div className="h-3 w-32 bg-ink-950/10" />
          <div className="mt-6 h-14 w-2/3 bg-ink-950/10" />
          <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="h-[32rem] bg-ink-950/5" />
            <div className="h-96 bg-ink-950/5" />
          </div>
        </div>
      </div>
    );
  }

  if (notFoundState) {
    return (
      <OrganizerLayout
        eyebrow="Manage room"
        title="That room is not yours."
        description="It may have been removed, or it belongs to a different organizer."
      >
        <Link to="/organizer/events" className={buttonStyles({ variant: 'paper', size: 'md' })}>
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
      >
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="paper"
            size="md"
            onClick={() => setReloadKey((key) => key + 1)}
          >
            Try again
          </Button>
          <Link to="/organizer/events" className={buttonStyles({ variant: 'paperOutline', size: 'md' })}>
            All events
          </Link>
        </div>
      </OrganizerLayout>
    );
  }

  const checks = checksFor(event);
  const ready = checks.every((check) => check.ok);
  const archived = event.status === 'ARCHIVED';

  return (
    <OrganizerLayout
      eyebrow={`Organizer desk · ${event.category}`}
      title={
        <>
          {event.title}
          {event.status === 'DRAFT' ? <span className="text-coral-600">.</span> : null}
        </>
      }
      description={`${formatEventDateLong(event.startsAt, event.timezone)} · ${
        event.venueName
      }, ${event.city}`}
      actions={
        <>
          <EventStatusBadge status={event.status} className="border-ink-950/25" />
          <Link
            to={`/organizer/events/${event.id}/analytics`}
            className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}
          >
            <BarChart3 size={13} />
            Analytics
          </Link>
          {event.status === 'PUBLISHED' ? (
            <Link
              to={`/events/${event.id}`}
              className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}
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
          className="mb-6 border border-coral-500/30 bg-coral-500/10 px-4 py-3 font-mono text-[9px] uppercase tracking-[0.14em] text-coral-600"
        >
          {notice}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-px border border-ink-950/15 bg-ink-950/10 sm:grid-cols-4">
        {[
          ['Status', event.status.toLowerCase()],
          ['Starts', formatEventDateLong(event.startsAt, event.timezone)],
          ['Seats', `${event.seatCount.toLocaleString('en-IN')} in ${event.sectionCount}`],
          [
            'Floor',
            event.sections.length > 0
              ? `from ${formatMoney(
                  Math.min(...event.sections.map((section) => section.priceMinor)),
                  event.currency,
                )}`
              : 'no pricing',
          ],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0 bg-paper-100 px-4 py-4 sm:px-5 sm:py-5">
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45">
              {label}
            </p>
            <p className="mt-2 truncate font-mono text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-950/80">
              {value}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_360px]">
        <div>
          {archived ? (
            <div className="border border-ink-950/20 px-6 py-10">
              <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-ink-950/50">
                Archived room
              </p>
              <p className="mt-3 font-display text-3xl tracking-[-0.03em]">
                This event is closed.
              </p>
              <p className="mt-3 max-w-lg text-[13px] leading-6 text-ink-950/60">
                Archived events keep their history but cannot be edited, republished, or shown in
                discovery. Create a new draft if the room is coming back.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-950/50">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays size={12} />
                  {formatEventDateLong(event.startsAt, event.timezone)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={12} />
                  {event.city}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users size={12} />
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

        <aside className="h-fit border border-ink-950/20 lg:sticky lg:top-24">
          <div className="flex items-center justify-between border-b border-ink-950/15 px-5 py-4">
            <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-ink-950/60">
              Release desk
            </p>
            <EventStatusBadge status={event.status} />
          </div>

          <div className="px-5 py-5">
            {event.status === 'PUBLISHED' ? (
              <>
                <p className="inline-flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.16em] text-coral-600">
                  <Globe2 size={12} />
                  Live in discovery
                </p>
                <p className="mt-3 text-[12px] leading-5 text-ink-950/60">
                  The room is public and cannot change its seat layout or pricing. Metadata edits
                  still go live immediately.
                </p>
                {event.publishedAt ? (
                  <p className="mt-3 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/40">
                    Published {new Date(event.publishedAt).toLocaleDateString('en-IN')}
                  </p>
                ) : null}
                <Button
                  type="button"
                  variant="paperOutline"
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
                <p className="inline-flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/60">
                  <Archive size={12} />
                  Archived
                </p>
                <p className="mt-3 text-[12px] leading-5 text-ink-950/60">
                  This room is closed. Its data is preserved for records but nothing can be edited
                  or republished.
                </p>
              </>
            ) : (
              <>
                <p className="inline-flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/60">
                  {event.status === 'DRAFT' ? 'Not published yet' : 'Currently off sale'}
                </p>
                <p className="mt-3 text-[12px] leading-5 text-ink-950/60">
                  {ready
                    ? 'Everything on the checklist is complete. Publishing opens the room in public discovery.'
                    : 'Complete the checklist before this room can open in public discovery.'}
                </p>

                <ul className="mt-4 space-y-2.5">
                  {checks.map((check) => (
                    <li key={check.label} className="flex items-start gap-2.5">
                      {check.ok ? (
                        <Check size={13} className="mt-0.5 shrink-0 text-coral-600" />
                      ) : (
                        <Circle size={13} className="mt-0.5 shrink-0 text-ink-950/30" />
                      )}
                      <span className="min-w-0">
                        <span
                          className={
                            check.ok
                              ? 'block text-[11px] leading-5 text-ink-950/70'
                              : 'block text-[11px] leading-5 text-ink-950/60'
                          }
                        >
                          {check.label}
                        </span>
                        {check.detail ? (
                          <span className="mt-0.5 block truncate font-mono text-[7px] uppercase tracking-[0.12em] text-ink-950/35">
                            {check.detail}
                          </span>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>

                <Button
                  type="button"
                  variant="paper"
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
                  <p className="mt-2 text-center font-mono text-[7px] uppercase tracking-[0.14em] text-ink-950/40">
                    Checklist incomplete
                  </p>
                ) : null}
              </>
            )}

            {actionError ? (
              <div
                role="alert"
                className="mt-5 border-l-2 border-danger-400 bg-danger-400/10 px-3 py-2.5"
              >
                <p className="inline-flex items-start gap-1.5 text-[11px] leading-5 text-coral-600">
                  <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                  {actionError}
                </p>
                {publishIssues.length > 0 ? (
                  <ul className="mt-2 list-inside list-disc space-y-1 pl-1 text-[10px] leading-4 text-coral-600">
                    {publishIssues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>

          {!archived ? (
            <div className="border-t border-ink-950/15 px-5 py-4">
              <button
                type="button"
                onClick={() => void archive()}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/45 transition-colors hover:text-coral-600 disabled:opacity-50"
              >
                <Archive size={12} />
                {busyAction === 'archive' ? 'Archiving…' : 'Archive this room'}
              </button>
            </div>
          ) : null}
        </aside>
      </div>

      <div className="mt-16">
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

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-ink-950/15 pt-6">
        <Link
          to="/organizer/events"
          className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-950/50 transition-colors hover:text-coral-600"
        >
          <ArrowLeft size={12} />
          All events
        </Link>
        {event.status === 'PUBLISHED' ? (
          <Link
            to={`/events/${event.id}`}
            className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-950/50 transition-colors hover:text-coral-600"
          >
            View customer page
            <ArrowUpRight size={12} />
          </Link>
        ) : null}
      </div>
    </OrganizerLayout>
  );
}
