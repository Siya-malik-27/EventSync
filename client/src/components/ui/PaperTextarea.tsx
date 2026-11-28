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
      <div>
        <label htmlFor={inputId} className="field-label">
          {label}
        </label>
        <textarea
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? messageId : undefined}
          className={cn(
            'min-h-32 w-full resize-y rounded-xl border border-line-strong bg-surface px-3.5 py-3 text-[14px] leading-6 text-ink-950 outline-none transition placeholder:text-ink-400 hover:border-ink-300 focus:border-accent-strong focus:ring-2 focus:ring-accent-strong/15',
            error && 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/15',
            className,
          )}
          {...props}
        />
        {error ? (
          <p id={messageId} role="alert" className="mt-2 text-[12px] leading-5 text-danger-500">
            {error}
          </p>
        ) : hint ? (
          <p id={messageId} className="mt-2 text-[12px] leading-5 text-ink-500">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);
