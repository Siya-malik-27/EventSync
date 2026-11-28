import type { PaymentStatus } from '@eventsync/shared';
import { cn } from '../../lib/cn';
import { paymentStatusLabels } from '../bookings/booking-format';

const styles: Record<PaymentStatus, string> = {
  CREATED: 'border-line bg-surface-soft text-ink-500',
  AUTHORIZED: 'border-amber-500/25 bg-amber-100 text-amber-600',
  CAPTURED: 'border-success-600/20 bg-success-100 text-success-700',
  FAILED: 'border-danger-500/25 bg-danger-100 text-danger-600',
  REFUND_REQUIRED: 'border-danger-500/30 bg-danger-100 text-danger-600',
  REFUNDED: 'border-action/20 bg-accent-wash-soft text-action-hover',
};

export function PaymentStatusBadge({
  status,
  variant = 'paper',
  className,
}: {
  status: PaymentStatus;
  variant?: 'dark' | 'paper';
  className?: string;
}) {
  return (
    <span
      data-variant={variant}
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-semibold',
        styles[status],
        className,
      )}
    >
      {paymentStatusLabels[status]}
    </span>
  );
}
