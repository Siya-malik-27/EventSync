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

type HistoryEntry = {
  id: number;
  outcome: 'admitted' | 'valid' | 'already' | 'invalid';
  label: string;
  detail: string;
  at: Date;
};

const errorLabels: Record<string, string> = {
  TOKEN_REQUIRED: 'Entry code required',
  TICKET_REISSUED: 'Ticket reissued',
  TICKET_INVALID: 'Invalid ticket',
  TICKET_VOID: 'Ticket void',
  NETWORK_ERROR: 'Connection problem',
};

function timeLabel(date: Date): string {
  return date.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function TicketVerifyPage() {
  const { user } = useAuth();
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState<'check' | 'redeem' | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  function remember(entry: Omit<HistoryEntry, 'id'>) {
    setHistory((current) => [{ ...entry, id: Date.now() }, ...current].slice(0, 6));
  }

  async function run(redeem: boolean) {
    const trimmed = token.trim();

    if (trimmed.length < 20) {
      const checkedAt = new Date();
      setResult({
        response: null,
        error:
          'Paste the complete entry code from the ticket first. It is longer than the booking reference.',
        errorCode: 'TOKEN_REQUIRED',
        redeem,
        checkedAt,
      });
      remember({
        outcome: 'invalid',
        label: 'Entry code required',
        detail: 'No entry code pasted',
        at: checkedAt,
      });
      return;
    }

    setBusy(redeem ? 'redeem' : 'check');

    try {
      const response = await verifyTicket({ token: trimmed, redeem });
      const checkedAt = new Date();
      setResult({ response, error: null, errorCode: null, redeem, checkedAt });
      remember({
        outcome: response.redeemedNow ? 'admitted' : response.alreadyRedeemed ? 'already' : 'valid',
        label: response.redeemedNow
          ? 'Admitted'
          : response.alreadyRedeemed
            ? 'Already redeemed'
            : 'Valid, not redeemed',
        detail: `${response.event.title} · ${response.ticket.seat.sectionName} ${response.ticket.seat.rowLabel}${response.ticket.seat.seatNumber}`,
        at: checkedAt,
      });
    } catch (cause) {
      const checkedAt = new Date();
      const code = cause instanceof ApiError ? cause.code : 'NETWORK_ERROR';
      setResult({
        response: null,
        error:
          cause instanceof ApiError
            ? cause.message
            : 'The verification request failed. Check the connection before admitting anyone.',
        errorCode: code,
        redeem,
        checkedAt,
      });
      remember({
        outcome: 'invalid',
        label: 'Not valid',
        detail: 'Could not verify this code',
        at: checkedAt,
      });
    } finally {
      setBusy(null);
    }
  }

  const response = result?.response ?? null;
  const alreadyRedeemed = response?.alreadyRedeemed ?? false;
  const admitted = Boolean(response?.redeemedNow);
  const tone = !response ? 'invalid' : alreadyRedeemed ? 'warning' : admitted ? 'success' : 'valid';

  return (
    <OrganizerLayout
      eyebrow="Door desk · ticket verification"
      backTo={user?.role === 'ADMIN' ? '/admin' : '/organizer'}
      backLabel={user?.role === 'ADMIN' ? 'Admin desk' : 'Organizer desk'}
      title="Check the door. Once."
      description="Paste the entry code from a ticket. Check it first, then redeem. Each ticket can only be redeemed once."
      actions={
        <Link
          to={user?.role === 'ADMIN' ? '/admin' : '/organizer/events'}
          className={buttonStyles({ variant: 'secondary', size: 'sm' })}
        >
          {user?.role === 'ADMIN' ? 'Admin desk' : 'Organizer events'}
          <ArrowUpRight size={13} />
        </Link>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
          <div className="flex items-start justify-between gap-4 border-b border-line pb-5">
            <div>
              <p className="text-[11px] font-medium text-ink-500">Manual check-in</p>
              <h2 className="mt-1 font-display text-[24px] font-extrabold tracking-[-0.035em] text-ink-950">
                Paste the entry code
              </h2>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-wash-soft text-action-hover">
              <ScanLine size={19} />
            </span>
          </div>

          <label
            htmlFor="ticket-token"
            className="mt-5 block text-[12px] font-semibold text-ink-700"
          >
            QR entry code
          </label>
          <textarea
            id="ticket-token"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            rows={5}
            spellCheck={false}
            autoComplete="off"
            placeholder="Paste the entry code from the ticket"
            className="mt-2 w-full resize-y rounded-xl border border-line-strong bg-surface px-4 py-3 text-[12px] leading-5 text-ink-950 outline-none transition placeholder:text-ink-300 hover:border-ink-300 focus:border-accent-strong focus:ring-2 focus:ring-accent-strong/15"
          />
          <p className="mt-2 text-[10px] leading-5 text-ink-400">
            The code is issued only after payment is confirmed. It contains no personal data, and
            altered or outdated codes are rejected.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => void run(false)}
              disabled={busy !== null}
            >
              <ShieldAlert size={14} />
              {busy === 'check' ? 'Checking…' : 'Check only'}
            </Button>
            <Button type="button" size="md" onClick={() => void run(true)} disabled={busy !== null}>
              <CheckCircle2 size={14} />
              {busy === 'redeem' ? 'Redeeming…' : 'Check & redeem'}
            </Button>
            <button
              type="button"
              onClick={() => {
                setToken('');
                setResult(null);
              }}
              className="ml-1 text-[11px] font-medium text-ink-400 transition-colors hover:text-ink-800"
            >
              Clear
            </button>
          </div>

          <div className="mt-6 rounded-xl bg-surface-soft px-4 py-4">
            <p className="text-[11px] font-semibold text-ink-700">Where to find the code</p>
            <p className="mt-1.5 text-[11px] leading-5 text-ink-500">
              The guest opens their ticket in EventSync and shows the QR. Scan it with any QR
              reader, or copy the entry code from the ticket page, then paste it here. A screenshot
              works; each code can still be redeemed only once.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {!result ? (
            <div className="rounded-2xl border border-dashed border-line-strong bg-surface px-5 py-10 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-surface-soft text-ink-400">
                <Ticket size={22} />
              </span>
              <p className="mt-3 font-display text-[20px] font-bold tracking-[-0.03em] text-ink-950">
                No ticket checked yet.
              </p>
              <p className="mx-auto mt-1.5 max-w-xs text-[11px] leading-5 text-ink-400">
                Paste an entry code and check it first. Nothing is redeemed until you press “Check
                &amp; redeem”.
              </p>
            </div>
          ) : response ? (
            <div
              className={cn(
                'rounded-2xl border p-5 sm:p-6',
                tone === 'success'
                  ? 'border-success-600/25 bg-success-100'
                  : tone === 'valid'
                    ? 'border-accent-strong/25 bg-accent-wash-soft'
                    : 'border-amber-500/30 bg-amber-100',
              )}
            >
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
                    tone === 'success'
                      ? 'bg-success-600 text-on-action'
                      : tone === 'valid'
                        ? 'bg-action text-on-action'
                        : 'bg-amber-500 text-night',
                  )}
                >
                  {tone === 'success' || tone === 'valid' ? (
                    <CheckCircle2 size={20} />
                  ) : (
                    <AlertTriangle size={20} />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold text-ink-500">
                    {admitted
                      ? 'Admitted now'
                      : alreadyRedeemed
                        ? 'Already redeemed'
                        : 'Valid · not redeemed'}
                  </p>
                  <h2 className="mt-0.5 font-display text-[24px] font-extrabold leading-tight tracking-[-0.035em] text-ink-950">
                    {admitted
                      ? 'Come in.'
                      : alreadyRedeemed
                        ? 'Do not admit again.'
                        : 'Ready to admit.'}
                  </h2>
                  <p className="mt-1.5 text-[11px] leading-5 text-ink-600">{response.message}</p>
                </div>
              </div>

              <dl className="mt-4 space-y-2.5 border-t border-ink-950/10 pt-4 text-[11px]">
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-ink-500">Event</dt>
                  <dd className="text-right font-medium text-ink-900">{response.event.title}</dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-ink-500">When</dt>
                  <dd className="text-right text-ink-900">
                    {formatEventDateLong(response.event.startsAt, response.event.timezone)}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-ink-500">Seat</dt>
                  <dd className="text-right font-medium text-ink-900">
                    {response.ticket.seat.sectionName} · Row {response.ticket.seat.rowLabel} · Seat{' '}
                    {response.ticket.seat.seatNumber}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-ink-500">Ticket</dt>
                  <dd className="tabular text-right text-ink-900">
                    {response.ticket.id.slice(0, 8)} · QR v{response.ticket.qrVersion}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-ink-500">Status</dt>
                  <dd className="text-right font-semibold text-ink-900">
                    {response.ticket.status}
                  </dd>
                </div>
                {response.ticket.redeemedAt ? (
                  <div className="flex items-start justify-between gap-3">
                    <dt className="shrink-0 text-ink-500">Redeemed at</dt>
                    <dd className="text-right text-ink-900">
                      {new Date(response.ticket.redeemedAt).toLocaleString('en-IN')}
                    </dd>
                  </div>
                ) : null}
              </dl>

              <p className="mt-4 text-[9px] text-ink-400">
                Checked {timeLabel(result.checkedAt)} ·{' '}
                {result.redeem ? 'Redeem request' : 'Inspection only'}
              </p>

              {!admitted && !alreadyRedeemed ? (
                <Button
                  type="button"
                  size="md"
                  className="mt-3 w-full"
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
              className="rounded-2xl border border-danger-500/25 bg-danger-100 p-5 sm:p-6"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-danger-500 text-on-action">
                  <AlertTriangle size={20} />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold text-danger-600">
                    {result.errorCode
                      ? (errorLabels[result.errorCode] ?? 'Not valid')
                      : 'Not valid'}
                  </p>
                  <h2 className="mt-0.5 font-display text-[24px] font-extrabold leading-tight tracking-[-0.035em] text-ink-950">
                    Do not admit.
                  </h2>
                  <p className="mt-1.5 text-[11px] leading-5 text-ink-700">{result.error}</p>
                  <p className="mt-3 text-[9px] text-ink-400">
                    Checked {timeLabel(result.checkedAt)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {history.length > 0 ? (
            <div className="rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)]">
              <div className="border-b border-line px-4 py-3">
                <p className="text-[11px] font-semibold text-ink-900">This session</p>
                <p className="mt-0.5 text-[10px] text-ink-400">Latest checks on this device</p>
              </div>
              <ul className="divide-y divide-line">
                {history.map((entry) => (
                  <li key={entry.id} className="flex items-center gap-3 px-4 py-2.5">
                    <span
                      className={cn(
                        'h-1.5 w-1.5 shrink-0 rounded-full',
                        entry.outcome === 'admitted'
                          ? 'bg-success-600'
                          : entry.outcome === 'valid'
                            ? 'bg-accent-strong'
                            : entry.outcome === 'already'
                              ? 'bg-amber-500'
                              : 'bg-danger-500',
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[10px] font-medium text-ink-800">{entry.label}</p>
                      <p className="truncate text-[9px] text-ink-400">{entry.detail}</p>
                    </div>
                    <span className="tabular shrink-0 text-[9px] text-ink-400">
                      {timeLabel(entry.at)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="rounded-2xl bg-night px-5 py-4 text-white">
            <p className="text-[11px] font-semibold">One-time redemption</p>
            <p className="mt-1.5 text-[10px] leading-5 text-white/55">
              The first successful scan redeems the ticket. Every later scan shows “already
              redeemed” and does not admit anyone again.
            </p>
          </div>
        </div>
      </div>
    </OrganizerLayout>
  );
}
