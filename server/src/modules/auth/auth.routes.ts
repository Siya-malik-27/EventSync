import { Router } from 'express';
import { loginInputSchema, registerInputSchema } from '@eventsync/shared';
import { asyncHandler } from '../../lib/async-handler';
import { authenticate } from '../../middleware/auth';
import { authRateLimit } from '../../middleware/rate-limit';
import { validateBody } from '../../middleware/validate';
import { login, logout, me, refresh, register } from './auth.controller';

export const authRouter = Router();

authRouter.post(
  '/register',
  authRateLimit,
  validateBody(registerInputSchema),
  asyncHandler(register),
);

authRouter.post('/login', authRateLimit, validateBody(loginInputSchema), asyncHandler(login));

authRouter.post('/refresh', authRateLimit, asyncHandler(refresh));
authRouter.post('/logout', asyncHandler(logout));
authRouter.get('/me', authenticate, asyncHandler(me));
