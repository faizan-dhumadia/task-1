import { encodeCursor } from '../lib/cursor';
import { AppError } from '../lib/errors';
import { assertValidStatusTransition } from '../lib/status';
import { getSupabaseClient } from '../lib/supabase';
import type {
  CreateLeadInput,
  Lead,
  LeadNote,
  LeadWithNotes,
  ListLeadsQuery,
  PaginatedLeadsResponse,
  UpdateLeadInput
} from '../types/lead';

interface LeadRow {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  source: Lead['source'];
  budget: number | string | null;
  looking_for: string | null;
  status: Lead['status'];
  created_at: string;
  updated_at: string;
}

interface LeadNoteRow {
  id: string;
  lead_id?: string;
  content: string;
  created_at: string;
}

function mapLeadRow(row: LeadRow): Lead {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    source: row.source,
    budget: row.budget === null ? null : Number(row.budget),
    looking_for: row.looking_for,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function mapNoteRow(row: LeadNoteRow): LeadNote {
  return {
    id: row.id,
    content: row.content,
    created_at: row.created_at
  };
}

export async function createLead(
  input: CreateLeadInput
): Promise<LeadWithNotes> {
  const supabase = getSupabaseClient();

  const { data: createdRow, error: insertError } = await supabase
    .from('leads')
    .insert({
      name: input.name,
      phone: input.phone,
      email: input.email ?? null,
      source: input.source,
      budget: input.budget ?? null,
      looking_for: input.looking_for ?? null
    })
    .select('*')
    .single<LeadRow>();

  if (insertError) {
    if (insertError.code === '23505') {
      const { data: existing } = await supabase
        .from('leads')
        .select('id')
        .eq('phone', input.phone)
        .maybeSingle<{ id: string }>();

      throw new AppError(
        409,
        'DUPLICATE_LEAD',
        'A lead with this phone number already exists.',
        { existing_lead_id: existing?.id ?? null }
      );
    }

    console.error('Supabase createLead error:', insertError);
    throw new AppError(500, 'INTERNAL_ERROR', 'Failed to create lead.');
  }

  const notes: LeadNote[] = [];

  if (input.notes) {
    const { data: noteRow, error: noteError } = await supabase
      .from('lead_notes')
      .insert({
        lead_id: createdRow.id,
        content: input.notes
      })
      .select('id, content, created_at')
      .single<LeadNoteRow>();

    if (noteError) {
      console.error('Supabase createLead note error:', noteError);
      throw new AppError(500, 'INTERNAL_ERROR', 'Failed to save initial note.');
    }

    notes.push(mapNoteRow(noteRow));
  }

  return {
    ...mapLeadRow(createdRow),
    notes
  };
}

export async function listLeads(
  query: ListLeadsQuery
): Promise<PaginatedLeadsResponse> {
  const supabase = getSupabaseClient();

  let dbQuery = supabase.from('leads').select('*');

  if (query.status) {
    dbQuery = dbQuery.eq('status', query.status);
  }

  if (query.source) {
    dbQuery = dbQuery.eq('source', query.source);
  }

  if (query.cursor) {
    const { created_at, id } = query.cursor;
    dbQuery = dbQuery.or(
      `created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id})`
    );
  }

  const { data: rows, error } = await dbQuery
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(query.limit + 1)
    .returns<LeadRow[]>();

  if (error) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Failed to fetch leads.');
  }

  const allRows = rows ?? [];
  const hasMore = allRows.length > query.limit;
  const pageRows = hasMore ? allRows.slice(0, query.limit) : allRows;
  const lastRow = pageRows[pageRows.length - 1];

  return {
    data: pageRows.map(mapLeadRow),
    pagination: {
      limit: query.limit,
      has_more: hasMore,
      next_cursor:
        hasMore && lastRow
          ? encodeCursor({ created_at: lastRow.created_at, id: lastRow.id })
          : null
    }
  };
}

export async function getLeadById(id: string): Promise<LeadWithNotes> {
  const supabase = getSupabaseClient();

  const { data: leadRow, error: leadError } = await supabase
    .from('leads')
    .select('*')
    .eq('id', id)
    .maybeSingle<LeadRow>();

  if (leadError) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Failed to fetch lead.');
  }

  if (!leadRow) {
    throw new AppError(404, 'NOT_FOUND', 'Lead not found.');
  }

  const { data: noteRows, error: notesError } = await supabase
    .from('lead_notes')
    .select('id, content, created_at')
    .eq('lead_id', id)
    .order('created_at', { ascending: true })
    .returns<LeadNoteRow[]>();

  if (notesError) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Failed to fetch lead notes.');
  }

  return {
    ...mapLeadRow(leadRow),
    notes: (noteRows ?? []).map(mapNoteRow)
  };
}

export async function updateLead(
  id: string,
  input: UpdateLeadInput
): Promise<LeadWithNotes> {
  const supabase = getSupabaseClient();

  const { data: existingRow, error: fetchError } = await supabase
    .from('leads')
    .select('*')
    .eq('id', id)
    .maybeSingle<LeadRow>();

  if (fetchError) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Failed to fetch lead.');
  }

  if (!existingRow) {
    throw new AppError(404, 'NOT_FOUND', 'Lead not found.');
  }

  if (input.status !== undefined) {
    assertValidStatusTransition(existingRow.status, input.status);
  }

  let currentLeadRow = existingRow;
  const shouldUpdateStatus =
    input.status !== undefined && input.status !== existingRow.status;

  if (shouldUpdateStatus || input.note !== undefined) {
    const updatePayload: { status?: Lead['status']; updated_at: string } = {
      updated_at: new Date().toISOString()
    };

    if (shouldUpdateStatus && input.status !== undefined) {
      updatePayload.status = input.status;
    }

    const { data: updatedRow, error: updateError } = await supabase
      .from('leads')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .single<LeadRow>();

    if (updateError) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Failed to update lead.');
    }

    currentLeadRow = updatedRow;
  }

  if (input.note !== undefined) {
    const { error: noteError } = await supabase.from('lead_notes').insert({
      lead_id: id,
      content: input.note
    });

    if (noteError) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Failed to append lead note.');
    }
  }

  const { data: noteRows, error: notesError } = await supabase
    .from('lead_notes')
    .select('id, content, created_at')
    .eq('lead_id', id)
    .order('created_at', { ascending: true })
    .returns<LeadNoteRow[]>();

  if (notesError) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Failed to fetch lead notes.');
  }

  return {
    ...mapLeadRow(currentLeadRow),
    notes: (noteRows ?? []).map(mapNoteRow)
  };
}
