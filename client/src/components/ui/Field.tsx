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
    <div className="space-y-2">
      <label
        htmlFor={inputId}
        className="block font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-ivory-300"
      >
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
            'w-full border-b bg-transparent py-3 pr-10 text-[15px] text-ivory-100 outline-none transition-colors duration-200 placeholder:text-ivory-400/35 focus-visible:outline-none',
            error
              ? 'border-danger-400'
              : 'border-ivory-100/20 focus:border-coral-500',
            className,
          )}
          {...props}
        />

        {showPasswordToggle ? (
          <button
            type="button"
            onClick={() => setVisible((current) => !current)}
            className="absolute right-0 top-1/2 -translate-y-1/2 p-2 text-ivory-400 transition-colors hover:text-ivory-100"
            aria-label={visible ? 'Hide password' : 'Show password'}
          >
            {visible ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        ) : null}
      </div>

      {error ? (
        <p id={messageId} role="alert" className="text-[12px] leading-5 text-danger-400">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="text-[12px] leading-5 text-ivory-400">
          {hint}
        </p>
      ) : null}
    </div>
  );
});
