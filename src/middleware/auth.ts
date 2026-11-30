import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/errors';

/**
 * Validates the x-api-key header using constant-time comparison.
 */
export function requireApiKey(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const expectedKey = process.env.API_KEY;
  const providedKey = req.header('x-api-key');

  if (!expectedKey || !providedKey) {
    next(new AppError(401, 'UNAUTHORIZED', 'Missing or invalid API key.'));
    return;
  }

  const expectedBuf = Buffer.from(expectedKey, 'utf8');
  const providedBuf = Buffer.from(providedKey, 'utf8');

  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    next(new AppError(401, 'UNAUTHORIZED', 'Missing or invalid API key.'));
    return;
  }

  next();
}
