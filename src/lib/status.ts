import { LeadStatus } from '../types/lead';
import { AppError } from './errors';

const ALLOWED_TRANSITIONS: Record<LeadStatus, readonly LeadStatus[]> = {
  new: ['contacted', 'qualified', 'closed_lost'],
  contacted: ['qualified', 'closed_lost'],
  qualified: ['closed_won', 'closed_lost'],
  closed_won: [],
  closed_lost: ['contacted']
};

export function getAllowedTransitions(status: LeadStatus): readonly LeadStatus[] {
  return ALLOWED_TRANSITIONS[status];
}

export function isTransitionAllowed(
  currentStatus: LeadStatus,
  requestedStatus: LeadStatus
): boolean {
  if (currentStatus === requestedStatus) {
    return true;
  }
  return ALLOWED_TRANSITIONS[currentStatus].includes(requestedStatus);
}

/**
 * Validates that a status change is permitted by the lead lifecycle state machine.
 * Same-status updates are treated as idempotent no-ops.
 */
export function assertValidStatusTransition(
  currentStatus: LeadStatus,
  requestedStatus: LeadStatus
): void {
  if (isTransitionAllowed(currentStatus, requestedStatus)) {
    return;
  }

  throw new AppError(
    422,
    'INVALID_STATUS_TRANSITION',
    `Cannot transition lead status from '${currentStatus}' to '${requestedStatus}'.`,
    {
      current_status: currentStatus,
      requested_status: requestedStatus,
      allowed_transitions: getAllowedTransitions(currentStatus)
    }
  );
}
