import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const routeTitles: Array<[RegExp, string]> = [
  [/^\/$/, 'EventSync — Live events, exact seats, instant tickets'],
  [/^\/events$/, 'Discover events — EventSync'],
  [/^\/events\/[^/]+\/seats$/, 'Choose seats — EventSync'],
  [/^\/events\/[^/]+$/, 'Event details — EventSync'],
  [/^\/login$/, 'Sign in — EventSync'],
  [/^\/register$/, 'Create account — EventSync'],
  [/^\/account$/, 'My account — EventSync'],
  [/^\/bookings$/, 'My bookings — EventSync'],
  [/^\/bookings\/[^/]+$/, 'Booking details — EventSync'],
  [/^\/checkout\/[^/]+$/, 'Checkout — EventSync'],
  [/^\/tickets\/[^/]+$/, 'Your ticket — EventSync'],
  [/^\/organizer$/, 'Organizer dashboard — EventSync'],
  [/^\/organizer\/events$/, 'Your events — EventSync'],
  [/^\/organizer\/events\/new$/, 'Create event — EventSync'],
  [/^\/organizer\/events\/[^/]+\/analytics$/, 'Event analytics — EventSync'],
  [/^\/organizer\/events\/[^/]+$/, 'Manage event — EventSync'],
  [/^\/organizer\/tickets$/, 'Door desk — EventSync'],
  [/^\/admin$/, 'Platform overview — EventSync'],
  [/^\/admin\/users$/, 'Users — EventSync'],
  [/^\/admin\/events$/, 'Events — EventSync'],
  [/^\/admin\/bookings$/, 'Bookings — EventSync'],
  [/^\/admin\/bookings\/[^/]+$/, 'Booking detail — EventSync'],
  [/^\/admin\/payment-reviews$/, 'Payment reviews — EventSync'],
  [/^\/admin\/payment-reviews\/[^/]+$/, 'Payment review — EventSync'],
];

export function RouteTitle() {
  const { pathname } = useLocation();

  useEffect(() => {
    const path = pathname.replace(/\/+$/, '') || '/';
    const match = routeTitles.find(([pattern]) => pattern.test(path));
    document.title = match?.[1] ?? 'Page not found — EventSync';
  }, [pathname]);

  return null;
}
