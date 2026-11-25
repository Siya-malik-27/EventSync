import { Router } from 'express';
import { eventIdParamsSchema } from '@eventsync/shared';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate, requireRole } from '../../middleware/auth';
import { validateParams } from '../../middleware/validate';
import { dashboard, eventAnalytics } from './organizer-dashboard.controller';

export const organizerDashboardRouter = Router();

organizerDashboardRouter.use(authenticate, requireRole('ORGANIZER'));

organizerDashboardRouter.get('/dashboard', asyncHandler(dashboard));
organizerDashboardRouter.get(
  '/events/:id/analytics',
  validateParams(eventIdParamsSchema),
  asyncHandler(eventAnalytics),
);
