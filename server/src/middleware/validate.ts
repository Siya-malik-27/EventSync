import type { ZodType } from 'zod';
import type { RequestHandler } from 'express';
import { unprocessable } from '../lib/errors';

/**
 * Parses and coerces req.body once, then lets the controller consume typed data.
 * Shared Zod schemas keep the client and server contract aligned.
 */
export function validateBody<T>(schema: ZodType<T>): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      next(unprocessable('Request validation failed', result.error.flatten()));
      return;
    }

    req.validatedBody = result.data;
    next();
  };
}

export function validateQuery<T>(schema: ZodType<T>): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.query);

    if (!result.success) {
      next(unprocessable('Query validation failed', result.error.flatten()));
      return;
    }

    req.validatedQuery = result.data;
    next();
  };
}

export function validateParams<T>(schema: ZodType<T>): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.params);

    if (!result.success) {
      next(unprocessable('Route parameter validation failed', result.error.flatten()));
      return;
    }

    req.validatedParams = result.data;
    next();
  };
}
