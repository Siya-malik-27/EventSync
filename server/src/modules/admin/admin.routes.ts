import { Router } from 'express';
import {
  adminBookingListQuerySchema,
  adminBookingParamsSchema,
  adminCancelBookingInputSchema,
  adminEventListQuerySchema,
  adminEventParamsSchema,
  adminModerateEventInputSchema,
  adminPaymentReviewListQuerySchema,
  adminPaymentReviewParamsSchema,
  adminUpdateRoleInputSchema,
  adminUserListQuerySchema,
  adminUserParamsSchema,
} from '@eventsync/shared';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate, requireCurrentRole } from '../../middleware/auth';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate';
import {
  adminOverview,
  cancelBooking,
  changeUserRole,
  getBooking,
  getReview,
  initiateReviewRefund,
  listBookings,
  listEvents,
  listReviews,
  listUsers,
  moderate,
  recheckReview,
  verifyReviewRefund,
} from './admin.controller';

export const adminRouter = Router();

adminRouter.use(authenticate, requireCurrentRole('ADMIN'));

adminRouter.get('/overview', asyncHandler(adminOverview));

adminRouter.get(
  '/users',
  validateQuery(adminUserListQuerySchema),
  asyncHandler(listUsers),
);
adminRouter.patch(
  '/users/:id/role',
  validateParams(adminUserParamsSchema),
  validateBody(adminUpdateRoleInputSchema),
  asyncHandler(changeUserRole),
);

adminRouter.get(
  '/events',
  validateQuery(adminEventListQuerySchema),
  asyncHandler(listEvents),
);
adminRouter.post(
  '/events/:id/moderate',
  validateParams(adminEventParamsSchema),
  validateBody(adminModerateEventInputSchema),
  asyncHandler(moderate),
);

adminRouter.get(
  '/bookings',
  validateQuery(adminBookingListQuerySchema),
  asyncHandler(listBookings),
);
adminRouter.get(
  '/bookings/:id',
  validateParams(adminBookingParamsSchema),
  asyncHandler(getBooking),
);
adminRouter.post(
  '/bookings/:id/cancel',
  validateParams(adminBookingParamsSchema),
  validateBody(adminCancelBookingInputSchema),
  asyncHandler(cancelBooking),
);

adminRouter.get(
  '/payment-reviews',
  validateQuery(adminPaymentReviewListQuerySchema),
  asyncHandler(listReviews),
);
adminRouter.get(
  '/payment-reviews/:paymentId',
  validateParams(adminPaymentReviewParamsSchema),
  asyncHandler(getReview),
);
adminRouter.post(
  '/payment-reviews/:paymentId/recheck',
  validateParams(adminPaymentReviewParamsSchema),
  asyncHandler(recheckReview),
);
adminRouter.post(
  '/payment-reviews/:paymentId/refund',
  validateParams(adminPaymentReviewParamsSchema),
  asyncHandler(initiateReviewRefund),
);
adminRouter.post(
  '/payment-reviews/:paymentId/refund/verify',
  validateParams(adminPaymentReviewParamsSchema),
  asyncHandler(verifyReviewRefund),
);
