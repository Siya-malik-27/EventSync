import type { EventSeatMap, SeatMapSeat } from '@eventsync/shared';
import { cn } from '../../lib/cn';
import { formatMoney } from '../events/event-format';

type SeatMapPanelProps = {
  seatMap: EventSeatMap;
  activeSectionId: string | null;
  selectedSeatIds: string[];
  holdActive: boolean;
  disabled: boolean;
  onSectionChange: (sectionId: string) => void;
  onToggleSeat: (seat: SeatMapSeat) => void;
};

function seatStatusText(seat: SeatMapSeat, selected: boolean): string {
  if (selected) return 'selected';
  if (seat.status === 'BOOKED') return 'sold';
  if (seat.status === 'HELD') return seat.heldByMe ? 'held by you' : 'on hold';
  return 'available';
}

function SeatButton({
  seat,
  selected,
  disabled,
  onToggle,
}: {
  seat: SeatMapSeat;
  selected: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const statusText = seatStatusText(seat, selected);
  const isAvailable = seat.status === 'AVAILABLE';
  const label = `Row ${seat.rowLabel}, seat ${seat.seatNumber}, ${statusText}, ${formatMoney(
    seat.priceMinor,
    seat.currency,
  )}`;

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      title={label}
      disabled={disabled || !isAvailable}
      onClick={onToggle}
      className={cn(
        'flex h-8 w-8 items-center justify-center rounded-[3px] border font-mono text-[9px] transition duration-150 sm:h-9 sm:w-9 sm:text-[10px]',
        selected &&
          'border-coral-500 bg-coral-500 text-ink-950 shadow-[0_0_0_2px_rgba(255,90,54,0.2)]',
        !selected &&
          isAvailable &&
          'border-ivory-100/20 bg-ink-800/70 text-ivory-300 hover:-translate-y-0.5 hover:border-coral-500 hover:bg-coral-500/20 hover:text-coral-400',
        !selected &&
          seat.status === 'HELD' &&
          (seat.heldByMe
            ? 'cursor-not-allowed border-coral-500/40 bg-coral-500/10 text-coral-400/70'
            : 'cursor-not-allowed border-ivory-100/5 bg-ink-800/30 text-ivory-400/20'),
        !selected &&
          seat.status === 'BOOKED' &&
          'cursor-not-allowed border-ink-700/60 bg-ink-950 text-ivory-400/15',
      )}
    >
      {seat.seatNumber}
    </button>
  );
}

export function SeatMapPanel({
  seatMap,
  activeSectionId,
  selectedSeatIds,
  holdActive,
  disabled,
  onSectionChange,
  onToggleSeat,
}: SeatMapPanelProps) {
  const activeSection =
    seatMap.sections.find((section) => section.id === activeSectionId) ?? seatMap.sections[0];

  return (
    <div className="border border-ivory-100/10 bg-ink-900/50">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-ivory-100/10 px-5 py-4">
        <div>
          <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-coral-400">
            The floor plan
          </p>
          <p className="mt-1 text-[12px] text-ivory-300">
            Pick up to {Math.min(6, seatMap.event.maxSeatsPerOrder)} seats. Every seat is priced
            individually.
          </p>
        </div>
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[8px] uppercase tracking-[0.12em] text-ivory-400">
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[2px] bg-coral-500" />
            Selected
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[2px] border border-ivory-100/25 bg-ink-800" />
            Open
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[2px] border border-ivory-100/10 bg-ink-800/30" />
            Hold
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-[2px] border border-ink-700 bg-ink-950" />
            Sold
          </li>
        </ul>
      </div>

      {seatMap.sections.length > 1 ? (
        <div className="flex gap-2 overflow-x-auto border-b border-ivory-100/10 px-5 py-3">
          {seatMap.sections.map((section) => {
            const isActive = section.id === activeSection?.id;
            const seatCount = section.rows.reduce((total, row) => total + row.seats.length, 0);

            return (
              <button
                key={section.id}
                type="button"
                onClick={() => onSectionChange(section.id)}
                aria-pressed={isActive}
                className={cn(
                  'shrink-0 border px-4 py-2 text-left transition',
                  isActive
                    ? 'border-coral-500 bg-coral-500/10'
                    : 'border-ivory-100/10 hover:border-ivory-100/30',
                )}
              >
                <span
                  className={cn(
                    'block font-mono text-[9px] uppercase tracking-[0.16em]',
                    isActive ? 'text-coral-400' : 'text-ivory-200',
                  )}
                >
                  {section.name}
                </span>
                <span className="mt-0.5 block font-mono text-[8px] text-ivory-400">
                  {formatMoney(section.priceMinor, section.currency)} · {seatCount} seats
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {activeSection ? (
        <div className="relative">
          {holdActive ? (
            <div className="absolute inset-x-0 top-0 z-20 border-b border-coral-500/20 bg-coral-500/10 px-5 py-2 text-center font-mono text-[8px] uppercase tracking-[0.16em] text-coral-400">
              Seats are locked while your hold is active
            </div>
          ) : null}

          <div
            className="overflow-x-auto px-5 pb-5 pt-14 sm:pt-12"
            role="group"
            aria-label={`${activeSection.name} seat map`}
          >
            <div className="min-w-max">
              <div className="mx-auto mb-8 flex w-56 flex-col items-center">
                <div className="h-5 w-full rounded-[50%] border-t border-coral-500/50 bg-linear-to-b from-coral-500/10 to-transparent" />
                <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.32em] text-coral-400">
                  Stage
                </p>
              </div>

              <div className="space-y-2">
                {activeSection.rows.map((row) => (
                  <div key={row.label} className="flex items-center gap-2.5">
                    <span className="sticky left-0 z-10 w-5 shrink-0 bg-ink-900 py-1 text-right font-mono text-[8px] text-ivory-400">
                      {row.label}
                    </span>
                    <div className="flex gap-1.5">
                      {row.seats.map((seat) => (
                        <SeatButton
                          key={seat.id}
                          seat={seat}
                          selected={selectedSeatIds.includes(seat.id)}
                          disabled={disabled || holdActive}
                          onToggle={() => onToggleSeat(seat)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <p className="mt-7 text-center font-mono text-[7px] uppercase tracking-[0.24em] text-ivory-400/50">
                Front of house
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ivory-100/10 px-5 py-3 font-mono text-[8px] uppercase tracking-[0.12em] text-ivory-400">
            <span>
              {activeSection.rowCount} rows · {activeSection.seatsPerRow} seats per row
            </span>
            <span className="text-ivory-400/60">Swipe sideways if the row runs long</span>
          </div>
        </div>
      ) : (
        <div className="px-5 py-16 text-center">
          <p className="font-display text-3xl tracking-[-0.03em] text-ivory-100">
            The floor plan is not released yet.
          </p>
          <p className="mt-2 text-[12px] text-ivory-400">
            The organizer has not published seat sections for this room.
          </p>
        </div>
      )}
    </div>
  );
}
