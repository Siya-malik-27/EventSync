import { Link } from 'react-router-dom';
import { ArrowUpRight, Mail } from 'lucide-react';
import { eventCategories } from '@eventsync/shared';
import { Brand } from './Brand';

const categoryLinks = eventCategories.slice(0, 5);

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="max-w-sm">
            <Brand />
            <p className="mt-4 text-[13px] leading-6 text-ink-500">
              Discover live events, hold your seats in real time, and walk in with a ticket that is
              verified at the door.
            </p>
            <a
              href="mailto:support@eventsync.dev"
              className="mt-5 inline-flex items-center gap-2 text-[12px] font-medium text-ink-700 transition-colors hover:text-action-hover"
            >
              <Mail size={14} />
              support@eventsync.dev
            </a>
          </div>

          <div>
            <p className="text-[12px] font-semibold text-ink-950">Explore</p>
            <div className="mt-4 space-y-2.5 text-[13px] text-ink-500">
              <Link to="/events" className="block transition-colors hover:text-action-hover">
                All events
              </Link>
              {categoryLinks.map((category) => (
                <Link
                  key={category}
                  to={`/events?category=${encodeURIComponent(category)}`}
                  className="block transition-colors hover:text-action-hover"
                >
                  {category}
                </Link>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[12px] font-semibold text-ink-950">Your account</p>
            <div className="mt-4 space-y-2.5 text-[13px] text-ink-500">
              <Link to="/bookings" className="block transition-colors hover:text-action-hover">
                My bookings
              </Link>
              <Link to="/account" className="block transition-colors hover:text-action-hover">
                Account settings
              </Link>
              <Link to="/login" className="block transition-colors hover:text-action-hover">
                Sign in
              </Link>
              <Link to="/register" className="block transition-colors hover:text-action-hover">
                Create account
              </Link>
            </div>
          </div>

          <div>
            <p className="text-[12px] font-semibold text-ink-950">For organizers</p>
            <div className="mt-4 space-y-2.5 text-[13px] text-ink-500">
              <Link to="/organizer" className="block transition-colors hover:text-action-hover">
                Organizer dashboard
              </Link>
              <Link
                to="/organizer/events"
                className="block transition-colors hover:text-action-hover"
              >
                Manage events
              </Link>
              <Link
                to="/organizer/tickets"
                className="block transition-colors hover:text-action-hover"
              >
                Door desk
              </Link>
              <a
                href="/#how"
                className="inline-flex items-center gap-1 transition-colors hover:text-action-hover"
              >
                How EventSync works
                <ArrowUpRight size={13} />
              </a>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-line pt-6 text-[11px] text-ink-500 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} EventSync. Built for real rooms and real seats.</span>
          <span className="inline-flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-volt-strong" aria-hidden="true" />
            Live seat holds and QR tickets · Test payments only
          </span>
        </div>
      </div>
    </footer>
  );
}
