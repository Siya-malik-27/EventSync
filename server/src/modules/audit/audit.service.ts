import type { Prisma } from '@prisma/client';
import type { AuditLogEntry } from '@eventsync/shared';
import { prisma } from '../../lib/prisma';

type AuditClient = Pick<typeof prisma, 'auditLog'> | Prisma.TransactionClient;

export type AuditInput = {
  actorId: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
  userAgent?: string | null;
};

export type RequestAuditMeta = {
  ip: string | null;
  userAgent: string | null;
};

/** Request metadata is deliberately bounded and never contains headers/secrets. */
export function requestAuditMeta(req: {
  ip?: string;
  headers: Record<string, unknown>;
}): RequestAuditMeta {
  const rawAgent = req.headers['user-agent'];

  return {
    ip: req.ip?.slice(0, 64) ?? null,
    userAgent: typeof rawAgent === 'string' ? rawAgent.slice(0, 240) : null,
  };
}

export async function recordAudit(client: AuditClient, input: AuditInput): Promise<void> {
  await client.auditLog.create({
    data: {
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
    },
  });
}

const auditInclude = {
  actor: {
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  },
} satisfies Prisma.AuditLogInclude;

type AuditRow = Prisma.AuditLogGetPayload<{ include: typeof auditInclude }>;

export function toAuditEntry(row: AuditRow): AuditLogEntry {
  return {
    id: row.id,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    metadata: (row.metadata as Record<string, unknown> | null) ?? null,
    actor: row.actor
      ? {
          id: row.actor.id,
          name: row.actor.name,
          email: row.actor.email,
          role: row.actor.role,
        }
      : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listAuditForEntity(
  entityType: string,
  entityId: string,
  take = 40,
): Promise<AuditLogEntry[]> {
  const rows = await prisma.auditLog.findMany({
    where: { entityType, entityId },
    include: auditInclude,
    orderBy: { createdAt: 'desc' },
    take,
  });

  return rows.map(toAuditEntry);
}

export async function listAuditForEntities(
  entities: Array<{ entityType: string; entityId: string }>,
  take = 40,
): Promise<AuditLogEntry[]> {
  if (entities.length === 0) return [];

  const rows = await prisma.auditLog.findMany({
    where: {
      OR: entities.map((entity) => ({
        entityType: entity.entityType,
        entityId: entity.entityId,
      })),
    },
    include: auditInclude,
    orderBy: { createdAt: 'desc' },
    take,
  });

  return rows.map(toAuditEntry);
}

export async function listRecentAudit(take = 8): Promise<AuditLogEntry[]> {
  const rows = await prisma.auditLog.findMany({
    include: auditInclude,
    orderBy: { createdAt: 'desc' },
    take,
  });

  return rows.map(toAuditEntry);
}
