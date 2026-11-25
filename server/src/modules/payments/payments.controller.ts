import type { RequestHandler } from 'express';
import type { MockPaymentInput, PaymentVerifyInput } from '@eventsync/shared';
import { mockCompletePayment, verifyPaymentForUser } from './payment.service';

export const verifyPayment: RequestHandler = async (req, res) => {
  const input = req.validatedBody as PaymentVerifyInput;
  const response = await verifyPaymentForUser(req.user!.id, input);

  res.status(200).json({ data: response });
};

export const completeMockPayment: RequestHandler = async (req, res) => {
  const { bookingId, outcome } = req.validatedBody as MockPaymentInput;
  const response = await mockCompletePayment(req.user!.id, bookingId, outcome);

  res.status(200).json({ data: response });
};
