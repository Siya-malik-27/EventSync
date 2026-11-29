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
import { getBooking, verifyPayment } from '../features/bookings/booking-api';
import { formatCountdown, secondsRemaining } from '../features/bookings/booking-format';
import { formatEventDateLong, formatMoney } from '../features/events/event-format';
import { loadRazorpayCheckout } from '../features/payments/razorpay';
import { ApiError } from '../lib/api';
import { cn } from '../lib/cn';

type Notice = { tone: 'info' | 'warning' | 'error'; message: string };

function CheckoutSkeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-5 py-14 sm:px-8">
      <div className="h-3 w-32 rounded bg-surface-soft" />
      <div className="mt-5 h-12 w-2/3 rounded bg-surface-soft" />
      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="h-80 rounded-2xl bg-surface-soft" />
        <div className="h-96 rounded-2xl bg-surface-soft" />
      </div>
    </div>
  );
}

function NoticeBanner({ notice }: { notice: Notice }) {
  const styles = {
    info: 'rounded-xl border border-line bg-surface text-ink-700',
    warning: 'rounded-xl border border-amber-500/25 bg-amber-100 text-amber-600',
    error: 'rounded-xl border border-danger-500/25 bg-danger-100 text-danger-600',
  } as const;

  return (
    <div
      role={notice.tone === 'error' ? 'alert' : 'status'}
      className={cn('px-4 py-3', styles[notice.tone])}
    >
      <p className="text-[10px] font-semibold opacity-70">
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
    <div className="mx-auto max-w-4xl px-5 py-12 sm:px-8 sm:py-16">
      <div className="relative overflow-hidden rounded-3xl border border-line bg-surface p-7 shadow-[var(--shadow-float)] sm:p-10">
        <div
          className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-glow-soft/60 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-success-100 text-success-700">
            <Check size={24} strokeWidth={3} />
          </span>
          <p className="mt-5 text-[11px] font-semibold text-success-700">
            {fresh ? 'Payment confirmed · booking confirmed' : 'Booking already confirmed'}
          </p>
          <h1 className="mt-2 font-display text-[clamp(2.3rem,5vw,3.8rem)] font-extrabold leading-[0.98] tracking-[-0.05em] text-ink-950">
            You&apos;re in.
            <br />
            The seats are yours.
          </h1>
          <p className="mt-4 max-w-xl text-[13px] leading-6 text-ink-600">
            {booking.ticketCount} QR {booking.ticketCount === 1 ? 'ticket has' : 'tickets have'}{' '}
            been issued for {booking.event.title}. They stay available in your bookings, and each
            one can be redeemed only once at the door.
          </p>

          <div className="mt-6 grid gap-2 rounded-2xl border border-line bg-canvas p-2 sm:grid-cols-3">
            <div className="rounded-xl bg-surface px-4 py-3">
              <p className="text-[10px] font-medium text-ink-400">Reference</p>
              <p className="mt-1 text-[12px] font-semibold text-ink-900">{booking.reference}</p>
            </div>
            <div className="rounded-xl bg-surface px-4 py-3">
              <p className="text-[10px] font-medium text-ink-400">Seats</p>
              <p className="mt-1 truncate text-[12px] font-semibold text-ink-900">
                {booking.seatCount} ·{' '}
                {booking.seats.map((seat) => `${seat.rowLabel}-${seat.seatNumber}`).join(', ')}
              </p>
            </div>
            <div className="rounded-xl bg-surface px-4 py-3">
              <p className="text-[10px] font-medium text-ink-400">Total paid</p>
              <p className="tabular mt-1 font-display text-[20px] font-extrabold leading-none text-ink-950">
                {formatMoney(booking.amountMinor, booking.currency)}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-2.5">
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
            <Link to="/bookings" className={buttonStyles({ variant: 'ghost', size: 'md' })}>
              All bookings
            </Link>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-4 text-[10px] text-ink-500">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays size={12} className="text-accent-strong" />
              {formatEventDateLong(booking.event.startsAt, booking.event.timezone)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={12} className="text-accent-strong" />
              {booking.event.venueName}, {booking.event.city}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FlaskConical size={12} className="text-accent-strong" />
              Test payment · no real charge
            </span>
          </div>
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
          'We received your payment but could not confirm it automatically. The booking is under review and no tickets were issued.',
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
    if (!import.meta.env.DEV || !booking || isPaying) return;

    setIsPaying(true);
    setNotice(null);

    try {
      const { completeMockPayment } = await import('../features/bookings/mock-payment-api');
      const mock = await completeMockPayment(booking.id, outcome);

      if (mock.result === 'failed') {
        setNotice({
          tone: 'error',
          message:
            'The test payment was declined. No tickets were issued and your seats are still held — try again or simulate a successful payment.',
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
            : 'We could not confirm the payment. Nothing was confirmed; check your bookings before retrying.',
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
        message: 'Online payments are not configured yet. Your seats are still held.',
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
            'The payment window could not load. Check your connection and try again. Your seats are still held.',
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
        theme: { color: '#17150f' },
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
                    : 'We could not confirm this payment. Check your bookings before paying again.',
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
                'Payment was closed. Your seats are still held until the timer ends; you can retry before then.',
            });
          },
        },
      });

      instance.on('payment.failed', () => {
        setIsPaying(false);
        setNotice({
          tone: 'error',
          message:
            'The payment did not go through. No tickets were issued. You can retry while the hold lasts.',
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
            : 'Could not open the payment window. Your seats are still held.',
      });
    }
  }

  if (loading) return <CheckoutSkeleton />;

  if (!bookingId || notFoundState) {
    return (
      <div className="mx-auto flex min-h-[70svh] max-w-3xl flex-col justify-center px-5 py-20 sm:px-8">
        <p className="eyebrow">Checkout</p>
        <h1 className="mt-3 font-display text-[42px] font-extrabold leading-[1] tracking-[-0.045em] text-ink-950 sm:text-[54px]">
          This checkout is closed.
        </h1>
        <p className="mt-4 max-w-lg text-[13px] leading-6 text-ink-600">
          The booking may have expired or it belongs to another account. Start again from the event
          and pick fresh seats.
        </p>
        <Link to="/events" className={`${buttonStyles({ size: 'md' })} mt-7 self-start`}>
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
        <h1 className="mt-3 font-display text-[38px] font-extrabold leading-[1] tracking-[-0.045em] text-ink-950">
          We lost checkout for a second.
        </h1>
        <p className="mt-4 text-[13px] leading-6 text-danger-600">
          {loadError ?? 'Could not open this checkout.'}
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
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
  const modeLabel =
    checkout?.mode === 'razorpay'
      ? 'Razorpay test mode · No real charge'
      : import.meta.env.DEV
        ? 'Test gateway · No real charge'
        : 'Payments unavailable';

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/bookings/${booking.id}`}
          className="inline-flex items-center gap-2 text-[11px] font-medium text-ink-500 transition-colors hover:text-action-hover"
        >
          <ArrowLeft size={13} />
          Back to booking
        </Link>
        <span className="rounded-full border border-line bg-surface px-3 py-1.5 text-[10px] font-semibold text-ink-500">
          {modeLabel}
        </span>
      </div>

      <div className="mt-6 border-b border-line pb-7">
        <p className="eyebrow">Secure checkout</p>
        <h1 className="mt-2 font-display text-[clamp(2.2rem,4.6vw,3.7rem)] font-extrabold leading-[1] tracking-[-0.05em] text-ink-950">
          {closed ? 'This checkout has ended.' : 'One last step.'}
        </h1>
        <p className="mt-3 max-w-2xl text-[13px] leading-6 text-ink-600">
          {closed
            ? 'The payment window closed before payment was confirmed. The seats were released and no tickets were issued.'
            : 'Your seats are held while you pay. We confirm your payment before issuing tickets and releasing your seats.'}
        </p>
      </div>

      {reviewBooking ? (
        <div className="mt-7 rounded-2xl border border-danger-500/25 bg-danger-100 p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-danger-600" />
            <div>
              <p className="text-[10px] font-semibold text-danger-600">
                Payment received · review required
              </p>
              <h2 className="mt-2 font-display text-[26px] font-bold tracking-[-0.03em] text-ink-950">
                No tickets were issued.
              </h2>
              <p className="mt-2 max-w-xl text-[12px] leading-6 text-ink-700">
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
        <div className="mt-7 grid gap-7 lg:grid-cols-[minmax(0,1fr)_390px]">
          <div className="contents lg:block lg:space-y-4">
            <section className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] font-medium text-ink-400">
                    Order · {booking.reference}
                  </p>
                  <h2 className="mt-1.5 font-display text-[24px] font-extrabold leading-tight tracking-[-0.035em] text-ink-950">
                    {booking.event.title}
                  </h2>
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-ink-500">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays size={12} className="text-accent-strong" />
                      {formatEventDateLong(booking.event.startsAt, booking.event.timezone)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={12} className="text-accent-strong" />
                      {booking.event.venueName}, {booking.event.city}
                    </span>
                  </div>
                </div>
                <BookingStatusBadge status={booking.status} />
              </div>

              <ul className="mt-5 divide-y divide-line border-t border-line">
                {booking.seats.map((seat) => (
                  <li
                    key={seat.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-action text-[9px] font-bold text-on-action">
                        {seat.rowLabel}
                      </span>
                      <div>
                        <p className="text-[12px] font-semibold text-ink-900">
                          {seat.sectionName} · Seat {seat.seatNumber}
                        </p>
                        <p className="mt-0.5 text-[10px] text-ink-400">Price fixed at checkout</p>
                      </div>
                    </div>
                    <span className="tabular text-[12px] font-semibold text-ink-700">
                      {formatMoney(seat.priceMinor, seat.currency)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-3 flex items-end justify-between gap-4 border-t border-line pt-4">
                <div>
                  <p className="text-[10px] font-semibold text-ink-500">Order total</p>
                  <p className="mt-0.5 text-[10px] text-ink-400">No fees added</p>
                </div>
                <p className="tabular font-display text-[30px] font-extrabold leading-none tracking-[-0.04em] text-ink-950">
                  {formatMoney(booking.amountMinor, booking.currency)}
                </p>
              </div>
            </section>

            <section className="order-3 rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <p className="text-[11px] font-semibold text-ink-500">What happens when you pay</p>
              <ol className="mt-4 space-y-3">
                {[
                  'You complete payment with our payment partner.',
                  'We confirm the payment before issuing anything.',
                  'Your seats are assigned and your QR tickets are issued.',
                  'Your tickets are ready instantly in your EventSync account.',
                ].map((step, index) => (
                  <li key={step} className="grid grid-cols-[28px_1fr] gap-3">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent-wash-soft text-[9px] font-bold text-action-hover">
                      0{index + 1}
                    </span>
                    <span className="text-[11px] leading-5 text-ink-600">{step}</span>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <aside className="order-2 h-fit lg:sticky lg:top-24">
            <div className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
              <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
                <div>
                  <p className="text-[10px] font-semibold text-ink-500">Amount due</p>
                  <p className="tabular mt-1 font-display text-[34px] font-extrabold leading-none tracking-[-0.05em] text-ink-950">
                    {formatMoney(booking.amountMinor, booking.currency)}
                  </p>
                </div>
                <span className="rounded-full bg-volt px-2.5 py-1 text-[9px] font-bold text-night">
                  TEST
                </span>
              </div>

              {!closed ? (
                <div
                  role="timer"
                  aria-label={`Checkout expires in ${formatCountdown(remainingSeconds)}`}
                  className={cn(
                    'mt-4 flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-on-action',
                    urgent ? 'bg-danger-500' : 'bg-action',
                  )}
                >
                  <div>
                    <p className="text-[9px] font-medium text-on-action/65">Seats held for</p>
                    <p className="tabular mt-0.5 font-display text-[32px] font-extrabold leading-none tracking-[-0.04em]">
                      {formatCountdown(remainingSeconds)}
                    </p>
                  </div>
                  <LockKeyhole size={18} className="shrink-0 text-on-action/70" />
                </div>
              ) : null}

              {notice ? (
                <div className="mt-4">
                  <NoticeBanner notice={notice} />
                </div>
              ) : null}

              {closed ? (
                <div className="mt-4 space-y-3">
                  <p className="text-[11px] leading-5 text-ink-600">
                    Nothing was charged from this checkout. Pick fresh seats when you are ready.
                  </p>
                  <Link
                    to={`/events/${booking.event.id}/seats`}
                    className={buttonStyles({ size: 'lg', className: 'w-full' })}
                  >
                    Choose seats again
                    <ArrowUpRight size={14} />
                  </Link>
                  <Link
                    to="/bookings"
                    className={buttonStyles({
                      variant: 'secondary',
                      size: 'md',
                      className: 'w-full',
                    })}
                  >
                    My bookings
                  </Link>
                </div>
              ) : checkout?.mode === 'mock' && import.meta.env.DEV ? (
                <div className="mt-4 space-y-3">
                  <div className="rounded-xl border border-dashed border-line-strong bg-canvas px-3 py-3">
                    <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-ink-500">
                      <FlaskConical size={12} />
                      Test payment mode
                    </p>
                    <p className="mt-1.5 text-[10px] leading-4 text-ink-500">
                      No real payment will be taken. Choose an outcome below to continue through the
                      booking flow.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="lg"
                    className="w-full"
                    onClick={() => void handleMockPayment('success')}
                    disabled={isPaying}
                  >
                    <CreditCard size={15} />
                    {isPaying ? 'Confirming payment…' : 'Pay with test success'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    className="w-full"
                    onClick={() => void handleMockPayment('failure')}
                    disabled={isPaying}
                  >
                    Simulate failed payment
                  </Button>
                </div>
              ) : checkout?.mode === 'mock' ? (
                <div className="mt-4 space-y-3">
                  <div className="rounded-xl border border-dashed border-line-strong bg-canvas px-3 py-3">
                    <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-ink-500">
                      <CreditCard size={12} />
                      Online payment unavailable
                    </p>
                    <p className="mt-1.5 text-[10px] leading-4 text-ink-500">
                      Payments are not enabled on this site yet. Your seats stay held until the
                      timer ends, and nothing will be charged.
                    </p>
                  </div>
                  <Link
                    to={`/bookings/${booking.id}`}
                    className={buttonStyles({
                      variant: 'secondary',
                      size: 'md',
                      className: 'w-full',
                    })}
                  >
                    Back to booking
                  </Link>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <Button
                    type="button"
                    size="lg"
                    className="w-full"
                    onClick={() => checkout && void handleRazorpay(checkout)}
                    disabled={isPaying}
                  >
                    <CreditCard size={15} />
                    {isPaying ? 'Opening payment…' : 'Pay securely'}
                  </Button>
                  <p className="text-center text-[10px] leading-4 text-ink-400">
                    Secure checkout · Test payments only
                  </p>
                </div>
              )}

              <div className="mt-5 flex items-start gap-2 border-t border-line pt-4">
                <ShieldCheck size={14} className="mt-0.5 shrink-0 text-accent-strong" />
                <p className="text-[10px] leading-4 text-ink-500">
                  The amount above is final for this order. No extra fees are added at payment.
                </p>
              </div>
            </div>

            {!closed && booking.status === 'PENDING_PAYMENT' ? (
              <p className="mt-3 px-1 text-[10px] leading-4 text-ink-400">
                Unpaid holds expire automatically · Tickets are issued only after payment is
                confirmed
              </p>
            ) : null}
          </aside>
        </div>
      )}
    </div>
  );
}
