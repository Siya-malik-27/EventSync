import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, LogOut } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { buttonStyles } from '../components/ui/button-styles';
import { useAuth } from '../features/auth/useAuth';

const roleLabels: Record<string, string> = {
  CUSTOMER: 'Customer',
  ORGANIZER: 'Organizer',
  ADMIN: 'Admin',
};

export function AccountPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [isSigningOut, setIsSigningOut] = useState(false);

  if (!user) return null;

  const firstName = user.name.split(' ')[0];
  const initials = user.name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const memberSince = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(user.createdAt));

  async function handleLogout() {
    setIsSigningOut(true);
    navigate('/');
    try {
      await logout();
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24">
      <div className="flex flex-col gap-6 border-b border-ivory-100/10 pb-10 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow">Your account</p>
          <h1 className="mt-4 font-display text-5xl leading-[0.92] tracking-[-0.04em] text-ivory-100 sm:text-7xl">
            You&apos;re in,
            <br />
            <span className="italic text-coral-500">{firstName}.</span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link to="/bookings" className={buttonStyles({ size: 'sm' })}>
            My bookings
            <ArrowUpRight size={13} />
          </Link>
          <Link to="/" className={buttonStyles({ variant: 'secondary', size: 'sm' })}>
            Back to events
          </Link>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void handleLogout()}
            disabled={isSigningOut}
          >
            <LogOut size={14} />
            {isSigningOut ? 'Signing out…' : 'Sign out'}
          </Button>
        </div>
      </div>

      <div className="mt-12 grid gap-10 lg:grid-cols-[1fr_1.1fr]">
        <div className="relative border border-ivory-100/10 bg-ivory-100 p-7 text-ink-950 sm:p-9">
          <div className="flex items-start justify-between border-b border-ink-950/15 pb-5">
            <div>
              <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-ink-950/50">
                EventSync member
              </p>
              <p className="mt-3 font-display text-4xl leading-none tracking-[-0.03em]">
                {user.name}
              </p>
            </div>
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-coral-500 font-mono text-[13px] font-bold text-ink-950">
              {initials}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-5 py-6">
            <div>
              <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45">
                Email
              </p>
              <p className="mt-1 break-all font-mono text-[11px] font-medium">{user.email}</p>
            </div>
            <div>
              <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45">
                Access
              </p>
              <p className="mt-1 font-mono text-[11px] font-medium uppercase">
                {roleLabels[user.role] ?? user.role}
              </p>
            </div>
            <div>
              <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45">
                Member since
              </p>
              <p className="mt-1 font-mono text-[11px] font-medium">{memberSince}</p>
            </div>
            <div>
              <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45">
                Status
              </p>
              <p className="mt-1 flex items-center gap-2 font-mono text-[11px] font-medium">
                <span className="h-1.5 w-1.5 bg-coral-500" />
                Active
              </p>
            </div>
          </div>

          <div className="ticket-cutouts border-t border-dashed border-ink-950/25 pt-6">
            <div className="flex items-center justify-between">
              <div className="flex items-end gap-1">
                {[2, 4, 1, 5, 2, 3, 1, 4, 2, 5, 3, 1, 4, 2, 3, 5].map((height, index) => (
                  <span
                    key={`${height}-${index}`}
                    className="block w-[3px] bg-ink-950/75"
                    style={{ height: `${height * 4 + 12}px` }}
                  />
                ))}
              </div>
              <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45">
                Tickets &amp; bookings · M4
              </p>
            </div>
          </div>
        </div>

        <div className="lg:pt-2">
          <p className="eyebrow">What happens next</p>
          <div className="mt-5 divide-y divide-ivory-100/10 border-t border-ivory-100/10">
            {[
              {
                title: 'Event discovery is live',
                body: 'Browse published rooms by city, category, and date, with sections and pricing.',
              },
              {
                title: 'Organizer desk is live',
                body: 'Create drafts, shape seat sections, set pricing, and publish when the checklist is complete.',
              },
              {
                title: 'Seat selection is live',
                body: 'Pick exact seats on any published event and hold them for five minutes; checkout extends the window while you pay.',
              },
              {
                title: 'Checkout and QR tickets are live',
                body: 'Pay in Razorpay test mode, then open a signed QR ticket from your bookings. The door verifies and redeems it once.',
              },
            ].map((item, index) => (
              <div key={item.title} className="grid grid-cols-[36px_1fr] gap-4 py-5">
                <span className="font-mono text-[10px] text-coral-500">0{index + 1}</span>
                <div>
                  <h2 className="font-display text-xl tracking-[-0.02em] text-ivory-100">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-[12px] leading-6 text-ivory-400">{item.body}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 border border-coral-500/25 bg-coral-500/5 p-5">
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-coral-400">
              Session security
            </p>
            <p className="mt-2 text-[12px] leading-6 text-ivory-300">
              Your access token is short-lived. The refresh token is rotated on every use and
              stored in an httpOnly cookie — not in localStorage.
            </p>
            <Link
              to="/events"
              className="mt-4 inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.16em] text-coral-400 hover:text-coral-500"
            >
              Browse events
              <ArrowUpRight size={12} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
