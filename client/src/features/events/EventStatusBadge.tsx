import type { EventStatus } from '@eventsync/shared';
import { cn } from '../../lib/cn';

const styles: Record<EventStatus, string> = {
  DRAFT: 'border-ink-950/20 bg-ink-950/5 text-ink-950/60',
  PUBLISHED: 'border-coral-500 bg-coral-500 text-ink-950',
  UNPUBLISHED: 'border-amber-500/70 bg-amber-500/10 text-ink-950/70',
  ARCHIVED: 'border-ink-950 bg-ink-950 text-ivory-100',
};

const labels: Record<EventStatus, string> = {
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  UNPUBLISHED: 'Unpublished',
  ARCHIVED: 'Archived',
};

export function EventStatusBadge({
  status,
  className,
}: {
  status: EventStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center border px-2 py-1 font-mono text-[8px] font-semibold uppercase tracking-[0.16em]',
        styles[status],
        className,
      )}
    >
      {labels[status]}
    </span>
  );
}
