import type { RequestHandler } from 'express';
import type { UserRole } from '@eventsync/shared';
import { forbidden, unauthorized } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { verifyAccessToken } from '../lib/tokens';

export const authenticate: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;

  if (!header?.startsWith('Bearer ')) {
    next(unauthorized('Missing bearer token'));
    return;
  }

  try {
    const payload = verifyAccessToken(header.slice('Bearer '.length).trim());
    req.user = { id: payload.sub, role: payload.role };
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Public seat availability can be read anonymously, but a valid token lets the
 * response mark the caller's own holds. An invalid token is still rejected.
 */
export const optionalAuthenticate: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;

  if (!header) {
    next();
    return;
  }

  if (!header.startsWith('Bearer ')) {
    next(unauthorized('Invalid authorization header'));
    return;
  }

  try {
    const payload = verifyAccessToken(header.slice('Bearer '.length).trim());
    req.user = { id: payload.sub, role: payload.role };
    next();
  } catch (error) {
    next(error);
  }
};

export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(unauthorized());
      return;
    }

    if (!roles.includes(req.user.role)) {
      next(forbidden());
      return;
    }

    next();
  };
}

/**
 * Sensitive routes re-read the role so a demoted admin loses access immediately
 * instead of keeping elevated access until the short-lived JWT expires.
 */
export function requireCurrentRole(...roles: UserRole[]): RequestHandler {
  return async (req, _res, next) => {
    if (!req.user) {
      next(unauthorized());
      return;
    }

    try {
      const current = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: { role: true },
      });

      if (!current) {
        next(unauthorized('Account no longer exists.', 'ACCOUNT_NOT_FOUND'));
        return;
      }

      if (!roles.includes(current.role)) {
        next(forbidden());
        return;
      }

      req.user = { id: req.user.id, role: current.role };
      next();
    } catch (error) {
      next(error);
    }
  };
}
