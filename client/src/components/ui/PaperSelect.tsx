import { forwardRef, useId, type SelectHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

type PaperSelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  error?: string;
  hint?: string;
};

export const PaperSelect = forwardRef<HTMLSelectElement, PaperSelectProps>(function PaperSelect(
  { label, error, hint, className, id, children, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;

  return (
    <div className="space-y-2">
      <label
        htmlFor={inputId}
        className="block font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-ink-950/55"
      >
        {label}
      </label>
      <select
        ref={ref}
        id={inputId}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? messageId : undefined}
        className={cn(
          'w-full border-b border-ink-950/20 bg-transparent py-2.5 text-[14px] text-ink-950 outline-none transition-colors focus-visible:outline-none focus:border-coral-500',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      {error ? (
        <p id={messageId} role="alert" className="text-[11px] leading-5 text-danger-400">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="text-[11px] leading-5 text-ink-950/50">
          {hint}
        </p>
      ) : null}
    </div>
  );
});
