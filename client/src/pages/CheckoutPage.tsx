import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  CreditCard,
  FlaskConical,
  LockKeyhole,
  MapPin,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type {
  BookingDetail,
  BookingDetailResponse,
  CheckoutSession,
  PaymentVerifyInput,
  PaymentVerifyResponse,
} from '@eventsync/shared';
import { Button } from '../components/ui/Button';
import { buttonStyles } from '../components/ui/button-styles';
import { BookingStatusBadge } from '../features/bookings/BookingStatusBadge';
import {
  completeMockPayment,
  getBooking,
  verifyPayment,
} from '../features/bookings/booking-api';
import { formatCountdown, secondsRemaining } from '../features/bookings/booking-format';
import { formatEventDateLong, formatMoney } from '../features/events/event-format';
import { loadRazorpayCheckout } from '../features/payments/razorpay';
import { ApiError } from '../lib/api';
import { cn } from '../lib/cn';

type Notice = { tone: 'info' | 'warning' | 'error'; message: string };

function CheckoutSkeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-5 py-14 sm:px-8">
      <div className="h-3 w-32 bg-ink-800" />
      <div className="mt-6 h-12 w-2/3 bg-ink-800" />
      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="h-80 bg-ink-900/60" />
        <div className="h-96 bg-ink-850" />
      </div>
    </div>
  );
}

function NoticeBanner({ notice }: { notice: Notice }) {
  const styles = {
    info: 'border-ivory-100/20 bg-ivory-100/5 text-ivory-200',
    warning: 'border-amber-500/40 bg-amber-500/5 text-ivory-200',
    error: 'border-danger-400/50 bg-danger-400/5 text-danger-400',
  } as const;

  return (
    <div
      role={notice.tone === 'error' ? 'alert' : 'status'}
      className={cn('mb-5 border px-4 py-3', styles[notice.tone])}
    >
      <p className="font-mono text-[8px] uppercase tracking-[0.18em] opacity-70">
        {notice.tone === 'error'
          ? 'Payment problem'
          : notice.tone === 'warning'
            ? 'Heads up'
            : 'Checkout note'}
      </p>
      <p className="mt-1 text-[12px] leading-5">{notice.message}</p>
    </div>
  );
}

function ConfirmedPanel({ booking, fresh }: { booking: BookingDetail; fresh: boolean }) {
  return (
    <div className="mx-auto max-w-4xl px-5 py-14 sm:px-8 sm:py-20">
      <div className="border border-coral-500/30 bg-[radial-gradient(circle_at_20%_0%,rgba(255,90,54,0.16),transparent_55%)] p-7 sm:p-10">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-coral-500 text-ink-950">
          <Check size={24} strokeWidth={3} />
        </span>
        <p className="mt-6 font-mono text-[9px] uppercase tracking-[0.22em] text-coral-400">
          {fresh ? 'Payment verified · booking confirmed' : 'Booking already confirmed'}
        </p>
        <h1 className="mt-3 font-display text-[clamp(2.8rem,6vw,4.8rem)] leading-[0.92] tracking-[-0.045em] text-ivory-100">
          You&apos;re in.
          <br />
          <span className="italic text-coral-500">The seats are yours.</span>
        </h1>
        <p className="mt-5 max-w-xl text-[13px] leading-6 text-ivory-300">
          {booking.ticketCount} signed QR{' '}
          {booking.ticketCount === 1 ? 'ticket has' : 'tickets have'} been issued for{' '}
          {booking.event.title}. They stay available in your bookings, and each one can be
          redeemed only once at the door.
        </p>

        <div className="mt-7 grid gap-4 border-y border-ivory-100/15 py-5 sm:grid-cols-3">
          <div>
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ivory-400">
              Reference
            </p>
            <p className="mt-1 font-mono text-[11px] text-ivory-100">{booking.reference}</p>
          </div>
          <div>
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ivory-400">
              Seats
            </p>
            <p className="mt-1 font-mono text-[11px] text-ivory-100">
              {booking.seatCount} · {booking.seats.map((seat) => `${seat.rowLabel}-${seat.seatNumber}`).join(', ')}
            </p>
          </div>
          <div>
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ivory-400">
              Total paid
            </p>
            <p className="mt-1 font-display text-2xl leading-none text-ivory-100">
              {formatMoney(booking.amountMinor, booking.currency)}
            </p>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap gap-3">
          {booking.tickets[0] ? (
            <Link
              to={`/tickets/${booking.tickets[0].id}`}
              className={buttonStyles({ size: 'md' })}
            >
              Open first QR ticket
              <ArrowUpRight size={14} />
            </Link>
          ) : null}
          <Link
            to={`/bookings/${booking.id}`}
            className={buttonStyles({ variant: 'secondary', size: 'md' })}
          >
            View booking
          </Link>
          <Link
            to="/bookings"
            className={buttonStyles({ variant: 'ghost', size: 'md' })}
          >
            All bookings
          </Link>
        </div>

        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[8px] uppercase tracking-[0.12em] text-ivory-400">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays size={11} className="text-coral-500" />
            {formatEventDateLong(booking.event.startsAt, booking.event.timezone)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin size={11} className="text-coral-500" />
            {booking.event.venueName}, {booking.event.city}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <FlaskConical size={11} className="text-coral-500" />
            Test payment · no real money
          </span>
        </div>
      </div>
    </div>
  );
}

export function CheckoutPage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const [data, setData] = useState<BookingDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFoundState, setNotFoundState] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const [result, setResult] = useState<PaymentVerifyResponse | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [serverOffset, setServerOffset] = useState(0);
  const [expiredNow, setExpiredNow] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!bookingId) {
      setNotFoundState(true);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setLoadError(null);

    getBooking(bookingId)
      .then((response) => {
        if (!active) return;
        const offset = new Date(response.serverTime).getTime() - Date.now();
        setData(response);
        setServerOffset(offset);
        setRemainingSeconds(secondsRemaining(response.booking.expiresAt, offset));
        setNotFoundState(false);
      })
      .catch((cause) => {
        if (!active) return;
        if (cause instanceof ApiError && cause.status === 404) {
          setNotFoundState(true);
        } else {
          setLoadError(
            cause instanceof ApiError
              ? cause.message
              : 'We could not open checkout. Check your connection and try again.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [bookingId, reloadKey]);

  const booking = data?.booking ?? null;
  const checkout = data?.checkout ?? null;

  useEffect(() => {
    if (!booking || booking.status !== 'PENDING_PAYMENT') return;

    function update() {
      const remaining = secondsRemaining(booking!.expiresAt, serverOffset);
      setRemainingSeconds(remaining);
      if (remaining <= 0) setExpiredNow(true);
    }

    update();
    const interval = window.setInterval(update, 1_000);
    return () => window.clearInterval(interval);
  }, [booking, serverOffset]);

  const confirmedBooking = useMemo(() => {
    if (result && result.outcome !== 'PAYMENT_REVIEW') return result.booking;
    if (booking?.status === 'CONFIRMED') return booking;
    return null;
  }, [result, booking]);

  const reviewBooking =
    result?.outcome === 'PAYMENT_REVIEW'
      ? result.booking
      : booking?.status === 'PAYMENT_REVIEW'
        ? booking
        : null;

  async function verify(input: PaymentVerifyInput) {
    const response = await verifyPayment(input);
    setResult(response);

    if (response.outcome === 'PAYMENT_REVIEW') {
      setNotice({
        tone: 'warning',
        message:
          'Payment was captured but could not be confirmed safely. The booking is under review and no tickets were issued.',
      });
    }

    // Refresh the server-owned booking state without blocking the success panel.
    getBooking(bookingId!)
      .then((fresh) => {
        setData(fresh);
        setServerOffset(new Date(fresh.serverTime).getTime() - Date.now());
      })
      .catch(() => undefined);
  }

  async function handleMockPayment(outcome: 'success' | 'failure') {
    if (!booking || isPaying) return;

    setIsPaying(true);
    setNotice(null);

    try {
      const mock = await completeMockPayment(booking.id, outcome);

      if (mock.result === 'failed') {
        setNotice({
          tone: 'error',
          message:
            'The mock gateway declined this payment. No tickets were issued and your seats are still held — try again or use the success path.',
        });
        return;
      }

      await verify({
        orderId: mock.orderId,
        paymentId: mock.paymentId,
        signature: mock.signature,
      });
    } catch (cause) {
      setNotice({
        tone: 'error',
        message:
          cause instanceof ApiError
            ? cause.message
            : 'The payment verification call failed. Nothing was confirmed; check your bookings before retrying.',
      });
    } finally {
      setIsPaying(false);
    }
  }

  async function handleRazorpay(session: CheckoutSession) {
    if (!booking || isPaying) return;

    if (!session.keyId) {
      setNotice({
        tone: 'error',
        message: 'Razorpay is selected but no test Key ID is configured on the server.',
      });
      return;
    }

    setIsPaying(true);
    setNotice(null);

    try {
      const loaded = await loadRazorpayCheckout();

      if (!loaded || !window.Razorpay) {
        setNotice({
          tone: 'error',
          message:
            'Razorpay checkout could not load. Check your connection, or ask the operator to use mock mode locally.',
        });
        setIsPaying(false);
        return;
      }

      const instance = new window.Razorpay({
        key: session.keyId,
        amount: session.amountMinor,
        currency: session.currency,
        name: 'EventSync',
        description: `Tickets · ${session.bookingReference}`,
        order_id: session.orderId,
        prefill: session.prefill,
        notes: {
          bookingId: booking.id,
          bookingReference: session.bookingReference,
        },
        theme: { color: '#ff5a36' },
        handler: (response) => {
          void verify({
            orderId: response.razorpay_order_id,
            paymentId: response.razorpay_payment_id,
            signature: response.razorpay_signature,
          })
            .catch((cause) => {
              setNotice({
                tone: 'error',
                message:
                  cause instanceof ApiError
                    ? cause.message
                    : 'We could not verify the Razorpay payment. Check your bookings before paying again.',
              });
            })
            .finally(() => setIsPaying(false));
        },
        modal: {
          ondismiss: () => {
            setIsPaying(false);
            setNotice({
              tone: 'info',
              message:
                'Razorpay checkout closed. Your seats are still held until the timer ends; you can retry before then.',
            });
          },
        },
      });

      instance.on('payment.failed', () => {
        setIsPaying(false);
        setNotice({
          tone: 'error',
          message:
            'Razorpay reported a failed payment. No tickets were issued. You can retry while the hold lasts.',
        });
      });

      instance.open();
    } catch (cause) {
      setIsPaying(false);
      setNotice({
        tone: 'error',
        message:
          cause instanceof ApiError
            ? cause.message
            : 'Could not open Razorpay checkout. Your seats are still held.',
      });
    }
  }

  if (loading) return <CheckoutSkeleton />;

  if (!bookingId || notFoundState) {
    return (
      <div className="mx-auto flex min-h-[70svh] max-w-3xl flex-col justify-center px-5 py-20 sm:px-8">
        <p className="eyebrow">Checkout</p>
        <h1 className="mt-4 font-display text-5xl leading-[0.92] tracking-[-0.04em] text-ivory-100 sm:text-6xl">
          This checkout is closed.
        </h1>
        <p className="mt-5 max-w-lg text-[13px] leading-6 text-ivory-400">
          The booking may have expired or it belongs to another account. Start again from the event
          and pick fresh seats.
        </p>
        <Link to="/events" className={`${buttonStyles({ size: 'md' })} mt-8 self-start`}>
          <ArrowLeft size={14} />
          Browse events
        </Link>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="mx-auto flex min-h-[60svh] max-w-3xl flex-col justify-center px-5 py-20 sm:px-8">
        <p className="eyebrow">Checkout</p>
        <h1 className="mt-4 font-display text-5xl leading-[0.92] tracking-[-0.04em] text-ivory-100">
          We lost checkout for a second.
        </h1>
        <p className="mt-4 text-[13px] leading-6 text-danger-400">
          {loadError ?? 'Could not open this checkout.'}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button type="button" size="md" onClick={() => setReloadKey((key) => key + 1)}>
            <RefreshCw size={14} />
            Try again
          </Button>
          <Link to="/bookings" className={buttonStyles({ variant: 'secondary', size: 'md' })}>
            My bookings
          </Link>
        </div>
      </div>
    );
  }

  if (confirmedBooking) {
    return <ConfirmedPanel booking={confirmedBooking} fresh={result !== null} />;
  }

  const closed = booking.status !== 'PENDING_PAYMENT' || !checkout || expiredNow;
  const urgent = remainingSeconds <= 60;
  const modeLabel = checkout?.mode === 'razorpay' ? 'Razorpay test mode' : 'Mock gateway';

  return (
    <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/bookings/${booking.id}`}
          className="inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-ivory-300 transition-colors hover:text-coral-400"
        >
          <ArrowLeft size={12} />
          Back to booking
        </Link>
        <span className="border border-coral-500/40 px-2 py-1 font-mono text-[8px] uppercase tracking-[0.18em] text-coral-400">
          {modeLabel} · Test only
        </span>
      </div>

      <div className="mt-7 border-b border-ivory-100/10 pb-8">
        <p className="eyebrow">Secure checkout</p>
        <h1 className="mt-3 font-display text-[clamp(2.6rem,5.2vw,4.6rem)] leading-[0.92] tracking-[-0.045em] text-ivory-100">
          {closed ? 'This checkout has ended.' : 'One last step.'}
        </h1>
        <p className="mt-4 max-w-2xl text-[13px] leading-6 text-ivory-400">
          {closed
            ? 'The payment window closed before a verified payment arrived. The seats were released and no tickets were issued.'
            : 'Your seats are held while you pay. EventSync verifies the payment signature, status, amount, and currency on the server before it allocates seats and signs tickets.'}
        </p>
      </div>

      {reviewBooking ? (
        <div className="mt-8 border border-danger-400/40 bg-danger-400/5 p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-danger-400" />
            <div>
              <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-danger-400">
                Payment captured · review required
              </p>
              <h2 className="mt-2 font-display text-3xl tracking-[-0.03em] text-ivory-100">
                No tickets were issued.
              </h2>
              <p className="mt-2 max-w-xl text-[12px] leading-6 text-ivory-300">
                The payment could not be confirmed against this booking, or the amount or currency
                did not match. It is marked for refund review rather than risking a double booking.
                Keep reference {reviewBooking.reference} handy if you contact support.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link
                  to={`/bookings/${reviewBooking.id}`}
                  className={buttonStyles({ variant: 'secondary', size: 'sm' })}
                >
                  View booking
                </Link>
                <Link to="/events" className={buttonStyles({ variant: 'ghost', size: 'sm' })}>
                  Browse events
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_390px]">
          <div className="space-y-5">
            <section className="border border-ivory-100/10 bg-ink-900/40 p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ivory-400">
                    Order · {booking.reference}
                  </p>
                  <h2 className="mt-2 font-display text-3xl leading-none tracking-[-0.03em] text-ivory-100">
                    {booking.event.title}
                  </h2>
                  <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[9px] uppercase tracking-[0.1em] text-ivory-400">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays size={12} className="text-coral-500" />
                      {formatEventDateLong(booking.event.startsAt, booking.event.timezone)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={12} className="text-coral-500" />
                      {booking.event.venueName}, {booking.event.city}
                    </span>
                  </div>
                </div>
                <BookingStatusBadge status={booking.status} />
              </div>

              <ul className="mt-6 divide-y divide-ivory-100/10 border-t border-ivory-100/10">
                {booking.seats.map((seat) => (
                  <li
                    key={seat.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="font-mono text-[11px] text-ivory-100">
                        {seat.sectionName} · Row {seat.rowLabel} · Seat {seat.seatNumber}
                      </p>
                      <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.14em] text-ivory-400">
                        Price fixed at checkout
                      </p>
                    </div>
                    <span className="font-mono text-[10px] text-ivory-300">
                      {formatMoney(seat.priceMinor, seat.currency)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-4 flex items-end justify-between gap-4 border-t border-ivory-100/10 pt-4">
                <div>
                  <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ivory-400">
                    Server total
                  </p>
                  <p className="mt-0.5 text-[10px] text-ivory-400">No fees added</p>
                </div>
                <p className="font-display text-4xl leading-none tracking-[-0.04em] text-ivory-100">
                  {formatMoney(booking.amountMinor, booking.currency)}
                </p>
              </div>
            </section>

            <section className="border border-ivory-100/10 bg-ink-900/40 p-6">
              <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ivory-400">
                What happens when you pay
              </p>
              <ol className="mt-4 space-y-3">
                {[
                  'The gateway returns a payment ID and signature.',
                  'EventSync verifies the signature, status, amount, and currency on the server.',
                  'Seats are allocated inside one locked transaction and QR tickets are signed.',
                  'The webhook can replay safely; duplicate events never issue extra tickets.',
                ].map((step, index) => (
                  <li key={step} className="grid grid-cols-[28px_1fr] gap-3">
                    <span className="font-mono text-[9px] text-coral-500">0{index + 1}</span>
                    <span className="text-[11px] leading-5 text-ivory-300">{step}</span>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <aside className="h-fit lg:sticky lg:top-24">
            <div className="border border-ink-950/10 bg-ivory-100 p-6 text-ink-950">
              <div className="flex items-center justify-between gap-3 border-b border-dashed border-ink-950/20 pb-4">
                <div>
                  <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-ink-950/50">
                    Amount due
                  </p>
                  <p className="mt-1 font-display text-4xl leading-none tracking-[-0.04em]">
                    {formatMoney(booking.amountMinor, booking.currency)}
                  </p>
                </div>
                <span className="bg-coral-500 px-2 py-1 font-mono text-[8px] font-bold uppercase tracking-[0.16em]">
                  Test
                </span>
              </div>

              {!closed ? (
                <div
                  role="timer"
                  aria-label={`Checkout expires in ${formatCountdown(remainingSeconds)}`}
                  className={cn(
                    'mt-4 flex items-center justify-between gap-3 px-4 py-3',
                    urgent ? 'bg-danger-400 text-ink-950' : 'bg-ink-950 text-ivory-100',
                  )}
                >
                  <div>
                    <p className="font-mono text-[8px] uppercase tracking-[0.18em] opacity-65">
                      Seats held for
                    </p>
                    <p className="mt-1 font-display text-4xl leading-none tabular-nums">
                      {formatCountdown(remainingSeconds)}
                    </p>
                  </div>
                  <LockKeyhole size={18} className="shrink-0 opacity-70" />
                </div>
              ) : null}

              {notice ? (
                <div className="mt-4">
                  <NoticeBanner notice={notice} />
                </div>
              ) : null}

              {closed ? (
                <div className="mt-4 space-y-3">
                  <p className="text-[11px] leading-5 text-ink-950/65">
                    Nothing was charged from this checkout. Pick fresh seats when you are ready.
                  </p>
                  <Link
                    to={`/events/${booking.event.id}/seats`}
                    className={buttonStyles({ variant: 'paper', size: 'lg', className: 'w-full' })}
                  >
                    Choose seats again
                    <ArrowUpRight size={14} />
                  </Link>
                  <Link
                    to="/bookings"
                    className={buttonStyles({
                      variant: 'paperOutline',
                      size: 'md',
                      className: 'w-full',
                    })}
                  >
                    My bookings
                  </Link>
                </div>
              ) : checkout?.mode === 'mock' ? (
                <div className="mt-4 space-y-3">
                  <div className="border border-dashed border-ink-950/25 px-3 py-3">
                    <p className="inline-flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.16em] text-ink-950/55">
                      <FlaskConical size={12} />
                      Local mock gateway
                    </p>
                    <p className="mt-1.5 text-[10px] leading-4 text-ink-950/55">
                      No Razorpay keys are configured. Use the test controls below to exercise the
                      real verification and booking pipeline.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="paper"
                    size="lg"
                    className="w-full"
                    onClick={() => void handleMockPayment('success')}
                    disabled={isPaying}
                  >
                    <CreditCard size={14} />
                    {isPaying ? 'Verifying payment…' : 'Pay with mock success'}
                  </Button>
                  <Button
                    type="button"
                    variant="paperOutline"
                    size="md"
                    className="w-full"
                    onClick={() => void handleMockPayment('failure')}
                    disabled={isPaying}
                  >
                    Simulate failed payment
                  </Button>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <Button
                    type="button"
                    variant="paper"
                    size="lg"
                    className="w-full"
                    onClick={() => checkout && void handleRazorpay(checkout)}
                    disabled={isPaying}
                  >
                    <CreditCard size={14} />
                    {isPaying ? 'Opening Razorpay…' : 'Pay with Razorpay'}
                  </Button>
                  <p className="text-center font-mono text-[8px] uppercase leading-4 tracking-[0.1em] text-ink-950/45">
                    Standard Checkout · razorpay test keys
                  </p>
                </div>
              )}

              <div className="mt-5 flex items-start gap-2 border-t border-dashed border-ink-950/20 pt-4">
                <ShieldCheck size={14} className="mt-0.5 shrink-0 text-ink-950/45" />
                <p className="font-mono text-[8px] uppercase leading-4 tracking-[0.1em] text-ink-950/50">
                  Prices come from the server. A frontend amount or success callback is never
                  trusted.
                </p>
              </div>
            </div>

            {!closed && booking.status === 'PENDING_PAYMENT' ? (
              <p className="mt-3 px-1 font-mono text-[8px] uppercase leading-4 tracking-[0.12em] text-ivory-400/60">
                Unpaid holds expire automatically · Tickets are issued only after verified capture
              </p>
            ) : null}
          </aside>
        </div>
      )}
    </div>
  );
}
