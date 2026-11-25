import request from 'supertest';
import type { Express } from 'express';
import type {
  BookingCheckoutResponse,
  MockPaymentResult,
  PaymentVerifyResponse,
  SeatHold,
} from '@eventsync/shared';

export async function holdSeats(
  app: Express,
  eventId: string,
  auth: string,
  seatIds: string[],
): Promise<SeatHold> {
  const response = await request(app)
    .post(`/api/v1/events/${eventId}/holds`)
    .set('Authorization', auth)
    .send({ seatIds })
    .expect(201);

  return response.body.data.hold as SeatHold;
}

export async function createBooking(
  app: Express,
  auth: string,
  holdId: string,
  idempotencyKey = `test-checkout-${holdId}`,
): Promise<BookingCheckoutResponse> {
  const response = await request(app)
    .post('/api/v1/bookings')
    .set('Authorization', auth)
    .send({ holdId, idempotencyKey })
    .expect(201);

  return response.body.data as BookingCheckoutResponse;
}

export async function simulateCapturedPayment(
  app: Express,
  auth: string,
  bookingId: string,
): Promise<Extract<MockPaymentResult, { result: 'captured' }>> {
  const response = await request(app)
    .post('/api/v1/payments/mock/complete')
    .set('Authorization', auth)
    .send({ bookingId, outcome: 'success' })
    .expect(200);

  return response.body.data as Extract<MockPaymentResult, { result: 'captured' }>;
}

export async function verifyCapturedPayment(
  app: Express,
  auth: string,
  payment: Extract<MockPaymentResult, { result: 'captured' }>,
): Promise<PaymentVerifyResponse> {
  const response = await request(app)
    .post('/api/v1/payments/verify')
    .set('Authorization', auth)
    .send({
      orderId: payment.orderId,
      paymentId: payment.paymentId,
      signature: payment.signature,
    })
    .expect(200);

  return response.body.data as PaymentVerifyResponse;
}

export async function createConfirmedBooking(
  app: Express,
  auth: string,
  eventId: string,
  seatIds: string[],
): Promise<{
  checkout: BookingCheckoutResponse;
  payment: Extract<MockPaymentResult, { result: 'captured' }>;
  verified: PaymentVerifyResponse;
}> {
  const hold = await holdSeats(app, eventId, auth, seatIds);
  const checkout = await createBooking(app, auth, hold.id);
  const payment = await simulateCapturedPayment(app, auth, checkout.booking.id);
  const verified = await verifyCapturedPayment(app, auth, payment);

  return { checkout, payment, verified };
}
