import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '../../lib/cn';

type Tone = 'success' | 'error' | 'info' | 'warning';

const styles: Record<Tone, string> = {
  success: 'border-coral-500/40 bg-coral-500/10 text-ink-950',
  error: 'border-danger-400/50 bg-danger-400/10 text-ink-950',
  info: 'border-ink-950/20 bg-ink-950/5 text-ink-950',
  warning: 'border-amber-500/60 bg-amber-500/10 text-ink-950',
};

const icons = {
  success: CheckCircle2,
  error: AlertTriangle,
  info: Info,
  warning: AlertTriangle,
} satisfies Record<Tone, typeof Info>;

export function PaperNotice({
  tone = 'info',
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  const Icon = icons[tone];

  return (
    <div
      role={tone === 'error' || tone === 'warning' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 border px-4 py-3 text-[12px] leading-5',
        styles[tone],
        className,
      )}
    >
      <Icon size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
