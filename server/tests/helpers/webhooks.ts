import type { Express } from 'express';
import request from 'supertest';
import { env } from '../../src/config/env';
import { hmacSha256Hex } from '../../src/modules/payments/payment.crypto';

export type WebhookPayment = {
  paymentId: string;
  orderId: string;
  amountMinor: number;
  currency?: string;
  method?: string;
  status?: string;
};

export function webhookBody(
  event: string,
  payment: WebhookPayment,
): string {
  return JSON.stringify({
    event,
    payload: {
      payment: {
        entity: {
          id: payment.paymentId,
          order_id: payment.orderId,
          amount: payment.amountMinor,
          currency: payment.currency ?? 'INR',
          method: payment.method ?? 'card',
          status: payment.status ?? 'captured',
        },
      },
    },
  });
}

export function signWebhook(body: string): string {
  return hmacSha256Hex(env.RAZORPAY_WEBHOOK_SECRET!, body);
}

export function sendWebhook(
  app: Express,
  body: string,
  options: { eventId?: string; signature?: string } = {},
) {
  let req = request(app)
    .post('/api/v1/webhooks/razorpay')
    .set('Content-Type', 'application/json')
    .set('x-razorpay-signature', options.signature ?? signWebhook(body));

  if (options.eventId) {
    req = req.set('x-razorpay-event-id', options.eventId);
  }

  return req.send(body);
}
