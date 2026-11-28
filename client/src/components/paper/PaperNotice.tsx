import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '../../lib/cn';

type Tone = 'success' | 'error' | 'info' | 'warning';

const styles: Record<Tone, string> = {
  success: 'border-success-600/25 bg-success-100 text-success-700',
  error: 'border-danger-500/25 bg-danger-100 text-danger-600',
  info: 'border-action-hover/20 bg-accent-wash-soft text-action',
  warning: 'border-amber-500/25 bg-amber-100 text-amber-600',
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
        'flex items-start gap-3 rounded-xl border px-4 py-3 text-[12px] leading-5',
        styles[tone],
        className,
      )}
    >
      <Icon size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
