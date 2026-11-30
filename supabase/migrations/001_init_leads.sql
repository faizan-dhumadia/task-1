-- Migration: 001_init_leads.sql
-- Description: Create enums, leads & lead_notes tables, updated_at trigger, indexes, and RLS.

-- 1. Enums
CREATE TYPE lead_source AS ENUM (
  'website',
  'instagram',
  'facebook',
  'phone',
  'referral'
);

CREATE TYPE lead_status AS ENUM (
  'new',
  'contacted',
  'qualified',
  'closed_won',
  'closed_lost'
);

-- 2. Leads table
CREATE TABLE leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  phone text NOT NULL UNIQUE,
  email text,
  source lead_source NOT NULL,
  budget numeric(12, 2) CHECK (budget >= 0),
  looking_for text,
  status lead_status NOT NULL DEFAULT 'new',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Lead notes table (chronological audit trail)
CREATE TABLE lead_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(trim(content)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Auto-update updated_at trigger
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_leads_updated_at
  BEFORE UPDATE ON leads
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- 5. Indexes for cursor pagination and filtered listing
CREATE INDEX idx_leads_created_id
  ON leads (created_at DESC, id DESC);

CREATE INDEX idx_leads_status_source_created
  ON leads (status, source, created_at DESC, id DESC);

CREATE INDEX idx_lead_notes_lead_id
  ON lead_notes (lead_id, created_at ASC);

-- 6. Row Level Security (server-only access via service_role; no anon policies)
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE lead_notes ENABLE ROW LEVEL SECURITY;
