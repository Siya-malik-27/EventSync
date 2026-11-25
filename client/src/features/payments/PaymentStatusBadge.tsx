import type { PaymentStatus } from '@eventsync/shared';
import { cn } from '../../lib/cn';
import { paymentStatusLabels } from '../bookings/booking-format';

const paperStyles: Record<PaymentStatus, string> = {
  CREATED: 'border-ink-950/20 bg-ink-950/5 text-ink-950/60',
  AUTHORIZED: 'border-amber-500/60 bg-amber-500/10 text-ink-950/70',
  CAPTURED: 'border-coral-500 bg-coral-500/15 text-coral-600',
  FAILED: 'border-danger-400/50 bg-danger-400/10 text-coral-600',
  REFUND_REQUIRED: 'border-danger-400 bg-danger-400/15 text-coral-600',
  REFUNDED: 'border-ink-950 bg-ink-950 text-ivory-100',
};

const darkStyles: Record<PaymentStatus, string> = {
  CREATED: 'border-ivory-100/20 bg-ivory-100/5 text-ivory-300',
  AUTHORIZED: 'border-amber-500/50 bg-amber-500/10 text-amber-500',
  CAPTURED: 'border-coral-500/50 bg-coral-500/10 text-coral-400',
  FAILED: 'border-danger-400/50 bg-danger-400/10 text-danger-400',
  REFUND_REQUIRED: 'border-danger-400/50 bg-danger-400/10 text-danger-400',
  REFUNDED: 'border-ivory-100/30 bg-ivory-100/10 text-ivory-100',
};

export function PaymentStatusBadge({
  status,
  variant = 'paper',
  className,
}: {
  status: PaymentStatus;
  variant?: 'paper' | 'dark';
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center border px-2 py-1 font-mono text-[8px] font-semibold uppercase tracking-[0.14em]',
        variant === 'paper' ? paperStyles[status] : darkStyles[status],
        className,
      )}
    >
      {paymentStatusLabels[status]}
    </span>
  );
}
