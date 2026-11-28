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
      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)]">
        <div className="border-b border-line px-5 py-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold text-ink-500">Your selection</p>
            <p className="tabular rounded-full bg-surface-soft px-2.5 py-1 text-[10px] font-semibold text-ink-600">
              {count} / {maxSeats}
            </p>
          </div>
          <h2 className="mt-2 font-display text-[24px] font-extrabold leading-tight tracking-[-0.035em] text-ink-950">
            {hold ? 'Seats held.' : 'Make it yours.'}
          </h2>
        </div>

        <div className="px-5 py-5">
          {restoringHold ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-line bg-surface-soft px-4 py-5">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-ink-200 border-t-action-hover" />
              <p className="text-[11px] font-medium text-ink-600">Restoring your saved hold</p>
            </div>
          ) : count === 0 ? (
            <div className="rounded-xl border border-dashed border-line-strong px-4 py-7 text-center">
              <Ticket size={22} className="mx-auto text-ink-300" />
              <p className="mt-2 font-display text-[18px] font-bold tracking-[-0.02em] text-ink-950">
                Pick a seat
              </p>
              <p className="mt-1 text-[11px] leading-5 text-ink-500">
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
                    'mb-5 flex items-end justify-between gap-4 rounded-xl px-4 py-3.5 text-on-action',
                    urgent ? 'bg-danger-500' : 'bg-action',
                  )}
                >
                  <div>
                    <p className="text-[9px] font-medium text-on-action/65">Hold expires in</p>
                    <p className="tabular mt-0.5 font-display text-[36px] font-extrabold leading-none tracking-[-0.04em]">
                      {formatCountdown(remainingSeconds)}
                    </p>
                    <p className="mt-1 text-[9px] text-on-action/60">Until {holdExpiryTime}</p>
                  </div>
                  <Clock3 size={18} className="mb-1 shrink-0 text-on-action/70" />
                </div>
              ) : null}

              <ul className="space-y-2.5">
                {selectedSeats.map((seat) => (
                  <li key={seat.id} className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-[11px] font-medium text-ink-800">
                      <span className="flex h-5 w-5 items-center justify-center rounded bg-action text-[8px] font-bold text-on-action">
                        {seat.rowLabel}
                      </span>
                      Seat {seat.seatNumber}
                    </span>
                    <span className="tabular text-[11px] font-semibold text-ink-700">
                      {formatMoney(seat.priceMinor, seat.currency)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-4 flex items-end justify-between gap-4 border-t border-line pt-4">
                <div>
                  <p className="text-[10px] font-semibold text-ink-500">Total</p>
                  <p className="mt-0.5 text-[10px] text-ink-400">No fees added</p>
                </div>
                <p className="tabular font-display text-[30px] font-extrabold leading-none tracking-[-0.04em] text-ink-950">
                  {formatMoney(totalMinor, currency)}
                </p>
              </div>
            </>
          )}

          {hold ? (
            <div className="mt-5 space-y-2">
              <Button
                type="button"
                size="lg"
                className="w-full"
                onClick={onCheckout}
                disabled={isCheckingOut}
              >
                <CreditCard size={15} />
                {isCheckingOut ? 'Starting checkout…' : 'Continue to checkout'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="md"
                className="w-full"
                onClick={onRelease}
                disabled={isReleasing || isCheckingOut}
              >
                <LockKeyhole size={14} />
                {isReleasing ? 'Releasing…' : 'Release hold'}
              </Button>
              <div className="flex items-start gap-2 rounded-xl border border-dashed border-line-strong px-3 py-2.5">
                <ShieldCheck size={13} className="mt-0.5 shrink-0 text-accent-strong" />
                <p className="text-[10px] leading-4 text-ink-500">
                  Holds last 5 minutes, then checkout extends the window to 10. Tickets are issued
                  once payment is confirmed.
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-2">
              <Button
                type="button"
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
              <p className="text-center text-[10px] leading-4 text-ink-400">
                No payment until checkout · Holds release automatically
              </p>
            </div>
          )}

          {hasOwnHoldElsewhere ? (
            <p className="mt-3 rounded-r-lg border-l-2 border-amber-500 bg-amber-100 px-3 py-2 text-[10px] leading-4 text-amber-600">
              You already have an active hold in another tab. It will release automatically if you
              do not return to it.
            </p>
          ) : null}
        </div>
      </div>

      <p className="mt-3 px-1 text-[10px] leading-4 text-ink-400">
        Seat availability updates live. A seat is never double-held.
      </p>
    </aside>
  );
}
