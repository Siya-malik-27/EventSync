import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@eventsync/shared';
import { env } from '../config/env';
import { unauthorized } from './errors';

export type AccessTokenPayload = {
  sub: string;
  role: UserRole;
  type: 'access';
};

export function signAccessToken(user: { id: string; role: UserRole }): string {
  return jwt.sign(
    { sub: user.id, role: user.role, type: 'access' } satisfies AccessTokenPayload,
    env.JWT_ACCESS_SECRET,
    { expiresIn: `${env.ACCESS_TOKEN_TTL_MINUTES}m` },
  );
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET);

    if (
      typeof payload !== 'object' ||
      payload === null ||
      payload.type !== 'access' ||
      typeof payload.sub !== 'string' ||
      (payload.role !== 'CUSTOMER' &&
        payload.role !== 'ORGANIZER' &&
        payload.role !== 'ADMIN')
    ) {
      throw unauthorized('Invalid access token', 'INVALID_TOKEN');
    }

    return {
      sub: payload.sub,
      role: payload.role,
      type: 'access',
    };
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw unauthorized('Access token expired', 'TOKEN_EXPIRED');
    }
    if (error instanceof jwt.JsonWebTokenError) {
      throw unauthorized('Invalid access token', 'INVALID_TOKEN');
    }
    throw error;
  }
}

export function generateRefreshToken(): string {
  return randomBytes(48).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function refreshTokenExpiry(): Date {
  return new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1_000);
}
