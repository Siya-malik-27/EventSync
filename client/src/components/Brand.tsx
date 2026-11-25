import { Link } from 'react-router-dom';
import { cn } from '../lib/cn';

export function Brand({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      aria-label="EventSync home"
      className={cn(
        'group inline-flex items-center gap-3 transition-opacity hover:opacity-80',
        className,
      )}
    >
      <span className="relative block h-3 w-3 bg-coral-500 transition-transform duration-300 group-hover:rotate-45">
        <span className="absolute -right-1.5 -top-1.5 h-1.5 w-1.5 bg-ivory-100" />
      </span>
      <span className="font-mono text-[12px] font-semibold tracking-[0.28em] text-ivory-100">
        EVENTSYNC
      </span>
    </Link>
  );
}
