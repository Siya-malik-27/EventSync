import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Compass } from 'lucide-react';
import { buttonStyles } from '../components/ui/button-styles';

export function NotFoundPage() {
  return (
    <div className="relative overflow-hidden bg-canvas">
      <div
        className="pointer-events-none absolute left-1/2 top-0 -z-0 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,var(--color-glow-soft),transparent_65%)] opacity-70"
        aria-hidden="true"
      />
      <div className="relative mx-auto flex min-h-[70svh] max-w-7xl flex-col justify-center px-5 py-20 sm:px-8">
        <div className="max-w-2xl">
          <p className="font-display text-[clamp(6rem,18vw,13rem)] font-extrabold leading-[0.78] tracking-[-0.07em] text-ink-950">
            4
            <span className="relative inline-block text-action-hover">
              0
              <span
                className="absolute inset-x-2 bottom-3 -z-10 h-3 rounded-full bg-volt sm:bottom-5 sm:h-4"
                aria-hidden="true"
              />
            </span>
            4
          </p>

          <div className="mt-8 border-t border-line pt-6">
            <p className="eyebrow">Wrong door</p>
            <h1 className="mt-2 font-display text-[32px] font-extrabold leading-[1.05] tracking-[-0.04em] text-ink-950 sm:text-[42px]">
              This room doesn&apos;t exist.
            </h1>
            <p className="mt-3 max-w-lg text-[13px] leading-6 text-ink-600">
              The link may be old, or the event may have moved. The good rooms are still back home.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-2.5">
              <Link to="/" className={buttonStyles({ size: 'md' })}>
                <ArrowLeft size={14} />
                Back to EventSync
              </Link>
              <Link to="/events" className={buttonStyles({ variant: 'secondary', size: 'md' })}>
                <Compass size={14} />
                Discover events
              </Link>
            </div>

            <p className="mt-8 inline-flex items-center gap-1.5 text-[10px] text-ink-400">
              Looking for a booking?
              <Link
                to="/bookings"
                className="inline-flex items-center gap-0.5 font-semibold text-action-hover transition-colors hover:text-accent-strong"
              >
                Open your bookings
                <ArrowUpRight size={11} />
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
