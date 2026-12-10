# PactPal

Accountability app that pairs students with a partner working toward the same goal.
COMS W4170 (Fall 2026), Team 17: Raymond Wang, Waseem Ghanem, Congge Xu, Nihal Jain.

**Status:** *Create a Pact* (`/pacts/new`) is implemented. Home, Chat, Check-in and Profile are placeholders.

| | |
| --- | --- |
| Live preview | _TBD (Vercel)_ |
| Repository | https://github.com/raymondwangnorcal-pixel/PactPal |
| Figma | _TBD_ |

## Getting started

Requires Node.js 20+.

```bash
npm install
cp .env.example .env.local   # optional; see Configuration
npm run dev                  # http://localhost:3000/pacts/new
```

| Command | Description |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm test` | Unit tests |

## Configuration

| Variable | Description |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key (`sb_publishable_…`) |

If either is unset, the app runs in **demo mode** with sample data stored in `localStorage`. Never use the secret or `service_role` key; `NEXT_PUBLIC_` values are exposed to the browser.

### Demo mode

Add `?demo=1` to force demo mode when Supabase is configured. Query parameters simulate states:

| Parameter | Effect |
| --- | --- |
| `demo-slow=1` | 3 s latency on load and send |
| `demo-fail=load` | Loading fails |
| `demo-fail=save` | First send fails, retry succeeds |
| `demo-fail=save-always` | Every send fails |
| `demo-partner=none` | User has no current partner |

## Database

Supabase (Postgres, Auth, row-level security).

1. Run `supabase/migrations/0001_create_pact.sql` in the SQL Editor.
2. Create `jamie@pactpal.test` and `alex@pactpal.test` under Authentication → Users (auto-confirm).
3. Run `supabase/seed.sql` to add their profiles and partnership.

The team project is already migrated and seeded. Demo account credentials are shared privately and are not stored in this repository.

### Access control

Signed-out requests have no access. Signed-in users:

| Table | Privileges | Scope |
| --- | --- | --- |
| `profiles` | select, insert, update | Own row; partner's row is readable |
| `partnerships` | select | Rows involving the user |
| `pacts` | select, insert | Pacts the user created or is the partner on |
| `pact_milestones`, `pact_breaks` | select, insert | Visible Pacts; insert by creator only |

Pacts are created through `create_pact(p jsonb)`, a `SECURITY INVOKER` function that validates the payload and inserts the Pact, milestones and breaks in one transaction. There is no update or delete access yet.

## Deployment

Import the repository into Vercel, set the two environment variables, and deploy.

## Project structure

```
app/                  Routes (pacts/new, login, placeholders) and global styles
components/
  create-pact/        Create a Pact screen, form and sections
  ui/                 Shared components (nav, controls, dialog, toast, icons)
lib/
  pact/               Form state, validation and date/time helpers
  api/                Data access: Supabase and demo backends
  supabase/           Browser client
supabase/             Migration and seed data
tests/                Unit tests (node:test)
```

## Testing

- `npm test`: unit tests for form state, validation, dates and the demo backend.
- Access-control rules were verified against the live database for the creator, the partner, an unrelated user and a signed-out client.
- The full flow was verified in a browser against Supabase for all three partner options.

## Tools and acknowledgments

- [Next.js](https://nextjs.org) 16 and [React](https://react.dev) 19 (MIT)
- [Supabase](https://supabase.com): [`@supabase/supabase-js`](https://github.com/supabase/supabase-js), [`@supabase/ssr`](https://github.com/supabase/ssr) (MIT)
- [Vercel](https://vercel.com) for hosting
- [Inter](https://rsms.me/inter/) via Google Fonts (SIL OFL)
- Icons are original SVGs matching the Figma designs.

## AI use

_Draft, to be reviewed by the team before submission._

Claude Code (Anthropic) generated the initial Create a Pact implementation, database schema, tests and this README from our checkpoint documents, Figma mockups and annotations. Decisions it made without team input are listed below. The team [reviewed / changed / rejected: fill in] and tested [fill in].

## Assumptions - Validate

Decisions made during implementation that need team confirmation. ⚠️ = affects other screens or the submission.

**Stack and submission**
- ⚠️ Mentor has approved Next.js + Supabase + Vercel in place of StackBlitz + Firebase.
- ⚠️ The GitHub and Vercel links are acceptable in place of the StackBlitz links.
- JavaScript, not TypeScript.

**Shared data model**
- ⚠️ Table and column names as defined in the migration.
- ⚠️ Preferred times are stored as `[{ days: [0–6], start: "HH:MM", end: "HH:MM" }]` (0 = Sunday).
- ⚠️ The current partner is the most recent `partnerships` row (stored in both directions).
- ⚠️ No `sessions` table yet; it's undecided whether sessions are created on accept or derived from the Pact.
- ⚠️ Pact statuses: `pending`, `matching`, `invited`, `active`, `declined`, `cancelled`, `completed`.

**Not implemented**
- ⚠️ Accepting or declining a Pact (no UI, no update policy, no Figma frame).
- ⚠️ Partner matching and the 48-hour fallback.
- Sending invites; `/invite/[token]` is a placeholder.
- Sign-up.

**Behavior**
- ⚠️ After Send, the app shows a confirmation screen; the Figma spec routes to Chat with the Pact marked "Pending". To be decided later.
- Start date defaults to the next Monday and cannot be in the past.
- The first Profile goal is preselected. "Where" defaults from the Profile study format; "Either" requires a choice.
- Location is optional for in-person Pacts.
- Milestones start empty, with at most one per week.
- Shortening a Pact flags out-of-range milestones and breaks instead of deleting them.
- Breaks must fall within the Pact and cannot overlap.
- Inviting a friend requires an email/phone or a copied invite link.
- Validation messages appear after the first send attempt.
- Send times out after 15 s.
- The start date uses the native browser date picker rather than the custom Figma field.
- Character limits: name 40, goal 30, milestone 80, location 120, contact 120.
- Some helper text is not in Figma (name hint and counter, check-in and pressure descriptions, break and matching notes).
