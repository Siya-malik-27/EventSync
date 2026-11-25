import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, LockKeyhole, ScanLine, TimerReset } from 'lucide-react';
import { useAuth } from '../features/auth/useAuth';
import { buttonStyles } from '../components/ui/button-styles';
import { TicketPreview } from '../components/TicketPreview';

const marqueeItems = [
  'Live music',
  'Comedy',
  'Festivals',
  'Workshops',
  'Theatre',
  'Late-night sets',
  'Independent rooms',
];

const steps = [
  {
    number: '01',
    title: 'Find the room',
    body: 'A tight edit of live music, comedy, workshops, and late-night things worth leaving home for.',
  },
  {
    number: '02',
    title: 'Hold the seat',
    body: 'Pick your seats. We lock them for five minutes, then extend the hold while you pay — and everyone else sees it live.',
  },
  {
    number: '03',
    title: 'Carry the ticket',
    body: 'Your entry code is issued only after payment is verified, then checked against the server at the door.',
  },
];

const principles = [
  {
    icon: LockKeyhole,
    title: 'One seat, one owner',
    body: 'PostgreSQL allocates each seat exactly once. Redis holds are coordination; the database is the final word.',
  },
  {
    icon: TimerReset,
    title: 'Holds that expire',
    body: 'Atomic Redis locks and short TTLs keep abandoned checkouts from freezing a room for everyone else.',
  },
  {
    icon: ScanLine,
    title: 'Tickets that verify',
    body: 'QR codes are signed, versioned, and checked server-side. A ticket is only real when the room says it is.',
  },
];

export function HomePage() {
  const { user } = useAuth();

  return (
    <div>
      <section className="relative isolate min-h-[calc(100svh-5rem)] overflow-hidden">
        <img
          src="https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=2400&q=85"
          alt=""
          className="absolute inset-0 -z-20 h-full w-full object-cover object-center opacity-70"
        />
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-ink-950 via-ink-950/65 to-ink-950/20" />
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_80%_20%,rgba(255,90,54,0.18),transparent_45%)]" />

        <div className="mx-auto flex min-h-[calc(100svh-5rem)] max-w-7xl flex-col justify-end px-5 pb-16 pt-28 sm:px-8 sm:pb-20">
          <div className="reveal flex flex-wrap items-center gap-3">
            <span className="eyebrow text-ivory-200">Curated live experiences · India</span>
            <span className="border border-coral-500/40 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.18em] text-coral-400">
              M4 · Checkout &amp; QR tickets live
            </span>
          </div>

          <h1 className="reveal reveal-delay-1 mt-5 max-w-5xl font-display text-[clamp(3.6rem,9vw,8.6rem)] leading-[0.86] tracking-[-0.045em] text-ivory-100">
            The night
            <br />
            is <span className="italic text-coral-500">yours.</span>
          </h1>

          <div className="reveal reveal-delay-2 mt-8 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <p className="max-w-xl text-[15px] leading-7 text-ivory-200/85">
              Find the room. Hold the seat. Walk in with a ticket that actually knows where it
              belongs. A calmer way to book live events — built on honest availability.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Link to="/events" className={buttonStyles({ size: 'lg' })}>
                Browse events
                <ArrowUpRight size={15} />
              </Link>
              {user ? (
                <Link to="/account" className={buttonStyles({ variant: 'secondary', size: 'lg' })}>
                  Your account
                </Link>
              ) : (
                <Link to="/register" className={buttonStyles({ variant: 'secondary', size: 'lg' })}>
                  Create an account
                </Link>
              )}
            </div>
          </div>

          <div className="reveal reveal-delay-3 mt-14 grid max-w-3xl grid-cols-1 gap-px border-t border-ivory-100/15 sm:grid-cols-3">
            {[
              ['5 → 10 min', 'Hold + checkout'],
              ['01', 'Owner per seat'],
              ['QR', 'Server-verified entry'],
            ].map(([value, label]) => (
              <div key={label} className="border-b border-ivory-100/10 py-4 sm:border-b-0 sm:pr-6">
                <p className="font-mono text-[13px] font-semibold tracking-[0.08em] text-coral-400">
                  {value}
                </p>
                <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.18em] text-ivory-400">
                  {label}
                </p>
              </div>
            ))}
          </div>

          <p className="reveal reveal-delay-3 mt-8 font-mono text-[9px] uppercase tracking-[0.17em] text-ivory-400/70">
            Discovery, seat holds, verified checkout, and QR tickets are live now · Razorpay test
            mode only
          </p>
        </div>
      </section>

      <div className="marquee overflow-hidden border-y border-ink-950/20 bg-coral-500 py-3 text-ink-950">
        <div className="marquee-track flex w-max items-center gap-8 whitespace-nowrap">
          {[...marqueeItems, ...marqueeItems].map((item, index) => (
            <span
              key={`${item}-${index}`}
              className="flex items-center gap-8 font-mono text-[10px] font-semibold uppercase tracking-[0.2em]"
            >
              {item}
              <span className="h-1 w-1 bg-ink-950/50" />
            </span>
          ))}
        </div>
      </div>

      <section id="how" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-24 sm:px-8 sm:py-32">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="eyebrow">How it works</p>
            <h2 className="mt-4 max-w-md font-display text-4xl leading-[0.95] tracking-[-0.03em] text-ivory-100 sm:text-6xl">
              Three steps.
              <br />
              <span className="italic text-coral-500">No guesswork.</span>
            </h2>
          </div>

          <div className="divide-y divide-ivory-100/10 border-t border-ivory-100/10">
            {steps.map((step) => (
              <div key={step.number} className="grid grid-cols-[48px_1fr] gap-5 py-7 sm:grid-cols-[80px_1fr]">
                <span className="font-mono text-[11px] tracking-[0.12em] text-coral-400">
                  {step.number}
                </span>
                <div>
                  <h3 className="font-display text-2xl tracking-[-0.02em] text-ivory-100">
                    {step.title}
                  </h3>
                  <p className="mt-2 max-w-xl text-[13px] leading-6 text-ivory-400">{step.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="ticket" className="scroll-mt-24 border-y border-ivory-100/10 bg-ink-900">
        <div className="mx-auto grid max-w-7xl gap-14 px-5 py-24 sm:px-8 sm:py-32 lg:grid-cols-[1fr_0.95fr] lg:items-center">
          <div className="order-2 lg:order-1">
            <p className="eyebrow">The entry code</p>
            <h2 className="mt-4 max-w-xl font-display text-4xl leading-[0.95] tracking-[-0.03em] text-ivory-100 sm:text-6xl">
              A ticket that behaves like a <span className="italic text-coral-500">ticket.</span>
            </h2>
            <p className="mt-6 max-w-lg text-[14px] leading-7 text-ivory-300/80">
              No mystery attachments. No “check your email” dead ends. Your entry code is issued
              only after the payment is verified, and checked against the server every time it is
              scanned.
            </p>

            <div className="mt-8 space-y-3 border-t border-ivory-100/10 pt-6">
              {[
                'One ticket per confirmed seat',
                'Signed, versioned QR payload',
                'Redeemed once, recorded server-side',
              ].map((item) => (
                <div key={item} className="flex items-center gap-3">
                  <span className="h-1.5 w-1.5 shrink-0 bg-coral-500" />
                  <span className="text-[12px] text-ivory-300">{item}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="order-1 flex justify-center lg:order-2 lg:justify-end">
            <TicketPreview />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-24 sm:px-8 sm:py-32">
        <div className="max-w-2xl">
          <p className="eyebrow">The quiet engineering</p>
          <h2 className="mt-4 font-display text-4xl leading-[0.95] tracking-[-0.03em] text-ivory-100 sm:text-6xl">
            Built for the room,
            <br />
            not the demo.
          </h2>
          <p className="mt-5 text-[14px] leading-7 text-ivory-400">
            The best booking experience is the one you never have to think about. Underneath it,
            every seat has one owner, every hold has a clock, and every payment has a paper trail.
          </p>
        </div>

        <div className="mt-14 grid gap-px border-t border-ivory-100/10 md:grid-cols-3">
          {principles.map(({ icon: Icon, title, body }, index) => (
            <div
              key={title}
              className="border-b border-ivory-100/10 py-8 md:border-b-0 md:border-r md:px-7 md:last:border-r-0 md:first:pl-0"
            >
              <div className="flex items-center justify-between">
                <Icon size={18} className="text-coral-400" strokeWidth={1.5} />
                <span className="font-mono text-[9px] text-ivory-400/60">0{index + 1}</span>
              </div>
              <h3 className="mt-10 font-display text-2xl tracking-[-0.02em] text-ivory-100">
                {title}
              </h3>
              <p className="mt-3 text-[12px] leading-6 text-ivory-400">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-ivory-100/10 bg-coral-500 text-ink-950">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-16 sm:px-8 sm:py-20 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.22em] text-ink-950/60">
              The rooms are open
            </p>
            <h2 className="mt-4 max-w-3xl font-display text-4xl leading-[0.92] tracking-[-0.04em] sm:text-7xl">
              Be early to the
              <br />
              <span className="italic">good rooms.</span>
            </h2>
          </div>

          <div className="flex flex-col items-start gap-3 md:items-end">
            <Link
              to={user?.role === 'ORGANIZER' ? '/organizer' : '/events'}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-sm bg-ink-950 px-7 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ivory-100 transition-colors hover:bg-ink-800"
            >
              {user?.role === 'ORGANIZER' ? 'Open organizer' : 'Browse events'}
              <ArrowRight size={15} />
            </Link>
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/60">
              No card required · Test mode only
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
