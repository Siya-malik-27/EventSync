import { Clock3, CreditCard, LockKeyhole, ShieldCheck, Ticket } from 'lucide-react';
import type { SeatHold, SeatMapSeat } from '@eventsync/shared';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/cn';
import { formatMoney } from '../events/event-format';

type SeatOrderSummaryProps = {
  userPresent: boolean;
  hold: SeatHold | null;
  selectedSeats: SeatMapSeat[];
  maxSeats: number;
  remainingSeconds: number;
  isHolding: boolean;
  isReleasing: boolean;
  isCheckingOut: boolean;
  restoringHold: boolean;
  hasOwnHoldElsewhere: boolean;
  onHold: () => void;
  onRelease: () => void;
  onCheckout: () => void;
  onSignIn: () => void;
};

function formatCountdown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.max(0, totalSeconds % 60);

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function SeatOrderSummary({
  userPresent,
  hold,
  selectedSeats,
  maxSeats,
  remainingSeconds,
  isHolding,
  isReleasing,
  isCheckingOut,
  restoringHold,
  hasOwnHoldElsewhere,
  onHold,
  onRelease,
  onCheckout,
  onSignIn,
}: SeatOrderSummaryProps) {
  const totalMinor = selectedSeats.reduce((sum, seat) => sum + seat.priceMinor, 0);
  const currency = selectedSeats[0]?.currency ?? 'INR';
  const count = selectedSeats.length;
  const urgent = hold !== null && remainingSeconds <= 60;
  const holdExpiryTime = hold
    ? new Intl.DateTimeFormat('en-IN', {
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date(hold.expiresAt))
    : null;

  return (
    <aside id="hold-summary" className="h-fit scroll-mt-24 lg:sticky lg:top-24">
      <div className="border border-ink-950/10 bg-ivory-100 text-ink-950">
        <div className="border-b border-dashed border-ink-950/20 px-6 py-5">
          <div className="flex items-center justify-between gap-3">
            <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-ink-950/50">
              Your selection
            </p>
            <p className="font-mono text-[9px] tabular-nums text-ink-950/55">
              {count} / {maxSeats}
            </p>
          </div>
          <h2 className="mt-2 font-display text-3xl leading-none tracking-[-0.03em]">
            {hold ? 'Seats held.' : 'Make it yours.'}
          </h2>
        </div>

        <div className="px-6 py-5">
          {restoringHold ? (
            <div className="flex items-center gap-2 border border-ink-950/15 px-4 py-5">
              <span className="h-2 w-2 animate-pulse bg-coral-500" />
              <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/60">
                Restoring your saved hold
              </p>
            </div>
          ) : count === 0 ? (
            <div className="border border-dashed border-ink-950/20 px-4 py-7 text-center">
              <Ticket size={20} className="mx-auto text-ink-950/35" />
              <p className="mt-2 font-display text-xl tracking-[-0.02em]">Pick a seat</p>
              <p className="mt-1 text-[11px] leading-5 text-ink-950/55">
                Tap an open seat on the map. Prices and your total appear here.
              </p>
            </div>
          ) : (
            <>
              {hold ? (
                <div
                  role="timer"
                  aria-label={`Hold expires in ${formatCountdown(remainingSeconds)}`}
                  className={cn(
                    'mb-5 flex items-end justify-between gap-4 px-4 py-3',
                    urgent ? 'bg-danger-400 text-ink-950' : 'bg-coral-500 text-ink-950',
                  )}
                >
                  <div>
                    <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/65">
                      Hold expires in
                    </p>
                    <p className="mt-1 font-display text-4xl leading-none tabular-nums">
                      {formatCountdown(remainingSeconds)}
                    </p>
                    <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.12em] text-ink-950/60">
                      Until {holdExpiryTime}
                    </p>
                  </div>
                  <Clock3 size={18} className="mb-1 shrink-0 text-ink-950/70" />
                </div>
              ) : null}

              <ul className="space-y-3">
                {selectedSeats.map((seat) => (
                  <li key={seat.id} className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 font-mono text-[10px]">
                      <span className="h-1.5 w-1.5 shrink-0 bg-coral-500" />
                      Row {seat.rowLabel} · Seat {seat.seatNumber}
                    </span>
                    <span className="font-mono text-[10px] text-ink-950/70">
                      {formatMoney(seat.priceMinor, seat.currency)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-5 flex items-end justify-between gap-4 border-t border-ink-950/15 pt-4">
                <div>
                  <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/50">
                    Total
                  </p>
                  <p className="mt-0.5 text-[10px] text-ink-950/50">No fees added</p>
                </div>
                <p className="font-display text-4xl leading-none tracking-[-0.04em]">
                  {formatMoney(totalMinor, currency)}
                </p>
              </div>
            </>
          )}

          {hold ? (
            <div className="mt-5 space-y-2.5">
              <Button
                type="button"
                variant="paper"
                size="lg"
                className="w-full"
                onClick={onCheckout}
                disabled={isCheckingOut}
              >
                <CreditCard size={14} />
                {isCheckingOut ? 'Starting checkout…' : 'Continue to checkout'}
              </Button>
              <Button
                type="button"
                variant="paperOutline"
                size="md"
                className="w-full"
                onClick={onRelease}
                disabled={isReleasing || isCheckingOut}
              >
                <LockKeyhole size={14} />
                {isReleasing ? 'Releasing…' : 'Release hold'}
              </Button>
              <div className="flex items-start gap-2 border border-dashed border-ink-950/20 px-3 py-2.5">
                <ShieldCheck size={13} className="mt-0.5 shrink-0 text-ink-950/45" />
                <p className="font-mono text-[8px] uppercase leading-4 tracking-[0.1em] text-ink-950/50">
                  Holds last 5 minutes, then checkout extends the window to 10. Payment is
                  verified on the server before tickets are issued.
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-2.5">
              <Button
                type="button"
                variant="paper"
                size="lg"
                className="w-full"
                onClick={userPresent ? onHold : onSignIn}
                disabled={count === 0 || isHolding || restoringHold}
              >
                {isHolding
                  ? 'Holding seats…'
                  : userPresent
                    ? 'Hold seats for 5 minutes'
                    : 'Sign in to hold seats'}
              </Button>
              <p className="text-center font-mono text-[8px] uppercase leading-4 tracking-[0.1em] text-ink-950/45">
                No payment until checkout · Holds release automatically
              </p>
            </div>
          )}

          {hasOwnHoldElsewhere ? (
            <p className="mt-3 border-l-2 border-amber-500 bg-amber-500/10 px-3 py-2 text-[10px] leading-4 text-ink-950/65">
              You already have an active hold in another tab. It will release automatically if you
              do not return to it.
            </p>
          ) : null}
        </div>
      </div>

      <p className="mt-3 px-1 font-mono text-[8px] uppercase leading-4 tracking-[0.12em] text-ivory-400/60">
        Seat availability updates live. A seat is never double-held.
      </p>
    </aside>
  );
}
