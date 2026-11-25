import { Brand } from './Brand';

export function SiteFooter() {
  return (
    <footer className="border-t border-ivory-100/10 bg-ink-950">
      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <Brand />
            <p className="mt-4 text-[13px] leading-6 text-ivory-400">
              A calmer way to find a room, hold a seat, and walk in with a ticket that actually
              works.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
            <div>
              <p className="eyebrow">Product</p>
              <div className="mt-4 space-y-2 text-[13px] text-ivory-300">
                <a href="/#how" className="block transition-colors hover:text-coral-400">
                  How it works
                </a>
                <a href="/#ticket" className="block transition-colors hover:text-coral-400">
                  Tickets
                </a>
              </div>
            </div>
            <div>
              <p className="eyebrow">Account</p>
              <div className="mt-4 space-y-2 text-[13px] text-ivory-300">
                <a href="/login" className="block transition-colors hover:text-coral-400">
                  Sign in
                </a>
                <a href="/register" className="block transition-colors hover:text-coral-400">
                  Create account
                </a>
                <a href="/bookings" className="block transition-colors hover:text-coral-400">
                  My bookings
                </a>
              </div>
            </div>
            <div>
              <p className="eyebrow">Status</p>
              <p className="mt-4 text-[13px] leading-6 text-ivory-400">
                Discovery, organizer tools, live seat holds, verified checkout, and signed QR
                tickets are here. Payments run in Razorpay test mode.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-ivory-100/10 pt-5 font-mono text-[9px] uppercase tracking-[0.17em] text-ivory-400/70 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} EventSync</span>
          <span>Seat holds, checkout &amp; QR tickets live · Test payments only</span>
        </div>
      </div>
    </footer>
  );
}
