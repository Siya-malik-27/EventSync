import { createHash } from 'node:crypto';
import type { RequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { AppError, notFound, serviceUnavailable, unprocessable } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { prisma } from '../../lib/prisma';
import { hmacSha256Hex, signaturesMatch } from './payment.crypto';
import { getWebhookSecret } from './payment.provider';
import {
  confirmVerifiedPayment,
  markPaymentFailed,
  markPaymentReview,
} from './payment.service';

type WebhookPaymentEntity = {
  id?: unknown;
  order_id?: unknown;
  amount?: unknown;
  currency?: unknown;
  method?: unknown;
  status?: unknown;
};

type RazorpayWebhookPayload = {
  event?: unknown;
  payload?: {
    payment?: {
      entity?: WebhookPaymentEntity;
    };
  };
};

function invalidSignature(): AppError {
  return new AppError(400, 'INVALID_WEBHOOK_SIGNATURE', 'Webhook signature is invalid.');
}

function webhookEventId(header: unknown, rawBody: Buffer): string {
  if (typeof header === 'string' && header.trim().length > 0 && header.length <= 200) {
    return header.trim();
  }

  return `payload:${createHash('sha256').update(rawBody).digest('hex')}`;
}

async function claimWebhookEvent(input: {
  providerEventId: string;
  type: string;
  payloadHash: string;
}): Promise<{ id: string; duplicate: boolean }> {
  const existing = await prisma.webhookEvent.findUnique({
    where: { providerEventId: input.providerEventId },
  });

  if (existing) {
    if (existing.status === 'PROCESSED') {
      return { id: existing.id, duplicate: true };
    }

    const claimed = await prisma.webhookEvent.update({
      where: { id: existing.id },
      data: {
        status: 'RECEIVED',
        type: input.type,
        payloadHash: input.payloadHash,
        error: null,
        attempts: { increment: 1 },
      },
    });

    return { id: claimed.id, duplicate: false };
  }

  try {
    const created = await prisma.webhookEvent.create({
      data: {
        providerEventId: input.providerEventId,
        type: input.type,
        status: 'RECEIVED',
        payloadHash: input.payloadHash,
        attempts: 1,
      },
    });

    return { id: created.id, duplicate: false };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const raced = await prisma.webhookEvent.findUniqueOrThrow({
        where: { providerEventId: input.providerEventId },
      });

      return { id: raced.id, duplicate: raced.status === 'PROCESSED' };
    }

    throw error;
  }
}

function parsePaymentEntity(body: RazorpayWebhookPayload): {
  paymentId: string;
  orderId: string;
  amountMinor: number;
  currency: string;
  method: string | null;
  status: string;
} {
  const entity = body.payload?.payment?.entity;

  if (
    !entity ||
    typeof entity.id !== 'string' ||
    typeof entity.order_id !== 'string' ||
    typeof entity.amount !== 'number' ||
    !Number.isInteger(entity.amount) ||
    typeof entity.currency !== 'string' ||
    typeof entity.status !== 'string'
  ) {
    throw unprocessable('Webhook payment payload is invalid.');
  }

  return {
    paymentId: entity.id,
    orderId: entity.order_id,
    amountMinor: entity.amount,
    currency: entity.currency.toUpperCase(),
    method: typeof entity.method === 'string' ? entity.method : null,
    status: entity.status,
  };
}

async function processWebhook(type: string, body: RazorpayWebhookPayload): Promise<string> {
  if (type === 'payment.captured') {
    const payment = parsePaymentEntity(body);

    if (payment.status !== 'captured') {
      throw unprocessable('Captured webhook does not contain a captured payment.');
    }

    const row = await prisma.payment.findUnique({
      where: { providerOrderId: payment.orderId },
      select: { amountMinor: true, currency: true },
    });

    if (!row) {
      throw notFound('Payment order not found');
    }

    // A verified webhook whose amount or currency disagrees with the order is
    // never safe to confirm. Flag it for refund instead of retrying forever.
    if (row.amountMinor !== payment.amountMinor || row.currency !== payment.currency) {
      await markPaymentReview({
        orderId: payment.orderId,
        paymentId: payment.paymentId,
        amountMinor: payment.amountMinor,
        currency: payment.currency,
        method: payment.method,
      });

      return 'payment_review';
    }

    const outcome = await confirmVerifiedPayment({
      orderId: payment.orderId,
      paymentId: payment.paymentId,
      amountMinor: payment.amountMinor,
      currency: payment.currency,
      method: payment.method,
    });

    return outcome.outcome === 'PAYMENT_REVIEW' ? 'payment_review' : 'payment_confirmed';
  }

  if (type === 'payment.failed') {
    const payment = parsePaymentEntity(body);
    await markPaymentFailed(payment.orderId, payment.paymentId);
    return 'payment_failed';
  }

  if (type === 'payment.authorized') {
    const payment = parsePaymentEntity(body);
    const row = await prisma.payment.findUnique({
      where: { providerOrderId: payment.orderId },
      select: { id: true, status: true, booking: { select: { status: true } } },
    });

    if (row && row.status === 'CREATED' && row.booking.status === 'PENDING_PAYMENT') {
      await prisma.payment.update({
        where: { id: row.id },
        data: { status: 'AUTHORIZED' },
      });
    }

    return 'payment_authorized';
  }

  return 'ignored';
}

export async function processRazorpayWebhook(input: {
  rawBody: Buffer | undefined;
  signature: string | undefined;
  eventId: string | undefined;
}): Promise<{ duplicate: boolean; result: string }> {
  const webhookSecret = getWebhookSecret();

  if (!webhookSecret) {
    throw serviceUnavailable('Razorpay webhooks are not configured');
  }

  if (!input.rawBody || !input.signature || !input.rawBody.length) {
    throw invalidSignature();
  }

  const expectedSignature = hmacSha256Hex(webhookSecret, input.rawBody.toString('utf8'));

  if (!signaturesMatch(expectedSignature, input.signature.trim())) {
    throw invalidSignature();
  }

  let body: RazorpayWebhookPayload;

  try {
    body = JSON.parse(input.rawBody.toString('utf8')) as RazorpayWebhookPayload;
  } catch {
    throw new AppError(400, 'INVALID_WEBHOOK_PAYLOAD', 'Webhook payload must be valid JSON.');
  }

  if (typeof body.event !== 'string' || body.event.length > 160) {
    throw unprocessable('Webhook event type is missing.');
  }

  const providerEventId = webhookEventId(input.eventId, input.rawBody);
  const payloadHash = createHash('sha256').update(input.rawBody).digest('hex');
  const claimed = await claimWebhookEvent({
    providerEventId,
    type: body.event,
    payloadHash,
  });

  if (claimed.duplicate) {
    return { duplicate: true, result: 'already_processed' };
  }

  try {
    const result = await processWebhook(body.event, body);

    await prisma.webhookEvent.update({
      where: { id: claimed.id },
      data: {
        status: 'PROCESSED',
        processedAt: new Date(),
        error: null,
      },
    });

    return { duplicate: false, result };
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 1_000) : 'Unknown error';
    logger.warn(
      { err: error, providerEventId, type: body.event },
      'Razorpay webhook processing failed',
    );

    await prisma.webhookEvent
      .update({
        where: { id: claimed.id },
        data: { status: 'FAILED', error: message },
      })
      .catch((updateError) => {
        logger.error({ updateError, providerEventId }, 'Could not mark webhook as failed');
      });

    throw serviceUnavailable('Webhook processing failed and will be retried');
  }
}

export const receiveRazorpayWebhook: RequestHandler = async (req, res) => {
  const signature =
    typeof req.headers['x-razorpay-signature'] === 'string'
      ? req.headers['x-razorpay-signature']
      : undefined;
  const eventId =
    typeof req.headers['x-razorpay-event-id'] === 'string'
      ? req.headers['x-razorpay-event-id']
      : undefined;
  const result = await processRazorpayWebhook({
    rawBody: Buffer.isBuffer(req.body) ? req.body : undefined,
    signature,
    eventId,
  });

  res.status(200).json({ data: { received: true, ...result } });
};
