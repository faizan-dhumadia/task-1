export const LEAD_SOURCES = [
  'website',
  'instagram',
  'facebook',
  'phone',
  'referral'
] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number];

export const LEAD_STATUSES = [
  'new',
  'contacted',
  'qualified',
  'closed_won',
  'closed_lost'
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export interface LeadNote {
  id: string;
  content: string;
  created_at: string;
}

export interface Lead {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  source: LeadSource;
  budget: number | null;
  looking_for: string | null;
  status: LeadStatus;
  created_at: string;
  updated_at: string;
}

export interface LeadWithNotes extends Lead {
  notes: LeadNote[];
}

export interface PaginationMeta {
  limit: number;
  has_more: boolean;
  next_cursor: string | null;
}

export interface PaginatedLeadsResponse {
  data: Lead[];
  pagination: PaginationMeta;
}

export interface CreateLeadInput {
  name: string;
  phone: string;
  email?: string | null;
  source: LeadSource;
  budget?: number | null;
  looking_for?: string | null;
  notes?: string | null;
}

export interface UpdateLeadInput {
  status?: LeadStatus;
  note?: string;
}

export interface LeadCursor {
  created_at: string;
  id: string;
}

export interface ListLeadsQuery {
  status?: LeadStatus;
  source?: LeadSource;
  limit: number;
  cursor?: LeadCursor;
}
