import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Printer, RefreshCw, ShieldCheck } from 'lucide-react';
import type { TicketDetail } from '@eventsync/shared';
import { Button } from '../components/ui/Button';
import { buttonStyles } from '../components/ui/button-styles';
import { TicketCard } from '../features/tickets/TicketCard';
import { getTicket } from '../features/tickets/ticket-api';
import { ApiError } from '../lib/api';

function TicketSkeleton() {
  return (
    <div className="mx-auto max-w-2xl animate-pulse px-5 py-14 sm:px-8">
      <div className="h-3 w-28 bg-ink-800" />
      <div className="mt-6 h-12 w-2/3 bg-ink-800" />
      <div className="mt-8 h-[520px] bg-ivory-100/15" />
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
        <h1 className="mt-4 font-display text-5xl leading-[0.92] tracking-[-0.04em] text-ivory-100 sm:text-6xl">
          This ticket is not here.
        </h1>
        <p className="mt-5 max-w-lg text-[13px] leading-6 text-ivory-400">
          Tickets are only visible to the buyer and the event&apos;s organizer. If you just paid,
          open the booking to find the latest ticket.
        </p>
        <Link to="/bookings" className={`${buttonStyles({ size: 'md' })} mt-8 self-start`}>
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
        <h1 className="mt-4 font-display text-5xl leading-[0.92] tracking-[-0.04em] text-ivory-100">
          We lost this ticket for a second.
        </h1>
        <p className="mt-4 text-[13px] leading-6 text-danger-400">
          {error ?? 'Could not load this ticket.'}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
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
    <div className="mx-auto max-w-5xl px-5 py-12 sm:px-8 sm:py-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/bookings"
          className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ivory-300 transition-colors hover:text-coral-400"
        >
          <ArrowLeft size={12} />
          All bookings
        </Link>
        <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-ivory-400">
          {ticket.bookingReference} · QR v{ticket.qrVersion}
        </span>
      </div>

      <div className="mt-7 border-b border-ivory-100/10 pb-8">
        <p className="eyebrow">Entry pass</p>
        <h1 className="mt-3 font-display text-[clamp(2.8rem,5.5vw,5rem)] leading-[0.92] tracking-[-0.045em] text-ivory-100">
          One seat.
          <br />
          <span className="italic text-coral-500">One scan.</span>
        </h1>
        <p className="mt-4 max-w-2xl text-[13px] leading-6 text-ivory-400">
          Show this QR at the door. The organizer verifies it online, and the server redeems it
          exactly once — screenshots are fine, duplicate entries are not.
        </p>
      </div>

      <div className="mt-9 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="max-w-[620px]">
          <TicketCard ticket={ticket} large />
        </div>

        <aside className="space-y-4">
          <div className="border border-ivory-100/10 bg-ink-900/40 p-5">
            <p className="inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.18em] text-coral-400">
              <ShieldCheck size={12} />
              Signed, not guessable
            </p>
            <p className="mt-2 text-[11px] leading-5 text-ivory-400">
              The QR contains an opaque, HMAC-signed token bound to this ticket and its QR version.
              It carries no personal data, and the server rejects altered or old tokens.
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

          <div className="border border-dashed border-ivory-100/15 px-4 py-4">
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ivory-400">
              At the door
            </p>
            <p className="mt-2 text-[11px] leading-5 text-ivory-400">
              Keep brightness up if you are showing a phone. If someone scans this ticket before
              you arrive, the door will show it as already redeemed.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
