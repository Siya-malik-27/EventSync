import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ScanLine,
  ShieldAlert,
  Ticket,
} from 'lucide-react';
import type { TicketVerifyResponse } from '@eventsync/shared';
import { Button } from '../components/ui/Button';
import { buttonStyles } from '../components/ui/button-styles';
import { useAuth } from '../features/auth/useAuth';
import { OrganizerLayout } from '../features/events/OrganizerLayout';
import { formatEventDateLong } from '../features/events/event-format';
import { verifyTicket } from '../features/tickets/ticket-api';
import { ApiError } from '../lib/api';
import { cn } from '../lib/cn';

type CheckResult = {
  response: TicketVerifyResponse | null;
  error: string | null;
  errorCode: string | null;
  redeem: boolean;
  checkedAt: Date;
};

export function TicketVerifyPage() {
  const { user } = useAuth();
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState<'check' | 'redeem' | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);

  async function run(redeem: boolean) {
    const trimmed = token.trim();

    if (trimmed.length < 20) {
      setResult({
        response: null,
        error: 'Paste the full QR token first. It is much longer than the short code shown on the ticket.',
        errorCode: 'TOKEN_REQUIRED',
        redeem,
        checkedAt: new Date(),
      });
      return;
    }

    setBusy(redeem ? 'redeem' : 'check');

    try {
      const response = await verifyTicket({ token: trimmed, redeem });
      setResult({ response, error: null, errorCode: null, redeem, checkedAt: new Date() });
    } catch (cause) {
      setResult({
        response: null,
        error:
          cause instanceof ApiError
            ? cause.message
            : 'The verification request failed. Check the connection before admitting anyone.',
        errorCode: cause instanceof ApiError ? cause.code : 'NETWORK_ERROR',
        redeem,
        checkedAt: new Date(),
      });
    } finally {
      setBusy(null);
    }
  }

  const response = result?.response ?? null;
  const alreadyRedeemed = response?.alreadyRedeemed ?? false;
  const admitted = Boolean(response?.redeemedNow);
  const tone = !response
    ? 'invalid'
    : alreadyRedeemed
      ? 'warning'
      : admitted
        ? 'success'
        : 'valid';

  return (
    <OrganizerLayout
      eyebrow="Door desk · ticket verification"
      backTo={user?.role === 'ADMIN' ? '/admin' : '/organizer'}
      backLabel={user?.role === 'ADMIN' ? 'Admin desk' : 'Organizer desk'}
      title={
        <>
          Check the door.
          <br />
          <span className="italic text-coral-600">Once.</span>
        </>
      }
      description="Paste the signed QR token from a ticket. Check first, then redeem. Redemption is atomic and idempotent, so a double scan can never create a second entry."
      actions={
        <Link
          to={user?.role === 'ADMIN' ? '/admin' : '/organizer/events'}
          className={buttonStyles({ variant: 'paperOutline', size: 'sm' })}
        >
          {user?.role === 'ADMIN' ? 'Admin desk' : 'Organizer events'}
          <ArrowUpRight size={13} />
        </Link>
      }
    >
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="border border-ink-950/10 bg-ivory-100 p-6 text-ink-950 sm:p-8">
          <div className="flex items-center justify-between gap-4 border-b border-dashed border-ink-950/20 pb-5">
            <div>
              <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-ink-950/50">
                Manual check-in
              </p>
              <h2 className="mt-1 font-display text-3xl leading-none tracking-[-0.03em]">
                Paste the entry code
              </h2>
            </div>
            <ScanLine size={24} className="shrink-0 text-ink-950/35" />
          </div>

          <label
            htmlFor="ticket-token"
            className="mt-6 block font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/50"
          >
            Signed QR token
          </label>
          <textarea
            id="ticket-token"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            rows={5}
            spellCheck={false}
            autoComplete="off"
            placeholder="es1.…"
            className="mt-2 w-full resize-y border border-ink-950/20 bg-white/60 px-4 py-3 font-mono text-[10px] leading-5 text-ink-950 outline-none transition-colors placeholder:text-ink-950/30 focus:border-coral-500"
          />
          <p className="mt-2 text-[10px] leading-4 text-ink-950/50">
            The token is issued only after payment is verified. It is opaque, signed, and carries
            no personal data. Old or altered tokens are rejected by the server.
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <Button
              type="button"
              variant="paper"
              size="md"
              onClick={() => void run(false)}
              disabled={busy !== null}
            >
              <ShieldAlert size={14} />
              {busy === 'check' ? 'Checking…' : 'Check only'}
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => void run(true)}
              disabled={busy !== null}
            >
              <CheckCircle2 size={14} />
              {busy === 'redeem' ? 'Redeeming…' : 'Check & redeem'}
            </Button>
            <button
              type="button"
              onClick={() => {
                setToken('');
                setResult(null);
              }}
              className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-950/45 transition-colors hover:text-coral-600"
            >
              Clear
            </button>
          </div>

          <div className="mt-7 border-t border-dashed border-ink-950/20 pt-5">
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45">
              How to pull the token
            </p>
            <p className="mt-2 text-[11px] leading-5 text-ink-950/60">
              The customer opens their ticket in EventSync and shows the QR. Scan it with any QR
              reader, or copy the entry code from the ticket page, then paste it here. A screenshot
              works; the server still enforces a single redemption.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {!result ? (
            <div className="border border-dashed border-ink-950/20 bg-paper-100 px-5 py-10 text-center">
              <Ticket size={26} className="mx-auto text-ink-950/30" />
              <p className="mt-3 font-display text-2xl tracking-[-0.02em] text-ink-950">
                No ticket checked yet.
              </p>
              <p className="mx-auto mt-1 max-w-xs text-[11px] leading-5 text-ink-950/50">
                Paste a token and check it first. Nothing is redeemed until you press “Check &
                redeem”.
              </p>
            </div>
          ) : response ? (
            <div
              className={cn(
                'border p-6',
                tone === 'success'
                  ? 'border-emerald-700/30 bg-emerald-700/10'
                  : tone === 'valid'
                    ? 'border-coral-600/40 bg-coral-500/10'
                    : 'border-amber-600/40 bg-amber-500/15',
              )}
            >
              <div className="flex items-start gap-3">
                {tone === 'success' ? (
                  <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-emerald-700" />
                ) : (
                  <AlertTriangle size={22} className="mt-0.5 shrink-0 text-amber-700" />
                )}
                <div>
                  <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/55">
                    {admitted
                      ? 'Admitted now'
                      : alreadyRedeemed
                        ? 'Already redeemed'
                        : 'Valid · not redeemed'}
                  </p>
                  <h2 className="mt-1 font-display text-3xl leading-none tracking-[-0.03em] text-ink-950">
                    {admitted
                      ? 'Come in.'
                      : alreadyRedeemed
                        ? 'Do not admit again.'
                        : 'Ready to admit.'}
                  </h2>
                  <p className="mt-2 text-[11px] leading-5 text-ink-950/65">{response.message}</p>
                </div>
              </div>

              <dl className="mt-5 space-y-2.5 border-t border-ink-950/15 pt-4 text-[11px]">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-950/50">Event</dt>
                  <dd className="text-right font-medium text-ink-950">{response.event.title}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-950/50">When</dt>
                  <dd className="text-right font-mono text-[10px] text-ink-950">
                    {formatEventDateLong(response.event.startsAt, response.event.timezone)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-950/50">Seat</dt>
                  <dd className="text-right font-mono text-[10px] text-ink-950">
                    {response.ticket.seat.sectionName} · Row {response.ticket.seat.rowLabel} · Seat{' '}
                    {response.ticket.seat.seatNumber}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-950/50">Ticket</dt>
                  <dd className="text-right font-mono text-[10px] text-ink-950">
                    {response.ticket.id.slice(0, 8)} · QR v{response.ticket.qrVersion}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-950/50">Status</dt>
                  <dd className="text-right font-mono text-[10px] font-semibold text-ink-950">
                    {response.ticket.status}
                  </dd>
                </div>
                {response.ticket.redeemedAt ? (
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-ink-950/50">Redeemed at</dt>
                    <dd className="text-right font-mono text-[10px] text-ink-950">
                      {new Date(response.ticket.redeemedAt).toLocaleString('en-IN')}
                    </dd>
                  </div>
                ) : null}
              </dl>

              <p className="mt-4 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/40">
                Checked{' '}
                {result.checkedAt.toLocaleTimeString('en-IN', {
                  hour: 'numeric',
                  minute: '2-digit',
                  second: '2-digit',
                })}{' '}
                · {result.redeem ? 'Redeem request' : 'Inspection only'}
              </p>

              {!admitted && !alreadyRedeemed ? (
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  className="mt-4 w-full"
                  onClick={() => void run(true)}
                  disabled={busy !== null}
                >
                  <CheckCircle2 size={14} />
                  {busy === 'redeem' ? 'Redeeming…' : 'Redeem this ticket'}
                </Button>
              ) : null}
            </div>
          ) : (
            <div
              role="alert"
              className="border border-danger-400/60 bg-danger-400/10 p-6"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle size={22} className="mt-0.5 shrink-0 text-danger-400" />
                <div>
                  <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-danger-400">
                    {result.errorCode ?? 'Not valid'}
                  </p>
                  <h2 className="mt-1 font-display text-3xl leading-none tracking-[-0.03em] text-ink-950">
                    Do not admit.
                  </h2>
                  <p className="mt-2 text-[11px] leading-5 text-ink-950/70">{result.error}</p>
                  <p className="mt-3 font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/45">
                    Checked{' '}
                    {result.checkedAt.toLocaleTimeString('en-IN', {
                      hour: 'numeric',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="border border-ink-950/15 px-4 py-4">
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-950/45">
              One-time redemption
            </p>
            <p className="mt-2 text-[10px] leading-5 text-ink-950/55">
              The first successful redeem marks the ticket REDEEMED in PostgreSQL under a row lock.
              Every later scan returns “already redeemed” without creating another entry.
            </p>
          </div>
        </div>
      </div>
    </OrganizerLayout>
  );
}
