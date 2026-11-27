import type { BookingStatus } from '@eventsync/shared';
import { cn } from '../../lib/cn';
import { bookingStatusLabels } from './booking-format';

const statusStyles: Record<BookingStatus, string> = {
  CONFIRMED: 'border-success-600/20 bg-success-100 text-success-700',
  PENDING_PAYMENT: 'border-amber-500/20 bg-amber-100 text-amber-600',
  PAYMENT_REVIEW: 'border-danger-500/20 bg-danger-100 text-danger-600',
  EXPIRED: 'border-line bg-surface-soft text-ink-500',
  CANCELLED: 'border-line bg-surface-soft text-ink-500',
};

const dotStyles: Record<BookingStatus, string> = {
  CONFIRMED: 'bg-success-600',
  PENDING_PAYMENT: 'bg-amber-500',
  PAYMENT_REVIEW: 'bg-danger-500',
  EXPIRED: 'bg-ink-400',
  CANCELLED: 'bg-ink-400',
};

export function BookingStatusBadge({
  status,
  variant = 'dark',
  className,
}: {
  status: BookingStatus;
  variant?: 'dark' | 'paper';
  className?: string;
}) {
  return (
    <span
      data-variant={variant}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold',
        statusStyles[status],
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', dotStyles[status])} aria-hidden="true" />
      {bookingStatusLabels[status]}
    </span>
  );
}
