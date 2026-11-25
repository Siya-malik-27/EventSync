import { randomUUID } from 'node:crypto';
import { Prisma, type User } from '@prisma/client';
import type { LoginInput, PublicUser, RegisterInput } from '@eventsync/shared';
import { conflict, unauthorized } from '../../lib/errors';
import { hashPassword, verifyPassword } from '../../lib/password';
import { prisma } from '../../lib/prisma';
import {
  generateRefreshToken,
  hashToken,
  refreshTokenExpiry,
  signAccessToken,
} from '../../lib/tokens';

type UserIdentity = Pick<User, 'id' | 'name' | 'email' | 'role' | 'createdAt'>;

/**
 * A real bcrypt hash for a value nobody can log in with. Verifying against it
 * when the email is unknown keeps the failed-login timing close to the known
 * email path, so attackers cannot enumerate accounts by response time.
 */
const DUMMY_PASSWORD_HASH = '$2b$12$hWShU7ibdN24Zu5qndXre.99/JdE9PHF4zgqf7GfakyjVgH8wnNVy';

export type Session = {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
};

export function toPublicUser(user: UserIdentity): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

function buildSession(user: UserIdentity, refreshToken: string): Session {
  return {
    user: toPublicUser(user),
    accessToken: signAccessToken(user),
    refreshToken,
  };
}

export async function register(input: RegisterInput): Promise<Session> {
  const passwordHash = await hashPassword(input.password);
  const refreshToken = generateRefreshToken();
  const refreshTokenHash = hashToken(refreshToken);

  try {
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash,
        },
      });

      await tx.refreshToken.create({
        data: {
          userId: created.id,
          tokenHash: refreshTokenHash,
          expiresAt: refreshTokenExpiry(),
        },
      });

      return created;
    });

    return buildSession(user, refreshToken);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw conflict('An account with this email already exists.', 'EMAIL_TAKEN');
    }
    throw error;
  }
}

export async function login(input: LoginInput): Promise<Session> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const passwordMatches = await verifyPassword(
    input.password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );

  if (!user || !passwordMatches) {
    throw unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const refreshToken = generateRefreshToken();

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    }),
    prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt: refreshTokenExpiry(),
      },
    }),
  ]);

  return buildSession(user, refreshToken);
}

export async function rotateRefreshToken(rawToken: string): Promise<Session> {
  const tokenHash = hashToken(rawToken);
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!existing) {
    throw unauthorized('Invalid refresh token.', 'INVALID_REFRESH_TOKEN');
  }

  if (existing.revokedAt) {
    // Reuse of a rotated token is a strong signal that the cookie leaked.
    // Revoke the whole family rather than silently accepting the request.
    await prisma.refreshToken.updateMany({
      where: { userId: existing.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw unauthorized('Refresh token reuse detected.', 'REFRESH_TOKEN_REUSED');
  }

  if (existing.expiresAt <= new Date()) {
    await prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });
    throw unauthorized('Refresh token expired.', 'REFRESH_TOKEN_EXPIRED');
  }

  const newTokenId = randomUUID();
  const newRefreshToken = generateRefreshToken();

  await prisma.$transaction(async (tx) => {
    const revoked = await tx.refreshToken.updateMany({
      where: { id: existing.id, revokedAt: null },
      data: {
        revokedAt: new Date(),
        replacedByTokenId: newTokenId,
      },
    });

    if (revoked.count !== 1) {
      throw unauthorized('Refresh token already rotated.', 'REFRESH_TOKEN_REUSED');
    }

    await tx.refreshToken.create({
      data: {
        id: newTokenId,
        userId: existing.userId,
        tokenHash: hashToken(newRefreshToken),
        expiresAt: refreshTokenExpiry(),
      },
    });
  });

  return buildSession(existing.user, newRefreshToken);
}

export async function logout(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;

  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(rawToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getUserById(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user) {
    throw unauthorized('Account no longer exists.', 'ACCOUNT_NOT_FOUND');
  }

  return toPublicUser(user);
}

export async function listUsers(): Promise<PublicUser[]> {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });

  return users.map(toPublicUser);
}
