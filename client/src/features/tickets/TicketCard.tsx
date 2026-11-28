import { useState } from 'react';
import { Copy, MapPin, ScanLine } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { TicketDetail, TicketStatus } from '@eventsync/shared';
import { cn } from '../../lib/cn';
import { formatEventDateLong, formatMoney } from '../events/event-format';

const ticketStatusStyles: Record<TicketStatus, string> = {
  VALID: 'border-[#175b43]/15 bg-[#e2f3ea] text-[#175b43]',
  REDEEMED: 'border-[#1b1714]/10 bg-[#f1ece3] text-[#6c6156]',
  VOID: 'border-[#a12c24]/15 bg-[#fbe9e5] text-[#a12c24]',
};

const ticketStatusLabels: Record<TicketStatus, string> = {
  VALID: 'Admit one',
  REDEEMED: 'Redeemed',
  VOID: 'Void',
};

export function TicketCard({ ticket, large = false }: { ticket: TicketDetail; large?: boolean }) {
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
    <article
      className={cn(
        'ticket-cutouts relative overflow-hidden rounded-2xl bg-white text-[#1b1714] shadow-[0_24px_70px_-30px_rgba(27,23,20,0.5)] ring-1 ring-black/5',
        large ? 'sm:rounded-3xl' : '',
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b border-[#e8e1d5] px-5 py-3.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#17150f] text-[10px] font-extrabold text-[#d4f000]">
            ES
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold text-[#1b1714]">EventSync entry</p>
            <p className="truncate text-[9px] text-[#867a6e]">{ticket.bookingReference}</p>
          </div>
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full border px-2.5 py-1 text-[9px] font-bold',
            ticketStatusStyles[ticket.status],
          )}
        >
          {ticketStatusLabels[ticket.status]}
        </span>
      </div>

      <div className={cn('px-5 sm:px-6', large ? 'pt-6' : 'pt-4')}>
        <p className="text-[9px] font-semibold text-[#867a6e]">Your entry pass</p>
        <h3
          className={cn(
            'mt-1.5 font-display font-extrabold leading-[1.05] tracking-[-0.035em]',
            large ? 'text-[30px] sm:text-[34px]' : 'text-[24px]',
          )}
        >
          {ticket.event.title}
        </h3>

        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4">
          <div>
            <p className="text-[9px] font-medium text-[#867a6e]">Date</p>
            <p className="mt-1 text-[11px] leading-5 font-medium">
              {formatEventDateLong(ticket.event.startsAt, ticket.event.timezone)}
            </p>
          </div>
          <div>
            <p className="text-[9px] font-medium text-[#867a6e]">Seat</p>
            <p className="mt-1 text-[12px] font-bold">
              {ticket.seat.sectionName} · {ticket.seat.rowLabel}-{ticket.seat.seatNumber}
            </p>
            <p className="mt-0.5 text-[10px] text-[#867a6e]">
              {formatMoney(ticket.seat.priceMinor, ticket.seat.currency)}
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-1.5 pb-4 text-[10px] text-[#6c6156]">
          <MapPin size={11} className="shrink-0 text-[#17150f]" />
          <span className="truncate">
            {ticket.event.venueName}, {ticket.event.city}
          </span>
        </div>
      </div>

      <div className="border-y border-dashed border-[#d3c9ba] px-5 py-5 sm:px-6">
        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
          <div className="shrink-0 rounded-xl border border-[#e8e1d5] bg-white p-2">
            <QRCodeSVG
              value={ticket.qrPayload}
              size={large ? 188 : 144}
              level="M"
              marginSize={1}
              bgColor="#ffffff"
              fgColor="#1b1714"
              title={`Entry QR for ${ticket.event.title}`}
            />
          </div>
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#17150f]">
              <ScanLine size={12} />
              QR entry code
            </p>
            <p className="mt-2 break-all text-[9px] leading-4 text-[#867a6e]">
              {ticket.qrToken.slice(0, 42)}…
            </p>
            <p className="mt-2.5 text-[10px] leading-4 text-[#6c6156]">
              The door checks this code online and admits it once. A screenshot works; a duplicate
              does not.
            </p>
            <button
              type="button"
              onClick={() => void copyToken()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#d3c9ba] px-3 py-1.5 text-[9px] font-semibold text-[#53493f] transition-colors hover:border-[#17150f] hover:text-[#17150f]"
            >
              <Copy size={11} />
              {copied ? 'Copied' : 'Copy entry code'}
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 sm:px-6">
        <span className="text-[9px] font-medium text-[#867a6e]">
          {ticket.status === 'REDEEMED' && ticket.redeemedAt
            ? `Redeemed ${new Date(ticket.redeemedAt).toLocaleString('en-IN')}`
            : ticket.status === 'VOID'
              ? 'This ticket is no longer valid'
              : 'Test payment · no real charge'}
        </span>
        <span className="text-[9px] font-semibold text-[#17150f]">One seat · one scan</span>
      </div>
    </article>
  );
}
