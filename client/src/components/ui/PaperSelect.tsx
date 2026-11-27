import { forwardRef, useId, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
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
    <div>
      <label htmlFor={inputId} className="field-label">
        {label}
      </label>
      <div className="relative">
        <select
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? messageId : undefined}
          className={cn(
            'field-input appearance-none pr-10',
            error && 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/15',
            className,
          )}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-400"
        />
      </div>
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
});
