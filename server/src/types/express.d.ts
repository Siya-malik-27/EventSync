import type { UserRole } from '@eventsync/shared';

declare global {
  namespace Express {
    interface Request {
      id: string;
      user?: {
        id: string;
        role: UserRole;
      };
      validatedBody?: unknown;
      validatedQuery?: unknown;
      validatedParams?: unknown;
    }
  }
}

export {};
