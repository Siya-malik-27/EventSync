import type { EventStatus } from '@eventsync/shared';
import { cn } from '../../lib/cn';

const styles: Record<EventStatus, string> = {
  DRAFT: 'border-line bg-surface-soft text-ink-500',
  PUBLISHED: 'border-ember-900 bg-ember-900 text-white',
  UNPUBLISHED: 'border-amber-500/25 bg-amber-100 text-amber-600',
  ARCHIVED: 'border-line-strong bg-surface-strong text-ink-700',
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
        'inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-semibold',
        styles[status],
        className,
      )}
    >
      {labels[status]}
    </span>
  );
}
