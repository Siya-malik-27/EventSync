import type { NextFunction, Request, RequestHandler, Response } from 'express';

type AsyncRoute = (req: Request, res: Response, next: NextFunction) => unknown;

/**
 * Express 5 already forwards rejected promises, but this explicit wrapper keeps
 * handler intent obvious and makes the code portable to Express 4 if needed.
 */
export function asyncHandler(handler: AsyncRoute): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}
