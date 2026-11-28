import { cn } from '../../lib/cn';

export type ButtonVariant =
  | 'primary'
  | 'accent'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'paper'
  | 'paperOutline'
  | 'paperGhost';
export type ButtonSize = 'sm' | 'md' | 'lg';

const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-action text-on-action shadow-[0_1px_2px_rgba(23,21,15,0.24)] hover:bg-action-hover active:translate-y-px',
  accent:
    'bg-volt text-night shadow-[0_1px_2px_rgba(23,21,15,0.08)] hover:bg-glow-strong active:translate-y-px',
  secondary:
    'border border-line-strong bg-surface text-ink-900 hover:border-action-hover hover:text-action-hover',
  ghost: 'bg-transparent text-ink-600 hover:bg-ink-950/5 hover:text-ink-950',
  danger: 'bg-danger-500 text-on-action hover:bg-danger-600 active:translate-y-px',
  paper: 'bg-night text-white hover:brightness-110 active:translate-y-px',
  paperOutline:
    'border border-line-strong bg-transparent text-ink-900 hover:border-action-hover hover:text-action-hover',
  paperGhost: 'bg-transparent text-ink-600 hover:bg-ink-950/5 hover:text-ink-950',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-4 text-[12px]',
  md: 'h-11 px-5 text-[13px]',
  lg: 'h-12 px-6 text-[14px]',
};

export function buttonStyles({
  variant = 'primary',
  size = 'md',
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-full font-sans font-semibold tracking-[-0.01em] transition duration-200 disabled:pointer-events-none disabled:opacity-50',
    variants[variant],
    sizes[size],
    className,
  );
}
