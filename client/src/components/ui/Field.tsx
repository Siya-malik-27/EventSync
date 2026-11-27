import { forwardRef, useId, useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '../../lib/cn';

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  hint?: string;
  showPasswordToggle?: boolean;
};

export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  {
    label,
    error,
    hint,
    showPasswordToggle = false,
    type = 'text',
    className,
    id,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;
  const [visible, setVisible] = useState(false);
  const resolvedType = showPasswordToggle && visible ? 'text' : type;

  return (
    <div>
      <label htmlFor={inputId} className="field-label">
        {label}
      </label>

      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          type={resolvedType}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? messageId : undefined}
          className={cn(
            'field-input pr-11',
            error && 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/15',
            className,
          )}
          {...props}
        />

        {showPasswordToggle ? (
          <button
            type="button"
            onClick={() => setVisible((current) => !current)}
            className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-surface-soft hover:text-ink-900"
            aria-label={visible ? 'Hide password' : 'Show password'}
          >
            {visible ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        ) : null}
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
