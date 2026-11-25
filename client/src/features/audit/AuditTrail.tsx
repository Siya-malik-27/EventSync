import type { AuditLogEntry } from '@eventsync/shared';
import { History } from 'lucide-react';
import { formatDateTime } from '../events/event-format';

const actionLabels: Record<string, string> = {
  USER_ROLE_CHANGED: 'User role changed',
  EVENT_MODERATED: 'Event moderated',
  BOOKING_CANCELLED: 'Booking cancelled',
  PAYMENT_REVIEW_RECHECKED: 'Payment rechecked with provider',
  PAYMENT_REFUND_INITIATED: 'Provider refund initiated',
  PAYMENT_REFUND_VERIFIED: 'Provider refund verified',
  PAYMENT_REVIEW_CLOSED_NOT_CAPTURED: 'Review closed — payment not captured',
};

const keyLabels: Record<string, string> = {
  ip: 'IP',
  userAgent: 'User agent',
  providerPaymentId: 'Provider payment',
  providerOrderId: 'Provider order',
  refundProviderId: 'Provider refund',
  refundStatus: 'Refund status',
  refundAmountMinor: 'Refund amount (minor)',
  refundCurrency: 'Refund currency',
  providerAmountMinor: 'Provider amount (minor)',
  providerCurrency: 'Provider currency',
  providerStatus: 'Provider status',
  previousStatus: 'Previous status',
  nextStatus: 'Next status',
  previousRole: 'Previous role',
  nextRole: 'Next role',
  moderationAction: 'Moderation action',
  paymentStatus: 'Payment status',
  seatCount: 'Seats',
  bookingId: 'Booking',
  provider: 'Provider',
};

function humanizeKey(key: string): string {
  if (keyLabels[key]) return keyLabels[key];

  const words = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);

  try {
    return JSON.stringify(value);
  } catch {
    return '—';
  }
}

export function AuditTrail({
  entries,
  emptyLabel = 'No audited actions yet.',
}: {
  entries: AuditLogEntry[];
  emptyLabel?: string;
}) {
  if (entries.length === 0) {
    return (
      <div className="border border-dashed border-ink-950/20 px-4 py-8 text-center">
        <History size={16} className="mx-auto text-ink-950/30" aria-hidden="true" />
        <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-950/45">
          {emptyLabel}
        </p>
      </div>
    );
  }

  return (
    <ol className="space-y-5">
      {entries.map((entry) => {
        const metadata = Object.entries(entry.metadata ?? {});

        return (
          <li key={entry.id} className="relative border-l border-ink-950/15 pl-4">
            <span
              className="absolute -left-[4.5px] top-1.5 h-2 w-2 rounded-full bg-coral-500"
              aria-hidden="true"
            />
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-ink-950">
                {actionLabels[entry.action] ?? entry.action}
              </p>
              <time
                dateTime={entry.createdAt}
                className="font-mono text-[8px] uppercase tracking-[0.12em] text-ink-950/40"
              >
                {formatDateTime(entry.createdAt)}
              </time>
            </div>
            <p className="mt-1 text-[11px] leading-5 text-ink-950/55">
              {entry.actor ? (
                <>
                  {entry.actor.name} · {entry.actor.email} · {entry.actor.role}
                </>
              ) : (
                'System'
              )}
              {entry.entityType ? ` · ${entry.entityType}` : null}
            </p>
            {metadata.length > 0 ? (
              <dl className="mt-2 grid gap-x-4 gap-y-1 text-[10px] leading-5 sm:grid-cols-2">
                {metadata.map(([key, value]) => (
                  <div key={key} className="flex min-w-0 gap-2">
                    <dt className="shrink-0 text-ink-950/40">{humanizeKey(key)}:</dt>
                    <dd className="min-w-0 break-words text-ink-950/65">{formatValue(value)}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
