import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { AppError } from './errors';

/**
 * Validates and normalizes a Canadian phone number into E.164 format (+1XXXXXXXXXX).
 */
export function normalizeCanadianPhone(rawPhone: string): string {
  const trimmed = rawPhone.trim();

  if (!trimmed || /[a-zA-Z]/.test(trimmed)) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Phone number must be a valid Canadian phone number.'
    );
  }

  const parsed = parsePhoneNumberFromString(trimmed, 'CA');

  if (!parsed || !parsed.isValid() || parsed.country !== 'CA') {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Phone number must be a valid Canadian phone number.'
    );
  }

  return parsed.number;
}
