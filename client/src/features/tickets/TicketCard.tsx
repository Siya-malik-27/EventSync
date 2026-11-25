import { useState } from 'react';
import { Copy, MapPin, ScanLine } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { TicketDetail, TicketStatus } from '@eventsync/shared';
import { cn } from '../../lib/cn';
import { formatEventDateLong, formatMoney } from '../events/event-format';

const ticketStatusStyles: Record<TicketStatus, string> = {
  VALID: 'bg-coral-500 text-ink-950',
  REDEEMED: 'bg-ink-950/75 text-ivory-100',
  VOID: 'bg-danger-400 text-ink-950',
};

const ticketStatusLabels: Record<TicketStatus, string> = {
  VALID: 'Admit one',
  REDEEMED: 'Redeemed',
  VOID: 'Void',
};

export function TicketCard({
  ticket,
  large = false,
}: {
  ticket: TicketDetail;
  large?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function copyToken() {
    try {
      await navigator.clipboard.writeText(ticket.qrToken);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2_000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <article className="border border-ink-950/10 bg-ivory-100 text-ink-950 shadow-[0_24px_60px_rgba(0,0,0,0.28)]">
      <div className="flex items-start justify-between gap-4 border-b border-ink-950/15 px-5 py-4 sm:px-6">
        <div className="min-w-0">
          <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-ink-950/50">
            EventSync entry · {ticket.bookingReference}
          </p>
          <h3 className="mt-1.5 truncate font-display text-2xl leading-none tracking-[-0.03em]">
            {ticket.event.title}
          </h3>
        </div>
        <span
          className={cn(
            'shrink-0 px-2.5 py-1 font-mono text-[8px] font-bold uppercase tracking-[0.16em]',
            ticketStatusStyles[ticket.status],
          )}
        >
          {ticketStatusLabels[ticket.status]}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4 px-5 py-4 sm:px-6">
        <div>
          <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45">Date</p>
          <p className="mt-1 text-[11px] leading-5 text-ink-950/75">
            {formatEventDateLong(ticket.event.startsAt, ticket.event.timezone)}
          </p>
        </div>
        <div>
          <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45">
            Seat
          </p>
          <p className="mt-1 font-mono text-[11px] font-semibold">
            {ticket.seat.sectionName} · {ticket.seat.rowLabel}-{ticket.seat.seatNumber}
          </p>
          <p className="mt-1 font-mono text-[9px] text-ink-950/50">
            {formatMoney(ticket.seat.priceMinor, ticket.seat.currency)}
          </p>
        </div>
      </div>

      <div className="ticket-cutouts border-y border-dashed border-ink-950/25 px-5 py-5 sm:px-6">
        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
          <div className="shrink-0 border border-ink-950/15 bg-white p-2">
            <QRCodeSVG
              value={ticket.qrPayload}
              size={large ? 196 : 152}
              level="M"
              marginSize={1}
              bgColor="#ffffff"
              fgColor="#0b0a09"
              title={`Entry QR for ${ticket.event.title}`}
            />
          </div>
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/50">
              <ScanLine size={12} />
              Signed entry code
            </p>
            <p className="mt-2 break-all font-mono text-[9px] leading-4 text-ink-950/60">
              {ticket.qrToken.slice(0, 42)}…
            </p>
            <p className="mt-3 text-[10px] leading-4 text-ink-950/55">
              The door verifies this online and redeems it once. Screenshots work, duplicates do
              not.
            </p>
            <button
              type="button"
              onClick={() => void copyToken()}
              className="mt-3 inline-flex items-center gap-1.5 border border-ink-950/20 px-2.5 py-1.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/65 transition-colors hover:border-coral-500 hover:text-coral-600"
            >
              <Copy size={11} />
              {copied ? 'Copied' : 'Copy entry code'}
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 sm:px-6">
        <span className="inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/45">
          <MapPin size={11} />
          {ticket.event.venueName}, {ticket.event.city}
        </span>
        <span className="font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/40">
          {ticket.status === 'REDEEMED' && ticket.redeemedAt
            ? `Redeemed ${new Date(ticket.redeemedAt).toLocaleString('en-IN')}`
            : `QR v${ticket.qrVersion} · Test mode`}
        </span>
      </div>
    </article>
  );
}
