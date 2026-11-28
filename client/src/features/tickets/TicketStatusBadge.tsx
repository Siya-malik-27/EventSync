import type { TicketStatus } from '@eventsync/shared';
import { cn } from '../../lib/cn';

const labels: Record<TicketStatus, string> = {
  VALID: 'Valid',
  REDEEMED: 'Redeemed',
  VOID: 'Void',
};

const styles: Record<TicketStatus, string> = {
  VALID: 'border-success-600/20 bg-success-100 text-success-700',
  REDEEMED: 'border-action/20 bg-accent-wash-soft text-action-hover',
  VOID: 'border-line bg-surface-soft text-ink-500',
};

export function TicketStatusBadge({
  status,
  className,
}: {
  status: TicketStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-semibold',
        styles[status],
        className,
      )}
    >
      {labels[status]}
    </span>
  );
}
