import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export function PaperStat({
  label,
  value,
  hint,
  accent = false,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  accent?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('bg-paper-100 px-4 py-5 sm:px-5', className)}>
      <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45">
        {label}
      </p>
      <p
        className={cn(
          'mt-2 font-display text-4xl leading-none tracking-[-0.04em]',
          accent ? 'text-coral-600' : 'text-ink-950',
        )}
      >
        {value}
      </p>
      {hint ? (
        <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/40">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
