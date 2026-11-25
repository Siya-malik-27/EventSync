import { env } from '../../config/env';
import { hmacSha256Hex, signaturesMatch } from '../payments/payment.crypto';

type TicketTokenPayload = {
  v: 1;
  t: string;
  q: number;
};

const TOKEN_PREFIX = 'v1';

export function signTicketToken(ticketId: string, qrVersion: number): string {
  const payload: TicketTokenPayload = { v: 1, t: ticketId, q: qrVersion };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const unsigned = `${TOKEN_PREFIX}.${encoded}`;
  const signature = hmacSha256Hex(env.QR_SIGNING_SECRET, unsigned);

  return `${unsigned}.${signature}`;
}

export function verifyTicketToken(token: string): { ticketId: string; qrVersion: number } | null {
  const parts = token.split('.');

  if (parts.length !== 3 || parts[0] !== TOKEN_PREFIX) return null;

  const [, encoded, signature] = parts;
  const unsigned = `${TOKEN_PREFIX}.${encoded}`;
  const expected = hmacSha256Hex(env.QR_SIGNING_SECRET, unsigned);

  if (!signaturesMatch(expected, signature)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as Partial<TicketTokenPayload>;

    if (
      payload.v !== 1 ||
      typeof payload.t !== 'string' ||
      !/^[0-9a-f-]{36}$/i.test(payload.t) ||
      !Number.isInteger(payload.q) ||
      (payload.q as number) < 1
    ) {
      return null;
    }

    return { ticketId: payload.t, qrVersion: payload.q as number };
  } catch {
    return null;
  }
}
