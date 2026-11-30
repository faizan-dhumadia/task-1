import { z } from 'zod';
import { LEAD_SOURCES, LEAD_STATUSES } from '../types/lead';
import { decodeCursor } from './cursor';
import { AppError } from './errors';
import { normalizeCanadianPhone } from './phone';

export const uuidParamSchema = z.string().uuid('Invalid lead ID format.');

export const createLeadSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Name is required.')
      .max(150, 'Name must be at most 150 characters.'),
    phone: z
      .string()
      .trim()
      .min(1, 'Phone is required.')
      .transform((val, ctx) => {
        try {
          return normalizeCanadianPhone(val);
        } catch (err) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message:
              err instanceof AppError
                ? err.message
                : 'Phone number must be a valid Canadian phone number.'
          });
          return z.NEVER;
        }
      }),
    email: z
      .union([
        z
          .string()
          .trim()
          .email('Email must be a valid email address.')
          .transform((val) => val.toLowerCase()),
        z.null()
      ])
      .optional(),
    source: z.enum(LEAD_SOURCES),
    budget: z
      .union([
        z.number().finite().min(0, 'Budget must be a non-negative number.'),
        z.null()
      ])
      .optional(),
    looking_for: z
      .union([
        z
          .string()
          .trim()
          .max(500, 'looking_for must be at most 500 characters.'),
        z.null()
      ])
      .optional(),
    notes: z
      .union([
        z
          .string()
          .trim()
          .min(1, 'Notes cannot be empty when provided.')
          .max(2000, 'Notes must be at most 2000 characters.'),
        z.null()
      ])
      .optional()
  })
  .strict();

export const updateLeadSchema = z
  .object({
    status: z.enum(LEAD_STATUSES).optional(),
    note: z
      .string()
      .trim()
      .min(1, 'Note cannot be empty.')
      .max(2000, 'Note must be at most 2000 characters.')
      .optional()
  })
  .strict()
  .refine((data) => data.status !== undefined || data.note !== undefined, {
    message: 'At least one of status or note must be provided.'
  });

export const listLeadsQuerySchema = z
  .object({
    status: z.enum(LEAD_STATUSES).optional(),
    source: z.enum(LEAD_SOURCES).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    cursor: z
      .string()
      .min(1)
      .transform((val, ctx) => {
        try {
          return decodeCursor(val);
        } catch {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Invalid pagination cursor.'
          });
          return z.NEVER;
        }
      })
      .optional()
  })
  .strict();
