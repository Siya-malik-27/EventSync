import { useRef } from 'react';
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

const sectionTones = [
  {
    seat: 'border-accent-line bg-accent-wash-strong text-ink-950 hover:border-accent',
    dot: 'bg-accent',
    wash: 'bg-accent-wash-soft',
  },
  {
    seat: 'border-line-strong bg-surface-soft text-ink-950 hover:border-ink-500',
    dot: 'bg-ink-400',
    wash: 'bg-surface-soft',
  },
  {
    seat: 'border-clay-500/40 bg-clay-100 text-ink-950 hover:border-clay-500',
    dot: 'bg-clay-500',
    wash: 'bg-clay-100/50',
  },
  {
    seat: 'border-line bg-surface text-ink-950 hover:border-ink-500',
    dot: 'bg-line-strong',
    wash: 'bg-canvas',
  },
];

function seatStatusText(seat: SeatMapSeat, selected: boolean): string {
  if (selected) return 'selected';
  if (seat.status === 'BOOKED') return 'sold';
  if (seat.status === 'HELD') return seat.heldByMe ? 'held by you' : 'on hold';
  return 'available';
}

function SeatButton({
  seat,
  selected,
  tone,
  disabled,
  onToggle,
}: {
  seat: SeatMapSeat;
  selected: boolean;
  tone: (typeof sectionTones)[number];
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
        'tabular relative flex h-8 w-8 items-center justify-center rounded-lg border text-[10px] font-semibold transition duration-150 after:absolute after:-inset-1 after:content-[""]',
        selected && 'border-ink-950 bg-ink-950 text-canvas shadow-[0_0_0_2px_var(--color-volt)]',
        !selected &&
          isAvailable &&
          cn(tone.seat, 'hover:-translate-y-0.5 hover:shadow-sm'),
        !selected &&
          seat.status === 'HELD' &&
          (seat.heldByMe
            ? 'cursor-not-allowed border-dashed border-amber-500/60 bg-amber-100 text-amber-600'
            : 'cursor-not-allowed border-dashed border-line-strong bg-surface-soft text-ink-400'),
        !selected &&
          seat.status === 'BOOKED' &&
          'cursor-not-allowed border-transparent bg-ink-100 text-ink-500 line-through',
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
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const activeSection =
    seatMap.sections.find((section) => section.id === activeSectionId) ?? seatMap.sections[0];

  const allSeats = seatMap.sections.flatMap((section) =>
    section.rows.flatMap((row) => row.seats),
  );
  const selectedSet = new Set(selectedSeatIds);
  const totalSeats = allSeats.length;
  const selectedCount = allSeats.filter((seat) => selectedSet.has(seat.id)).length;
  const availableCount = allSeats.filter(
    (seat) => seat.status === 'AVAILABLE' && !selectedSet.has(seat.id),
  ).length;
  const heldCount = allSeats.filter((seat) => seat.status === 'HELD').length;
  const soldCount = allSeats.filter((seat) => seat.status === 'BOOKED').length;
  const openPct = totalSeats > 0 ? Math.round((availableCount / totalSeats) * 100) : 0;

  const availablePct = totalSeats > 0 ? (availableCount / totalSeats) * 100 : 0;
  const selectedPct = totalSeats > 0 ? (selectedCount / totalSeats) * 100 : 0;
  const heldPct = totalSeats > 0 ? (heldCount / totalSeats) * 100 : 0;
  const selectedEnd = availablePct + selectedPct;
  const heldEnd = selectedEnd + heldPct;

  const donutBackground = `conic-gradient(var(--color-accent) 0 ${availablePct}%, var(--color-ink-950) ${availablePct}% ${selectedEnd}%, var(--color-amber-500) ${selectedEnd}% ${heldEnd}%, var(--color-ink-300) ${heldEnd}% 100%)`;

  function focusSection(sectionId: string) {
    onSectionChange(sectionId);
    sectionRefs.current[sectionId]?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'nearest',
    });
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line px-5 py-4">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold text-action-hover">The floor plan</p>
          <p className="mt-1 text-[12px] text-ink-500">
            Pick up to {Math.min(6, seatMap.event.maxSeatsPerOrder)} seats. Every seat is priced
            individually.
            <span className="sm:hidden"> Swipe the map sideways to see every seat.</span>
          </p>
        </div>
        <div className="text-right">
          <p className="font-display text-[22px] font-extrabold leading-none tracking-[-0.04em] text-ink-950">
            {availableCount}
            <span className="ml-1 font-sans text-[10px] font-semibold text-ink-500">open</span>
          </p>
          <p className="mt-1 text-[10px] text-ink-400">of {totalSeats} seats</p>
        </div>
      </div>

      {seatMap.sections.length > 1 ? (
        <div className="no-scrollbar flex gap-2 overflow-x-auto border-b border-line px-5 py-3">
          {seatMap.sections.map((section, index) => {
            const tone = sectionTones[index % sectionTones.length];
            const isActive = section.id === activeSection?.id;
            const seatCount = section.rows.reduce((total, row) => total + row.seats.length, 0);

            return (
              <button
                key={section.id}
                type="button"
                onClick={() => focusSection(section.id)}
                aria-pressed={isActive}
                className={cn(
                  'shrink-0 rounded-xl border px-3.5 py-2 text-left transition',
                  isActive
                    ? 'border-action bg-action text-on-action'
                    : 'border-line bg-surface hover:border-accent',
                )}
              >
                <span className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      'h-2 w-2 rounded-full',
                      isActive ? 'bg-on-action' : tone.dot,
                    )}
                  />
                  <span
                    className={cn(
                      'text-[11px] font-semibold',
                      isActive ? 'text-on-action' : 'text-ink-900',
                    )}
                  >
                    {section.name}
                  </span>
                </span>
                <span
                  className={cn(
                    'mt-0.5 block text-[10px]',
                    isActive ? 'text-on-action/80' : 'text-ink-500',
                  )}
                >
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
            <div className="border-b border-amber-500/20 bg-amber-100 px-5 py-2 text-center text-[10px] font-semibold text-amber-600">
              Seats are locked while your hold is active
            </div>
          ) : null}

          <div className="relative overflow-hidden bg-[radial-gradient(var(--color-line)_1px,transparent_1px)] bg-[size:18px_18px]">
            <div
              className="pointer-events-none absolute left-1/2 top-0 h-40 w-[34rem] -translate-x-1/2 bg-[radial-gradient(ellipse_at_center,var(--color-glow-strong),transparent_68%)] opacity-45 blur-2xl"
              aria-hidden="true"
            />

            <div className="relative mx-auto w-full max-w-3xl px-5 pt-8 sm:pt-10">
              <div
                className={cn(
                  'mx-auto mb-7 flex w-full flex-col items-center',
                  seatMap.sections.length > 1 ? 'max-w-xl' : 'max-w-md',
                )}
              >
                <div className="h-8 w-full rounded-t-[100%] border-t-2 border-accent-strong bg-linear-to-b from-accent-wash-strong to-transparent" />
                <p className="mt-1 text-[9px] font-semibold tracking-[0.24em] text-action-hover">
                  STAGE
                </p>
              </div>

              <div
                className={cn(
                  'mx-auto grid min-w-0 gap-3.5 pb-6',
                  seatMap.sections.length > 1 ? 'max-w-xl' : 'max-w-md',
                )}
              >
                {seatMap.sections.map((section, index) => {
                  const tone = sectionTones[index % sectionTones.length];
                  const sectionSeats = section.rows.flatMap((row) => row.seats);
                  const sectionOpen = sectionSeats.filter(
                    (seat) => seat.status === 'AVAILABLE',
                  ).length;
                  const isActive = section.id === activeSection.id;

                  return (
                    <section
                      key={section.id}
                      ref={(node) => {
                        sectionRefs.current[section.id] = node;
                      }}
                      aria-label={`${section.name} seat map`}
                      className={cn(
                        'scroll-mt-24 min-w-0 rounded-2xl border bg-surface p-3 transition sm:p-4',
                        isActive ? 'border-accent-strong/35 ring-1 ring-accent-strong/15' : 'border-line',
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', tone.dot)} />
                          <div className="min-w-0">
                            <h3 className="truncate text-[12px] font-semibold text-ink-950">
                              {section.name}
                            </h3>
                            <p className="mt-0.5 text-[9px] text-ink-400">
                              {sectionOpen} open · {section.rowCount} rows · {section.seatsPerRow}{' '}
                              per row
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 text-[10px] font-semibold text-ink-600">
                          {formatMoney(section.priceMinor, section.currency)}
                        </span>
                      </div>

                      <div className="mt-3 w-full min-w-0 overflow-x-auto pb-1">
                        <div className="mx-auto w-max space-y-1">
                          {section.rows.map((row) => (
                            <div key={row.label} className="flex items-center gap-2">
                              <span className="tabular w-5 shrink-0 text-right text-[9px] font-semibold text-ink-400">
                                {row.label}
                              </span>
                              <div className="flex gap-1">
                                {row.seats.map((seat) => (
                                  <SeatButton
                                    key={seat.id}
                                    seat={seat}
                                    tone={tone}
                                    selected={selectedSeatIds.includes(seat.id)}
                                    disabled={disabled || holdActive}
                                    onToggle={() => onToggleSeat(seat)}
                                  />
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4 border-t border-line bg-canvas/55 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div
                className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full"
                style={{ background: donutBackground }}
                aria-hidden="true"
              >
                <div className="flex h-11 w-11 flex-col items-center justify-center rounded-full bg-surface">
                  <span className="tabular font-display text-[15px] font-extrabold leading-none text-ink-950">
                    {openPct}%
                  </span>
                  <span className="mt-0.5 text-[7px] font-semibold uppercase tracking-[0.08em] text-ink-400">
                    open
                  </span>
                </div>
              </div>

              <div>
                <p className="text-[10px] font-semibold text-ink-700">Seat states</p>
                <ul className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-[9px] font-medium text-ink-500">
                  <li className="flex items-center gap-1.5">
                    <span className="grid h-2.5 w-2.5 shrink-0 grid-cols-2 gap-px overflow-hidden rounded-[3px]">
                      <span className="bg-accent" />
                      <span className="bg-ink-400" />
                      <span className="bg-clay-500" />
                      <span className="bg-line-strong" />
                    </span>
                    Open <span className="tabular text-ink-400">{availableCount}</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[3px] bg-ink-950 ring-1 ring-volt" />
                    Selected <span className="tabular text-ink-400">{selectedCount}</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[3px] border border-dashed border-amber-500/60 bg-amber-100" />
                    On hold <span className="tabular text-ink-400">{heldCount}</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[3px] bg-ink-300" />
                    Sold <span className="tabular text-ink-400">{soldCount}</span>
                  </li>
                </ul>
              </div>
            </div>

            <p className="max-w-[15rem] text-[10px] leading-4 text-ink-400 sm:text-right">
              Seat colors mark the section. Availability updates live as other guests choose seats.
            </p>
          </div>
        </div>
      ) : (
        <div className="px-5 py-16 text-center">
          <p className="font-display text-[24px] font-bold tracking-[-0.03em] text-ink-950">
            The floor plan is not released yet.
          </p>
          <p className="mt-2 text-[12px] text-ink-500">
            The organizer has not published seat sections for this event.
          </p>
        </div>
      )}
    </div>
  );
}
