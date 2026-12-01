# Real Estate Leads API (Task 1)

A REST API for capturing, filtering, and managing Greater Toronto Area real estate leads across website forms, social ads, phone calls, and referrals. Built with **Node.js, Express 4, TypeScript, Zod, `libphonenumber-js`, and Supabase (PostgreSQL)**, ready for serverless deployment on **Vercel**.

---

## 1. Local Setup & Running Tests

### Prerequisites
- Node.js 20+ and npm
- A free [Supabase](https://supabase.com/) project

### Setup
1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Initialize the database:**
   Run [supabase/migrations/001_init_leads.sql](./supabase/migrations/001_init_leads.sql) in your Supabase SQL Editor. This creates the `lead_source` and `lead_status` enums, `leads` and `lead_notes` tables, `updated_at` trigger, composite cursor indexes, and Row Level Security (RLS).
3. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Fill in `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `API_KEY` (any strong secret), and `PORT` (default `3000`).
4. **Run locally:**
   ```bash
   npm run dev
   ```
5. **Run automated tests & typecheck** *(runs offline with mocked service layer—no live Supabase credentials needed)*:
   ```bash
   npm test
   npm run typecheck
   ```

---

## 2. API Reference

All `/api/*` endpoints require the `x-api-key` header and `Content-Type: application/json`.

### `POST /api/leads` — Create a lead
```bash
curl -X POST http://localhost:3000/api/leads \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_API_KEY" \
  -d '{
    "name": "Jane Doe",
    "phone": "(416) 555-0199",
    "email": "Jane.Doe@Example.com",
    "source": "website",
    "budget": 950000,
    "looking_for": "3-bed detached in Brampton",
    "notes": "Requested callback after 5 PM"
  }'
```
**Response (`201 Created`):**
```json
{
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "Jane Doe",
    "phone": "+14165550199",
    "email": "jane.doe@example.com",
    "source": "website",
    "budget": 950000,
    "looking_for": "3-bed detached in Brampton",
    "status": "new",
    "notes": [
      {
        "id": "660e8400-e29b-41d4-a716-446655440001",
        "content": "Requested callback after 5 PM",
        "created_at": "2026-11-30T15:00:00.000Z"
      }
    ],
    "created_at": "2026-11-30T15:00:00.000Z",
    "updated_at": "2026-11-30T15:00:00.000Z"
  }
}
```

### `GET /api/leads` — List leads (filtered & cursor-paginated)
Supports optional `status`, `source`, `limit` (`1`–`100`, default `20`), and `cursor`.
```bash
curl "http://localhost:3000/api/leads?status=new&source=website&limit=20" \
  -H "x-api-key: YOUR_API_KEY"
```
**Response (`200 OK`):**
```json
{
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "name": "Jane Doe",
      "phone": "+14165550199",
      "email": "jane.doe@example.com",
      "source": "website",
      "budget": 950000,
      "looking_for": "3-bed detached in Brampton",
      "status": "new",
      "created_at": "2026-11-30T15:00:00.000Z",
      "updated_at": "2026-11-30T15:00:00.000Z"
    }
  ],
  "pagination": {
    "limit": 20,
    "has_more": false,
    "next_cursor": null
  }
}
```

### `GET /api/leads/:id` — Get a single lead with notes
```bash
curl http://localhost:3000/api/leads/550e8400-e29b-41d4-a716-446655440000 \
  -H "x-api-key: YOUR_API_KEY"
```
**Response (`200 OK`):** Same `{ "data": { ...lead, "notes": [...] } }` structure as `POST /api/leads`.

### `PATCH /api/leads/:id` — Update status and/or append a note
Requires at least one of `status` or `note`.
```bash
curl -X PATCH http://localhost:3000/api/leads/550e8400-e29b-41d4-a716-446655440000 \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_API_KEY" \
  -d '{
    "status": "contacted",
    "note": "Left voicemail and sent Brampton listings."
  }'
```
**Response (`200 OK`):** Updated `{ "data": { ...lead, "notes": [...] } }`.

---

## 3. Assumptions & Design Decisions

- **Phone Normalization & Duplicate Handling (`409 Conflict`):** Messy Canadian phone formats (`(416) 555-0199`, `416.555.0199`, `1-416-555-0199`) are parsed with `libphonenumber-js` (default country `CA`) and stored in E.164 (`+1XXXXXXXXXX`). A `UNIQUE` constraint on `leads.phone` prevents duplicate rows. On collision (Postgres `23505`), `POST /api/leads` returns `409 DUPLICATE_LEAD` with `details.existing_lead_id` rather than silently overwriting an agent's active status or notes—callers can `PATCH` a note onto the existing lead if desired.
- **Status Transition State Machine:** New leads always start as `new` (client-supplied `status` on `POST` is rejected via `.strict()`). Allowed transitions:
  - `new` → `contacted`, `qualified`, `closed_lost`
  - `contacted` → `qualified`, `closed_lost`
  - `qualified` → `closed_won`, `closed_lost`
  - `closed_won` → *(terminal)*
  - `closed_lost` → `contacted` *(allows re-engaging cold leads)*
  - Same-status updates (`status === currentStatus`) are allowed as idempotent no-ops so retries when adding a note do not fail. Illegal jumps return `422 INVALID_STATUS_TRANSITION` with `allowed_transitions`.
- **Chronological Notes Table:** Notes live in a separate `lead_notes` table rather than overwriting a single text column, preserving a full timestamped audit trail across multiple agent interactions.
- **Cursor Pagination for Scale:** `GET /api/leads` uses keyset/cursor pagination ordered by `(created_at DESC, id DESC)` with a composite index (`idx_leads_created_id`). Unlike `OFFSET`, this stays $O(\log n)$ across thousands of rows and prevents skipped/duplicated leads when new leads arrive mid-pagination.
- **Consistent Error Envelope & Timing-Safe Auth:** All errors return `{ "error": { "code", "message", "details?" } }` without leaking stack traces (`400`, `401`, `404`, `409`, `422`, `500`). `x-api-key` validation uses `crypto.timingSafeEqual` with length checks.

---

## 4. What I Skipped / Next Steps

- **Per-source revocable API keys:** Store hashed API keys in a database table (`api_keys`) so website, Instagram, and Zapier integrations can be rotated independently.
- **Rate limiting:** Add `express-rate-limit` (or Vercel Edge rate limiting) to protect endpoints from accidental webhook loops or abuse.
- **Agent assignment & webhooks:** Add an `assigned_agent` field and trigger Slack/email notifications when a new lead arrives.
- **Integration tests against a test DB:** Add an optional CI job running `supertest` against a disposable Supabase branch.

---

## 5. AI Tools Usage Note

I used **Antigravity** to scaffold the project, draft the Express/Zod/Supabase boilerplate, and generate the initial Vitest suite.

**What AI got wrong that I caught and fixed:**
1. **`@types/express` version mismatch:** The initial `package.json` paired `express@^4.21.2` with `@types/express@^5.0.0`, which introduces breaking Express 5 type signatures; I pinned `@types/express@^4.17.21` to match Express 4.
2. **Alphanumeric phone strings in `libphonenumber-js`:** `parsePhoneNumberFromString` strips alphabetic characters before parsing, meaning a string containing both 10 digits and letters (like `"416-555-0199 ext"`) could be silently parsed instead of rejected. I added an explicit `/[a-zA-Z]/` guard in `src/lib/phone.ts` before parsing.
