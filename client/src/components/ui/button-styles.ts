import { cn } from '../../lib/cn';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'paper'
  | 'paperOutline'
  | 'paperGhost';
export type ButtonSize = 'sm' | 'md' | 'lg';

const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-coral-500 text-ink-950 hover:bg-coral-400 active:translate-y-px shadow-[0_0_0_1px_rgba(255,90,54,0.25)]',
  secondary:
    'border border-ivory-100/25 bg-transparent text-ivory-100 hover:border-coral-500 hover:text-coral-400',
  ghost: 'bg-transparent text-ivory-300 hover:bg-ivory-100/5 hover:text-ivory-100',
  paper: 'bg-ink-950 text-ivory-100 hover:bg-ink-800 active:translate-y-px',
  paperOutline:
    'border border-ink-950/25 bg-transparent text-ink-950 hover:border-coral-500 hover:text-coral-600',
  paperGhost: 'bg-transparent text-ink-950/65 hover:bg-ink-950/5 hover:text-ink-950',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-4 text-[11px]',
  md: 'h-11 px-5 text-[12px]',
  lg: 'h-13 px-7 text-[12px]',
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
    'inline-flex items-center justify-center gap-2 rounded-sm font-mono font-semibold uppercase tracking-[0.14em] transition duration-200 disabled:pointer-events-none disabled:opacity-50',
    variants[variant],
    sizes[size],
    className,
  );
}
