import { describe, expect, it } from 'vitest';
import { AppError } from '../src/lib/errors';
import { normalizeCanadianPhone } from '../src/lib/phone';

describe('normalizeCanadianPhone', () => {
  it('accepts and normalizes common Canadian phone formats to E.164', () => {
    const formats = [
      '(416) 555-0199',
      '416-555-0199',
      '416.555.0199',
      '4165550199',
      '+1 416 555 0199',
      '1-416-555-0199'
    ];

    for (const raw of formats) {
      expect(normalizeCanadianPhone(raw)).toBe('+14165550199');
    }
  });

  it('accepts major GTA and Canadian area codes', () => {
    expect(normalizeCanadianPhone('905-555-0142')).toBe('+19055550142');
    expect(normalizeCanadianPhone('(647) 555-0188')).toBe('+16475550188');
    expect(normalizeCanadianPhone('289.555.0177')).toBe('+12895550177');
    expect(normalizeCanadianPhone('+1 604 555 0123')).toBe('+16045550123');
    expect(normalizeCanadianPhone('514-555-0166')).toBe('+15145550166');
  });

  it('rejects too-short, lettered, empty, non-Canadian, and invalid NANP numbers', () => {
    const invalidInputs = [
      '416-555',
      '416-ABC-DEFG',
      '',
      '   ',
      '+44 20 7946 0958',
      '+1 000 555 0199',
      '+1 212 555 0199'
    ];

    for (const raw of invalidInputs) {
      expect(() => normalizeCanadianPhone(raw)).toThrow(AppError);
    }
  });
});
