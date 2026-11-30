import { z } from 'zod';
import { LeadCursor } from '../types/lead';
import { AppError } from './errors';

const cursorPayloadSchema = z.object({
  created_at: z.string().datetime({ offset: true }),
  id: z.string().uuid()
});

export function encodeCursor(cursor: LeadCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

export function decodeCursor(token: string): LeadCursor {
  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf8');
    const parsed: unknown = JSON.parse(decoded);
    const result = cursorPayloadSchema.safeParse(parsed);

    if (!result.success) {
      throw new Error('Cursor payload failed schema validation.');
    }

    return result.data;
  } catch {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Invalid pagination cursor.'
    );
  }
}
