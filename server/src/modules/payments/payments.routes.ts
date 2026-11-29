import { Router } from 'express';
import { mockPaymentInputSchema, paymentVerifyInputSchema } from '@eventsync/shared';
import { paymentProviderMode } from '../../config/env';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate } from '../../middleware/auth';
import { paymentRateLimit } from '../../middleware/rate-limit';
import { validateBody } from '../../middleware/validate';
import { completeMockPayment, verifyPayment } from './payments.controller';

export const paymentRouter = Router();

paymentRouter.use(authenticate, paymentRateLimit);
paymentRouter.post('/verify', validateBody(paymentVerifyInputSchema), asyncHandler(verifyPayment));

if (paymentProviderMode === 'mock') {
  paymentRouter.post(
    '/mock/complete',
    validateBody(mockPaymentInputSchema),
    asyncHandler(completeMockPayment),
  );
}
