import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeCursor } from '../src/lib/cursor';
import { AppError } from '../src/lib/errors';
import * as leadsService from '../src/services/leads.service';
import type { LeadWithNotes, PaginatedLeadsResponse } from '../src/types/lead';

vi.mock('../src/services/leads.service');

import app from '../src/app';

const VALID_API_KEY = 'test-secret-api-key-12345';
const SAMPLE_LEAD_ID = '550e8400-e29b-41d4-a716-446655440000';
const SAMPLE_NOTE_ID = '660e8400-e29b-41d4-a716-446655440001';

function buildSampleLead(overrides: Partial<LeadWithNotes> = {}): LeadWithNotes {
  return {
    id: SAMPLE_LEAD_ID,
    name: 'Jane Doe',
    phone: '+14165550199',
    email: 'jane.doe@example.com',
    source: 'website',
    budget: 950000,
    looking_for: '3-bed detached in Brampton',
    status: 'new',
    notes: [
      {
        id: SAMPLE_NOTE_ID,
        content: 'Requested callback after 5 PM',
        created_at: '2026-11-30T15:00:00.000Z'
      }
    ],
    created_at: '2026-11-30T15:00:00.000Z',
    updated_at: '2026-11-30T15:00:00.000Z',
    ...overrides
  };
}

describe('Leads API endpoints', () => {
  beforeEach(() => {
    process.env.API_KEY = VALID_API_KEY;
    vi.clearAllMocks();
  });

  describe('Authentication & Global Errors', () => {
    it('returns 401 when x-api-key is missing', async () => {
      const res = await request(app).get('/api/leads');
      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Missing or invalid API key.'
        }
      });
    });

    it('returns 401 when x-api-key is wrong (same length)', async () => {
      const wrongSameLength = 'x'.repeat(VALID_API_KEY.length);
      const res = await request(app)
        .get('/api/leads')
        .set('x-api-key', wrongSameLength);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('returns 401 when x-api-key has a different length (timingSafeEqual safety)', async () => {
      const res = await request(app)
        .get('/api/leads')
        .set('x-api-key', 'short');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('returns 400 INVALID_JSON for malformed JSON body', async () => {
      const res = await request(app)
        .post('/api/leads')
        .set('x-api-key', VALID_API_KEY)
        .set('Content-Type', 'application/json')
        .send('{"name": "Jane",');
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_JSON');
    });

    it('returns 404 NOT_FOUND for unknown routes', async () => {
      const res = await request(app)
        .get('/api/unknown')
        .set('x-api-key', VALID_API_KEY);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });
  });

  describe('POST /api/leads', () => {
    it('returns 201 and normalizes Canadian phone and email on valid input', async () => {
      const expected = buildSampleLead();
      vi.mocked(leadsService.createLead).mockResolvedValueOnce(expected);

      const res = await request(app)
        .post('/api/leads')
        .set('x-api-key', VALID_API_KEY)
        .send({
          name: '  Jane Doe  ',
          phone: '(416) 555-0199',
          email: 'Jane.Doe@Example.com',
          source: 'website',
          budget: 950000,
          looking_for: '3-bed detached in Brampton',
          notes: 'Requested callback after 5 PM'
        });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({ data: expected });
      expect(leadsService.createLead).toHaveBeenCalledWith({
        name: 'Jane Doe',
        phone: '+14165550199',
        email: 'jane.doe@example.com',
        source: 'website',
        budget: 950000,
        looking_for: '3-bed detached in Brampton',
        notes: 'Requested callback after 5 PM'
      });
    });

    it('returns 400 when required fields are missing or invalid', async () => {
      const cases = [
        { phone: '416-555-0199', source: 'website' }, // missing name
        { name: 'Jane', source: 'website' }, // missing phone
        { name: 'Jane', phone: '416-555-0199' }, // missing source
        {
          name: 'Jane',
          phone: '416-555-0199',
          source: 'website',
          email: 'not-an-email'
        },
        {
          name: 'Jane',
          phone: '416-555-0199',
          source: 'website',
          budget: -100
        },
        {
          name: 'Jane',
          phone: '416-555-0199',
          source: 'tiktok' // invalid source
        },
        {
          name: 'Jane',
          phone: '416-555-0199',
          source: 'website',
          status: 'qualified' // client attempting to pass status
        }
      ];

      for (const payload of cases) {
        const res = await request(app)
          .post('/api/leads')
          .set('x-api-key', VALID_API_KEY)
          .send(payload);

        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      }
      expect(leadsService.createLead).not.toHaveBeenCalled();
    });

    it('returns 409 DUPLICATE_LEAD when normalized phone already exists', async () => {
      vi.mocked(leadsService.createLead).mockRejectedValueOnce(
        new AppError(
          409,
          'DUPLICATE_LEAD',
          'A lead with this phone number already exists.',
          { existing_lead_id: SAMPLE_LEAD_ID }
        )
      );

      const res = await request(app)
        .post('/api/leads')
        .set('x-api-key', VALID_API_KEY)
        .send({
          name: 'Jane Doe',
          phone: '416.555.0199',
          source: 'instagram'
        });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        error: {
          code: 'DUPLICATE_LEAD',
          message: 'A lead with this phone number already exists.',
          details: { existing_lead_id: SAMPLE_LEAD_ID }
        }
      });
    });
  });

  describe('GET /api/leads', () => {
    it('returns 200 with default pagination object', async () => {
      const { notes: _notes, ...leadOnly } = buildSampleLead();
      const responsePayload: PaginatedLeadsResponse = {
        data: [leadOnly],
        pagination: {
          limit: 20,
          has_more: false,
          next_cursor: null
        }
      };
      vi.mocked(leadsService.listLeads).mockResolvedValueOnce(responsePayload);

      const res = await request(app)
        .get('/api/leads')
        .set('x-api-key', VALID_API_KEY);

      expect(res.status).toBe(200);
      expect(res.body).toEqual(responsePayload);
      expect(leadsService.listLeads).toHaveBeenCalledWith({
        limit: 20
      });
    });

    it('supports status, source, limit, and cursor filtering', async () => {
      const cursorToken = encodeCursor({
        created_at: '2026-11-30T15:00:00.000Z',
        id: SAMPLE_LEAD_ID
      });
      const nextToken = encodeCursor({
        created_at: '2026-11-30T14:00:00.000Z',
        id: SAMPLE_NOTE_ID
      });

      const responsePayload: PaginatedLeadsResponse = {
        data: [],
        pagination: {
          limit: 5,
          has_more: true,
          next_cursor: nextToken
        }
      };
      vi.mocked(leadsService.listLeads).mockResolvedValueOnce(responsePayload);

      const res = await request(app)
        .get('/api/leads')
        .query({
          status: 'contacted',
          source: 'facebook',
          limit: '5',
          cursor: cursorToken
        })
        .set('x-api-key', VALID_API_KEY);

      expect(res.status).toBe(200);
      expect(res.body).toEqual(responsePayload);
      expect(leadsService.listLeads).toHaveBeenCalledWith({
        status: 'contacted',
        source: 'facebook',
        limit: 5,
        cursor: {
          created_at: '2026-11-30T15:00:00.000Z',
          id: SAMPLE_LEAD_ID
        }
      });
    });

    it('returns 400 on invalid query parameters or malformed cursor', async () => {
      const invalidQueries = [
        { status: 'archived' },
        { source: 'linkedin' },
        { limit: '0' },
        { limit: '101' },
        { cursor: 'not-a-valid-base64-cursor' }
      ];

      for (const query of invalidQueries) {
        const res = await request(app)
          .get('/api/leads')
          .query(query)
          .set('x-api-key', VALID_API_KEY);

        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      }
      expect(leadsService.listLeads).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/leads/:id', () => {
    it('returns 200 with lead and notes array', async () => {
      const lead = buildSampleLead();
      vi.mocked(leadsService.getLeadById).mockResolvedValueOnce(lead);

      const res = await request(app)
        .get(`/api/leads/${SAMPLE_LEAD_ID}`)
        .set('x-api-key', VALID_API_KEY);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: lead });
    });

    it('returns 400 VALIDATION_ERROR for invalid UUID format', async () => {
      const res = await request(app)
        .get('/api/leads/not-a-uuid')
        .set('x-api-key', VALID_API_KEY);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(leadsService.getLeadById).not.toHaveBeenCalled();
    });

    it('returns 404 NOT_FOUND when valid UUID does not exist', async () => {
      vi.mocked(leadsService.getLeadById).mockRejectedValueOnce(
        new AppError(404, 'NOT_FOUND', 'Lead not found.')
      );

      const res = await request(app)
        .get(`/api/leads/${SAMPLE_LEAD_ID}`)
        .set('x-api-key', VALID_API_KEY);

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });
  });

  describe('PATCH /api/leads/:id', () => {
    it('returns 200 for status update only, note append only, and both', async () => {
      const updated = buildSampleLead({ status: 'contacted' });
      vi.mocked(leadsService.updateLead).mockResolvedValue(updated);

      const r1 = await request(app)
        .patch(`/api/leads/${SAMPLE_LEAD_ID}`)
        .set('x-api-key', VALID_API_KEY)
        .send({ status: 'contacted' });
      expect(r1.status).toBe(200);

      const r2 = await request(app)
        .patch(`/api/leads/${SAMPLE_LEAD_ID}`)
        .set('x-api-key', VALID_API_KEY)
        .send({ note: 'Called and left voicemail.' });
      expect(r2.status).toBe(200);

      const r3 = await request(app)
        .patch(`/api/leads/${SAMPLE_LEAD_ID}`)
        .set('x-api-key', VALID_API_KEY)
        .send({ status: 'contacted', note: 'Sent Brampton listings.' });
      expect(r3.status).toBe(200);
      expect(r3.body).toEqual({ data: updated });
    });

    it('returns 400 for empty body, whitespace note, or invalid UUID', async () => {
      const rEmpty = await request(app)
        .patch(`/api/leads/${SAMPLE_LEAD_ID}`)
        .set('x-api-key', VALID_API_KEY)
        .send({});
      expect(rEmpty.status).toBe(400);
      expect(rEmpty.body.error.code).toBe('VALIDATION_ERROR');

      const rWhitespace = await request(app)
        .patch(`/api/leads/${SAMPLE_LEAD_ID}`)
        .set('x-api-key', VALID_API_KEY)
        .send({ note: '   ' });
      expect(rWhitespace.status).toBe(400);
      expect(rWhitespace.body.error.code).toBe('VALIDATION_ERROR');

      const rBadId = await request(app)
        .patch('/api/leads/invalid-uuid')
        .set('x-api-key', VALID_API_KEY)
        .send({ status: 'contacted' });
      expect(rBadId.status).toBe(400);
      expect(rBadId.body.error.code).toBe('VALIDATION_ERROR');

      expect(leadsService.updateLead).not.toHaveBeenCalled();
    });

    it('returns 404 when lead does not exist', async () => {
      vi.mocked(leadsService.updateLead).mockRejectedValueOnce(
        new AppError(404, 'NOT_FOUND', 'Lead not found.')
      );

      const res = await request(app)
        .patch(`/api/leads/${SAMPLE_LEAD_ID}`)
        .set('x-api-key', VALID_API_KEY)
        .send({ status: 'contacted' });

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });

    it('returns 422 INVALID_STATUS_TRANSITION with allowed_transitions details', async () => {
      vi.mocked(leadsService.updateLead).mockRejectedValueOnce(
        new AppError(
          422,
          'INVALID_STATUS_TRANSITION',
          "Cannot transition lead status from 'new' to 'closed_won'.",
          {
            current_status: 'new',
            requested_status: 'closed_won',
            allowed_transitions: ['contacted', 'qualified', 'closed_lost']
          }
        )
      );

      const res = await request(app)
        .patch(`/api/leads/${SAMPLE_LEAD_ID}`)
        .set('x-api-key', VALID_API_KEY)
        .send({ status: 'closed_won' });

      expect(res.status).toBe(422);
      expect(res.body).toEqual({
        error: {
          code: 'INVALID_STATUS_TRANSITION',
          message: "Cannot transition lead status from 'new' to 'closed_won'.",
          details: {
            current_status: 'new',
            requested_status: 'closed_won',
            allowed_transitions: ['contacted', 'qualified', 'closed_lost']
          }
        }
      });
    });
  });
});
