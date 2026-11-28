import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  MapPin,
  Printer,
  RefreshCw,
  ScanLine,
  ShieldCheck,
} from 'lucide-react';
import type { TicketDetail } from '@eventsync/shared';
import { Button } from '../components/ui/Button';
import { buttonStyles } from '../components/ui/button-styles';
import { TicketCard } from '../features/tickets/TicketCard';
import { getTicket } from '../features/tickets/ticket-api';
import { formatEventDateLong } from '../features/events/event-format';
import { ApiError } from '../lib/api';

function TicketSkeleton() {
  return (
    <div className="mx-auto max-w-5xl animate-pulse px-5 py-12 sm:px-8">
      <div className="h-3 w-28 rounded bg-surface-soft" />
      <div className="mt-5 h-12 w-2/3 rounded bg-surface-soft" />
      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="h-[540px] rounded-2xl bg-surface-soft" />
        <div className="h-72 rounded-2xl bg-surface-soft" />
      </div>
    </div>
  );
}

export function TicketPage() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFoundState, setNotFoundState] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!ticketId) {
      setNotFoundState(true);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    getTicket(ticketId)
      .then((response) => {
        if (!active) return;
        setTicket(response.ticket);
        setNotFoundState(false);
      })
      .catch((cause) => {
        if (!active) return;
        if (cause instanceof ApiError && cause.status === 404) {
          setNotFoundState(true);
        } else {
          setError(
            cause instanceof ApiError
              ? cause.message
              : 'We could not load this ticket. Check your connection and try again.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [ticketId, reloadKey]);

  if (loading) return <TicketSkeleton />;

  if (!ticketId || notFoundState) {
    return (
      <div className="mx-auto flex min-h-[70svh] max-w-3xl flex-col justify-center px-5 py-20 sm:px-8">
        <p className="eyebrow">QR ticket</p>
        <h1 className="mt-3 font-display text-[42px] font-extrabold leading-[1] tracking-[-0.045em] text-ink-950 sm:text-[54px]">
          This ticket is not here.
        </h1>
        <p className="mt-4 max-w-lg text-[13px] leading-6 text-ink-600">
          Tickets are only visible to the buyer and the event&apos;s organizer. If you just paid,
          open the booking to find the latest ticket.
        </p>
        <Link to="/bookings" className={`${buttonStyles({ size: 'md' })} mt-7 self-start`}>
          <ArrowLeft size={14} />
          My bookings
        </Link>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="mx-auto flex min-h-[60svh] max-w-3xl flex-col justify-center px-5 py-20 sm:px-8">
        <p className="eyebrow">QR ticket</p>
        <h1 className="mt-3 font-display text-[38px] font-extrabold leading-[1] tracking-[-0.045em] text-ink-950">
          We lost this ticket for a second.
        </h1>
        <p className="mt-4 text-[13px] leading-6 text-danger-600">
          {error ?? 'Could not load this ticket.'}
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Button type="button" size="md" onClick={() => setReloadKey((key) => key + 1)}>
            <RefreshCw size={14} />
            Try again
          </Button>
          <Link to="/bookings" className={buttonStyles({ variant: 'secondary', size: 'md' })}>
            Back to bookings
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-canvas">
      <section className="border-b border-line bg-surface print:hidden">
        <div className="mx-auto max-w-5xl px-5 pb-8 pt-8 sm:px-8 sm:pb-10 sm:pt-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/bookings"
              className="inline-flex items-center gap-2 text-[11px] font-medium text-ink-500 transition-colors hover:text-action-hover"
            >
              <ArrowLeft size={13} />
              All bookings
            </Link>
            <span className="rounded-full border border-line bg-canvas px-3 py-1.5 text-[10px] font-semibold text-ink-500">
              {ticket.bookingReference} · QR v{ticket.qrVersion}
            </span>
          </div>

          <div className="mt-6">
            <p className="eyebrow">Entry pass</p>
            <h1 className="mt-2 font-display text-[clamp(2.3rem,5vw,4rem)] font-extrabold leading-[1] tracking-[-0.05em] text-ink-950">
              One seat. One scan.
            </h1>
            <p className="mt-3 max-w-2xl text-[13px] leading-6 text-ink-600">
              Show this QR at the door. The organizer verifies it online, and the server redeems it
              exactly once — screenshots are fine, duplicate entries are not.
            </p>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-ink-500">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays size={12} className="text-accent-strong" />
              {formatEventDateLong(ticket.event.startsAt, ticket.event.timezone)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={12} className="text-accent-strong" />
              {ticket.event.venueName}, {ticket.event.city}
            </span>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-12 print:px-0 print:py-0">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="max-w-[620px] print:max-w-none">
            <TicketCard ticket={ticket} large />
          </div>

          <aside className="space-y-4 print:hidden">
            <div className="rounded-2xl border border-line bg-surface p-5">
              <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-action-hover">
                <ShieldCheck size={12} />
                Signed, not guessable
              </p>
              <p className="mt-2 text-[11px] leading-5 text-ink-500">
                The QR contains an opaque, HMAC-signed token bound to this ticket and its QR
                version. It carries no personal data, and the server rejects altered or old tokens.
              </p>
            </div>

            <div className="space-y-2.5">
              <Button
                type="button"
                variant="secondary"
                size="md"
                className="w-full"
                onClick={() => window.print()}
              >
                <Printer size={14} />
                Print or save PDF
              </Button>
              <Link
                to={`/events/${ticket.event.id}`}
                className={buttonStyles({
                  variant: 'ghost',
                  size: 'md',
                  className: 'w-full',
                })}
              >
                Event details
                <ArrowUpRight size={14} />
              </Link>
            </div>

            <div className="rounded-2xl border border-dashed border-line-strong px-4 py-4">
              <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-ink-500">
                <ScanLine size={12} className="text-accent-strong" />
                At the door
              </p>
              <p className="mt-2 text-[11px] leading-5 text-ink-500">
                Keep brightness up if you are showing a phone. If someone scans this ticket before
                you arrive, the door will show it as already redeemed.
              </p>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
