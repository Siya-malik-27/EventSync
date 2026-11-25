import type { BookingStatus } from '@eventsync/shared';
import { cn } from '../../lib/cn';
import { bookingStatusLabels } from './booking-format';

const darkStatusStyles: Record<BookingStatus, string> = {
  CONFIRMED: 'border-coral-500/50 bg-coral-500/10 text-coral-400',
  PENDING_PAYMENT: 'border-amber-500/50 bg-amber-500/10 text-amber-500',
  PAYMENT_REVIEW: 'border-danger-400/50 bg-danger-400/10 text-danger-400',
  EXPIRED: 'border-ivory-100/20 bg-ivory-100/5 text-ivory-400',
  CANCELLED: 'border-ivory-100/20 bg-ivory-100/5 text-ivory-400',
};

const paperStatusStyles: Record<BookingStatus, string> = {
  CONFIRMED: 'border-coral-600/40 bg-coral-500/15 text-coral-600',
  PENDING_PAYMENT: 'border-amber-500/50 bg-amber-500/15 text-ink-950/70',
  PAYMENT_REVIEW: 'border-danger-400/50 bg-danger-400/15 text-ink-950/70',
  EXPIRED: 'border-ink-950/20 bg-ink-950/5 text-ink-950/55',
  CANCELLED: 'border-ink-950/20 bg-ink-950/5 text-ink-950/55',
};

export function BookingStatusBadge({
  status,
  variant = 'dark',
}: {
  status: BookingStatus;
  variant?: 'dark' | 'paper';
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center border px-2.5 py-1 font-mono text-[8px] font-semibold uppercase tracking-[0.16em]',
        variant === 'paper' ? paperStatusStyles[status] : darkStatusStyles[status],
      )}
    >
      {bookingStatusLabels[status]}
    </span>
  );
}
