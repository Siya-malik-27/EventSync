import type { RequestHandler } from 'express';
import type { LoginInput, RegisterInput } from '@eventsync/shared';
import { clearRefreshCookie, REFRESH_COOKIE_NAME, setRefreshCookie } from '../../lib/cookies';
import { unauthorized } from '../../lib/errors';
import {
  getUserById,
  listUsers,
  login as loginService,
  logout as revokeSession,
  register as createAccount,
  rotateRefreshToken,
} from './auth.service';

export const register: RequestHandler = async (req, res) => {
  const input = req.validatedBody as RegisterInput;
  const session = await createAccount(input);

  setRefreshCookie(res, session.refreshToken);
  res.status(201).json({
    data: {
      user: session.user,
      accessToken: session.accessToken,
    },
  });
};

export const login: RequestHandler = async (req, res) => {
  const input = req.validatedBody as LoginInput;
  const session = await loginService(input);

  setRefreshCookie(res, session.refreshToken);
  res.status(200).json({
    data: {
      user: session.user,
      accessToken: session.accessToken,
    },
  });
};

export const refresh: RequestHandler = async (req, res) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];

  if (typeof rawToken !== 'string' || rawToken.length === 0) {
    throw unauthorized('Refresh token is missing.', 'REFRESH_TOKEN_MISSING');
  }

  const session = await rotateRefreshToken(rawToken);

  setRefreshCookie(res, session.refreshToken);
  res.status(200).json({
    data: {
      user: session.user,
      accessToken: session.accessToken,
    },
  });
};

export const logout: RequestHandler = async (req, res) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
  await revokeSession(typeof rawToken === 'string' ? rawToken : undefined);
  clearRefreshCookie(res);
  res.status(204).send();
};

export const me: RequestHandler = async (req, res) => {
  const user = await getUserById(req.user!.id);
  res.status(200).json({ data: { user } });
};

export const adminListUsers: RequestHandler = async (_req, res) => {
  const users = await listUsers();
  res.status(200).json({ data: { users } });
};
