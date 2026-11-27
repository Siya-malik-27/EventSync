import { Link } from 'react-router-dom';
import { cn } from '../lib/cn';

export function Brand({
  className,
  inverse = false,
}: {
  className?: string;
  inverse?: boolean;
}) {
  return (
    <Link
      to="/"
      aria-label="EventSync home"
      className={cn(
        'group inline-flex items-center gap-2.5 transition-opacity hover:opacity-85',
        className,
      )}
    >
      <span className="relative flex h-9 w-9 items-center justify-center rounded-[10px] bg-ember-900 transition-transform duration-300 group-hover:-rotate-6">
        <span className="h-2 w-2 rotate-45 bg-sun-400" />
        <span className="absolute bottom-2 right-2 h-1.5 w-1.5 rounded-full bg-white/80" />
      </span>
      <span
        className={cn(
          'font-display text-[19px] font-extrabold tracking-[-0.04em]',
          inverse ? 'text-white' : 'text-ink-950',
        )}
      >
        EventSync
      </span>
    </Link>
  );
}
