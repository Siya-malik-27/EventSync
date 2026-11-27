import { forwardRef, useId, type InputHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

type PaperFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  hint?: string;
};

export const PaperField = forwardRef<HTMLInputElement, PaperFieldProps>(function PaperField(
  { label, error, hint, className, id, ...props },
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
      <input
        ref={ref}
        id={inputId}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? messageId : undefined}
        className={cn(
          'field-input',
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
});
