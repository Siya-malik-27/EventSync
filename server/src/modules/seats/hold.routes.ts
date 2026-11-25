import { Router } from 'express';
import { holdIdParamsSchema } from '@eventsync/shared';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate } from '../../middleware/auth';
import { validateParams } from '../../middleware/validate';
import { getHold, releaseHold } from './seats.controller';

export const holdRouter = Router();

holdRouter.use(authenticate);

holdRouter.get('/:id', validateParams(holdIdParamsSchema), asyncHandler(getHold));
holdRouter.delete('/:id', validateParams(holdIdParamsSchema), asyncHandler(releaseHold));
