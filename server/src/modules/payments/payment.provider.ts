import { randomUUID } from 'node:crypto';
import { env, paymentProviderMode, type PaymentProviderMode } from '../../config/env';
import { notFound, serviceUnavailable } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { redis } from '../../lib/redis';
import { hmacSha256Hex, signaturesMatch } from './payment.crypto';

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';
const MOCK_PAYMENT_TTL_SECONDS = 900;
const MOCK_REFUND_TTL_SECONDS = 86_400;

export type ProviderOrder = {
  id: string;
  amountMinor: number;
  currency: string;
};

export type ProviderPayment = {
  id: string;
  orderId: string;
  amountMinor: number;
  currency: string;
  status: 'created' | 'authorized' | 'captured' | 'failed';
  method: string | null;
};

export type ProviderRefundStatus = 'pending' | 'processed' | 'failed';

export type ProviderRefund = {
  id: string;
  paymentId: string;
  amountMinor: number;
  currency: string;
  status: ProviderRefundStatus;
};

type RazorpayOrderResponse = {
  id?: unknown;
  amount?: unknown;
  currency?: unknown;
  status?: unknown;
};

type RazorpayPaymentResponse = {
  id?: unknown;
  order_id?: unknown;
  amount?: unknown;
  currency?: unknown;
  status?: unknown;
  method?: unknown;
};

type RazorpayRefundResponse = {
  id?: unknown;
  payment_id?: unknown;
  amount?: unknown;
  currency?: unknown;
  status?: unknown;
};

export function getPaymentMode(): PaymentProviderMode {
  return paymentProviderMode;
}

export function getRazorpayKeyId(): string | null {
  return paymentProviderMode === 'razorpay' ? (env.RAZORPAY_KEY_ID ?? null) : null;
}

export function getWebhookSecret(): string | null {
  return env.RAZORPAY_WEBHOOK_SECRET || null;
}

export function mockPaymentKey(paymentId: string): string {
  return `mock:payment:${paymentId}`;
}

export function mockRefundKey(refundId: string): string {
  return `mock:refund:${refundId}`;
}

function razorpayAuthorization(): string {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw serviceUnavailable('Razorpay is not configured');
  }

  return `Basic ${Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString(
    'base64',
  )}`;
}

async function razorpayRequest(path: string, init: RequestInit = {}): Promise<unknown> {
  let response: Response;

  try {
    response = await fetch(`${RAZORPAY_API_BASE}${path}`, {
      ...init,
      headers: {
        Authorization: razorpayAuthorization(),
        'Content-Type': 'application/json',
        ...init.headers,
      },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    logger.warn({ error, path }, 'Razorpay request failed');
    throw serviceUnavailable('The payment gateway is temporarily unavailable');
  }

  if (!response.ok) {
    logger.warn({ status: response.status, path }, 'Razorpay returned an error');
    throw serviceUnavailable('The payment gateway is temporarily unavailable');
  }

  try {
    return (await response.json()) as unknown;
  } catch (error) {
    logger.warn({ error, path }, 'Razorpay returned invalid JSON');
    throw serviceUnavailable('The payment gateway is temporarily unavailable');
  }
}

export async function createProviderOrder(input: {
  bookingId: string;
  reference: string;
  amountMinor: number;
  currency: string;
}): Promise<ProviderOrder> {
  if (paymentProviderMode === 'mock') {
    return {
      id: `order_mock_${input.bookingId.replaceAll('-', '').slice(0, 24)}`,
      amountMinor: input.amountMinor,
      currency: input.currency,
    };
  }

  const payload = (await razorpayRequest('/orders', {
    method: 'POST',
    body: JSON.stringify({
      amount: input.amountMinor,
      currency: input.currency,
      receipt: input.reference,
      notes: { bookingId: input.bookingId, environment: 'test' },
    }),
  })) as RazorpayOrderResponse;

  if (
    typeof payload.id !== 'string' ||
    typeof payload.amount !== 'number' ||
    typeof payload.currency !== 'string'
  ) {
    throw serviceUnavailable('The payment gateway returned an invalid order');
  }

  return {
    id: payload.id,
    amountMinor: payload.amount,
    currency: payload.currency,
  };
}

/**
 * The signature secret is never sent to the browser. Mock mode uses a separate
 * local secret so real Razorpay credentials stay isolated.
 */
function checkoutSignatureSecret(): string {
  return paymentProviderMode === 'razorpay'
    ? env.RAZORPAY_KEY_SECRET!
    : env.MOCK_PAYMENT_SECRET;
}

export function signProviderPayment(orderId: string, paymentId: string): string {
  return hmacSha256Hex(checkoutSignatureSecret(), `${orderId}|${paymentId}`);
}

export function verifyProviderSignature(
  orderId: string,
  paymentId: string,
  signature: string,
): boolean {
  return signaturesMatch(signProviderPayment(orderId, paymentId), signature);
}

export async function createMockCapturedPayment(input: {
  orderId: string;
  amountMinor: number;
  currency: string;
}): Promise<{ paymentId: string; signature: string }> {
  if (paymentProviderMode !== 'mock') {
    throw notFound('Mock payments are not enabled');
  }

  const paymentId = `pay_mock_${randomUUID().replaceAll('-', '').slice(0, 24)}`;
  const key = mockPaymentKey(paymentId);

  try {
    await redis
      .multi()
      .hset(key, {
        paymentId,
        orderId: input.orderId,
        amountMinor: String(input.amountMinor),
        currency: input.currency,
        status: 'captured',
        method: 'mock_test_card',
        createdAt: new Date().toISOString(),
      })
      .expire(key, MOCK_PAYMENT_TTL_SECONDS)
      .exec();
  } catch (error) {
    logger.warn({ error }, 'Could not create a mock payment');
    throw serviceUnavailable('The test payment gateway is temporarily unavailable');
  }

  return {
    paymentId,
    signature: signProviderPayment(input.orderId, paymentId),
  };
}

export async function fetchProviderPayment(paymentId: string): Promise<ProviderPayment> {
  if (paymentProviderMode === 'mock') {
    let row: Record<string, string>;

    try {
      row = await redis.hgetall(mockPaymentKey(paymentId));
    } catch (error) {
      logger.warn({ error, paymentId }, 'Could not read a mock payment');
      throw serviceUnavailable('The test payment gateway is temporarily unavailable');
    }

    if (!row || !row.paymentId) {
      throw notFound('Test payment not found or expired');
    }

    const status = row.status as ProviderPayment['status'];

    if (
      !['created', 'authorized', 'captured', 'failed'].includes(status) ||
      typeof row.orderId !== 'string' ||
      typeof row.currency !== 'string' ||
      !Number.isInteger(Number(row.amountMinor))
    ) {
      throw serviceUnavailable('The test payment gateway returned an invalid payment');
    }

    return {
      id: row.paymentId,
      orderId: row.orderId,
      amountMinor: Number(row.amountMinor),
      currency: row.currency,
      status,
      method: row.method ?? null,
    };
  }

  const payload = (await razorpayRequest(`/payments/${encodeURIComponent(paymentId)}`)) as
    | RazorpayPaymentResponse
    | undefined;

  if (
    !payload ||
    typeof payload.id !== 'string' ||
    typeof payload.order_id !== 'string' ||
    typeof payload.amount !== 'number' ||
    typeof payload.currency !== 'string' ||
    typeof payload.status !== 'string'
  ) {
    throw serviceUnavailable('The payment gateway returned an invalid payment');
  }

  const status = payload.status as ProviderPayment['status'];

  if (!['created', 'authorized', 'captured', 'failed'].includes(status)) {
    throw serviceUnavailable('The payment gateway returned an unsupported payment status');
  }

  return {
    id: payload.id,
    orderId: payload.order_id,
    amountMinor: payload.amount,
    currency: payload.currency,
    status,
    method: typeof payload.method === 'string' ? payload.method : null,
  };
}

function parseProviderRefund(payload: RazorpayRefundResponse | undefined): ProviderRefund {
  if (
    !payload ||
    typeof payload.id !== 'string' ||
    typeof payload.payment_id !== 'string' ||
    typeof payload.amount !== 'number' ||
    typeof payload.currency !== 'string' ||
    typeof payload.status !== 'string'
  ) {
    throw serviceUnavailable('The payment gateway returned an invalid refund');
  }

  const status = payload.status as ProviderRefundStatus;

  if (!['pending', 'processed', 'failed'].includes(status)) {
    throw serviceUnavailable('The payment gateway returned an unsupported refund status');
  }

  return {
    id: payload.id,
    paymentId: payload.payment_id,
    amountMinor: payload.amount,
    currency: payload.currency,
    status,
  };
}

/**
 * Refund creation is only ever triggered by an audited admin action. Mock mode
 * records a provider-side refund in Redis so the verification step exercises
 * the same "fetch the provider, then resolve" path as Razorpay.
 */
export async function createProviderRefund(input: {
  paymentId: string;
  amountMinor: number;
  currency: string;
  notes?: Record<string, string>;
}): Promise<ProviderRefund> {
  if (paymentProviderMode === 'mock') {
    const refundId = `rfnd_mock_${randomUUID().replaceAll('-', '').slice(0, 24)}`;
    const key = mockRefundKey(refundId);

    try {
      await redis
        .multi()
        .hset(key, {
          id: refundId,
          paymentId: input.paymentId,
          amountMinor: String(input.amountMinor),
          currency: input.currency,
          status: 'processed',
          createdAt: new Date().toISOString(),
        })
        .expire(key, MOCK_REFUND_TTL_SECONDS)
        .exec();
    } catch (error) {
      logger.warn({ error }, 'Could not create a mock refund');
      throw serviceUnavailable('The test payment gateway is temporarily unavailable');
    }

    return {
      id: refundId,
      paymentId: input.paymentId,
      amountMinor: input.amountMinor,
      currency: input.currency,
      status: 'processed',
    };
  }

  const payload = (await razorpayRequest(`/payments/${encodeURIComponent(input.paymentId)}/refund`, {
    method: 'POST',
    body: JSON.stringify({
      amount: input.amountMinor,
      speed: 'normal',
      notes: input.notes ?? {},
    }),
  })) as RazorpayRefundResponse;

  return parseProviderRefund(payload);
}

export async function fetchProviderRefund(refundId: string): Promise<ProviderRefund> {
  if (paymentProviderMode === 'mock') {
    let row: Record<string, string>;

    try {
      row = await redis.hgetall(mockRefundKey(refundId));
    } catch (error) {
      logger.warn({ error, refundId }, 'Could not read a mock refund');
      throw serviceUnavailable('The test payment gateway is temporarily unavailable');
    }

    if (!row || !row.id) {
      throw notFound('Test refund not found or expired');
    }

    const status = row.status as ProviderRefundStatus;

    if (
      !['pending', 'processed', 'failed'].includes(status) ||
      typeof row.paymentId !== 'string' ||
      typeof row.currency !== 'string' ||
      !Number.isInteger(Number(row.amountMinor))
    ) {
      throw serviceUnavailable('The test payment gateway returned an invalid refund');
    }

    return {
      id: row.id,
      paymentId: row.paymentId,
      amountMinor: Number(row.amountMinor),
      currency: row.currency,
      status,
    };
  }

  const payload = (await razorpayRequest(`/refunds/${encodeURIComponent(refundId)}`)) as
    | RazorpayRefundResponse
    | undefined;

  return parseProviderRefund(payload);
}
