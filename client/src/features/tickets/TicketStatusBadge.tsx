import type { TicketStatus } from '@eventsync/shared';
import { cn } from '../../lib/cn';

const labels: Record<TicketStatus, string> = {
  VALID: 'Valid',
  REDEEMED: 'Redeemed',
  VOID: 'Void',
};

const paperStyles: Record<TicketStatus, string> = {
  VALID: 'border-coral-500/50 bg-coral-500/10 text-coral-600',
  REDEEMED: 'border-ink-950 bg-ink-950 text-ivory-100',
  VOID: 'border-ink-950/20 bg-ink-950/5 text-ink-950/50',
};

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  return (
    <span
      className={cn(
        'inline-flex items-center border px-2 py-1 font-mono text-[8px] font-semibold uppercase tracking-[0.14em]',
        paperStyles[status],
      )}
    >
      {labels[status]}
    </span>
  );
}
