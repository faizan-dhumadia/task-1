import { describe, expect, it } from 'vitest';
import { AppError } from '../src/lib/errors';
import {
  assertValidStatusTransition,
  getAllowedTransitions,
  isTransitionAllowed
} from '../src/lib/status';
import type { LeadStatus } from '../src/types/lead';

describe('lead status transition state machine', () => {
  it('allows all valid transitions defined by the state machine', () => {
    const validPairs: Array<[LeadStatus, LeadStatus]> = [
      ['new', 'contacted'],
      ['new', 'qualified'],
      ['new', 'closed_lost'],
      ['contacted', 'qualified'],
      ['contacted', 'closed_lost'],
      ['qualified', 'closed_won'],
      ['qualified', 'closed_lost'],
      ['closed_lost', 'contacted']
    ];

    for (const [from, to] of validPairs) {
      expect(isTransitionAllowed(from, to)).toBe(true);
      expect(() => assertValidStatusTransition(from, to)).not.toThrow();
    }
  });

  it('allows same-status updates as idempotent no-ops', () => {
    const statuses: LeadStatus[] = [
      'new',
      'contacted',
      'qualified',
      'closed_won',
      'closed_lost'
    ];

    for (const status of statuses) {
      expect(isTransitionAllowed(status, status)).toBe(true);
      expect(() => assertValidStatusTransition(status, status)).not.toThrow();
    }
  });

  it('rejects illegal status jumps with 422 INVALID_STATUS_TRANSITION', () => {
    const illegalPairs: Array<[LeadStatus, LeadStatus]> = [
      ['new', 'closed_won'],
      ['contacted', 'closed_won'],
      ['contacted', 'new'],
      ['qualified', 'new'],
      ['qualified', 'contacted'],
      ['closed_lost', 'qualified'],
      ['closed_lost', 'closed_won']
    ];

    for (const [from, to] of illegalPairs) {
      expect(isTransitionAllowed(from, to)).toBe(false);
      try {
        assertValidStatusTransition(from, to);
        expect.fail(`Expected ${from} -> ${to} to throw`);
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        const appErr = err as AppError;
        expect(appErr.statusCode).toBe(422);
        expect(appErr.code).toBe('INVALID_STATUS_TRANSITION');
        expect(appErr.details).toEqual({
          current_status: from,
          requested_status: to,
          allowed_transitions: getAllowedTransitions(from)
        });
      }
    }
  });

  it('treats closed_won as terminal and rejects any outgoing transition', () => {
    const targets: LeadStatus[] = ['new', 'contacted', 'qualified', 'closed_lost'];

    for (const to of targets) {
      expect(isTransitionAllowed('closed_won', to)).toBe(false);
      expect(() => assertValidStatusTransition('closed_won', to)).toThrow(
        AppError
      );
    }
  });
});
