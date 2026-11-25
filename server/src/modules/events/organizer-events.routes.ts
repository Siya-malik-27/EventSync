import { Router } from 'express';
import {
  createEventInputSchema,
  eventIdParamsSchema,
  eventSectionParamsSchema,
  seatSectionInputSchema,
  updateEventInputSchema,
} from '@eventsync/shared';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate, requireRole } from '../../middleware/auth';
import { validateBody, validateParams } from '../../middleware/validate';
import {
  archiveOwnEvent,
  createOwnEvent,
  createOwnSeatSection,
  deleteOwnSeatSection,
  getOwnEvent,
  listOwnEvents,
  publishOwnEvent,
  unpublishOwnEvent,
  updateOwnEvent,
  updateOwnSeatSection,
} from './organizer-events.controller';

export const organizerEventRouter = Router();

organizerEventRouter.use(authenticate, requireRole('ORGANIZER'));

organizerEventRouter.get('/', asyncHandler(listOwnEvents));
organizerEventRouter.post(
  '/',
  validateBody(createEventInputSchema),
  asyncHandler(createOwnEvent),
);
organizerEventRouter.get(
  '/:id',
  validateParams(eventIdParamsSchema),
  asyncHandler(getOwnEvent),
);
organizerEventRouter.patch(
  '/:id',
  validateParams(eventIdParamsSchema),
  validateBody(updateEventInputSchema),
  asyncHandler(updateOwnEvent),
);
organizerEventRouter.post(
  '/:id/publish',
  validateParams(eventIdParamsSchema),
  asyncHandler(publishOwnEvent),
);
organizerEventRouter.post(
  '/:id/unpublish',
  validateParams(eventIdParamsSchema),
  asyncHandler(unpublishOwnEvent),
);
organizerEventRouter.post(
  '/:id/archive',
  validateParams(eventIdParamsSchema),
  asyncHandler(archiveOwnEvent),
);
organizerEventRouter.post(
  '/:id/sections',
  validateParams(eventIdParamsSchema),
  validateBody(seatSectionInputSchema),
  asyncHandler(createOwnSeatSection),
);
organizerEventRouter.patch(
  '/:id/sections/:sectionId',
  validateParams(eventSectionParamsSchema),
  validateBody(seatSectionInputSchema),
  asyncHandler(updateOwnSeatSection),
);
organizerEventRouter.delete(
  '/:id/sections/:sectionId',
  validateParams(eventSectionParamsSchema),
  asyncHandler(deleteOwnSeatSection),
);
