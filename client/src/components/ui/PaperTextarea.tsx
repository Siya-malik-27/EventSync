import { forwardRef, useId, type TextareaHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

type PaperTextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  error?: string;
  hint?: string;
};

export const PaperTextarea = forwardRef<HTMLTextAreaElement, PaperTextareaProps>(
  function PaperTextarea({ label, error, hint, className, id, ...props }, ref) {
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
        <textarea
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? messageId : undefined}
          className={cn(
            'min-h-32 w-full resize-y border border-ink-950/20 bg-transparent px-3 py-2.5 text-[14px] leading-6 text-ink-950 outline-none transition-colors placeholder:text-ink-950/30 focus-visible:outline-none',
            error ? 'border-danger-400' : 'focus:border-coral-500',
            className,
          )}
          {...props}
        />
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
  },
);
