# PactPal

Accountability app that pairs students with a partner working toward the same goal.
COMS W4170 (Fall 2026), Team 17: Raymond Wang, Waseem Ghanem, Congge Xu, Nihal Jain.

**Status:** *Create a Pact* (`/pacts/new`) is implemented on Supabase. *Check-in* (`/check-in`) is implemented on demo data only (no database yet). Home, Chat and Profile are placeholders.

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

Check-in (`/check-in`) always runs in demo mode until its tables exist, and adds:

| Parameter | Effect |
| --- | --- |
| `demo-session=none` | No session is due (empty state) |
| `demo-partner=waiting` | Partner hasn't checked in yet |
| `demo-reset=1` | Forget the saved check-in and show the form again |

`demo-slow`, `demo-fail=load`, `demo-fail=save` and `demo-fail=save-always` work on Check-in too.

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

`supabase/drafts/0002_check_in.sql` is a draft for the Check-in tables (`sessions`, `check_ins`). It has **not** been run on the team project and the app does not use it yet; see "Check-in" under Assumptions.

## Deployment

Import the repository into Vercel, set the two environment variables, and deploy.

## Project structure

```
app/                  Routes (pacts/new, login, placeholders) and global styles
components/
  create-pact/        Create a Pact screen, form and sections
  check-in/           Check-in screen and form
  ui/                 Shared components (nav, controls, dialog, toast, icons)
lib/
  pact/               Form state, validation and date/time helpers
  checkin/            Check-in form state and validation
  api/                Data access: Supabase and demo backends
  supabase/           Browser client
supabase/             Migration, seed data and drafts (not yet run)
tests/                Unit tests (node:test)
```

## Testing

- `npm test`: unit tests for form state, validation, dates and the demo backend (Create a Pact and Check-in).
- Check-in was walked through in a browser in demo mode: loading, load failure, nothing due, partner waiting, validation, add/remove task, photo, submitting, submit failure and retry, submitted, undo, planned break, and the discard dialog.
- The draft Check-in migration was run on a local Postgres with stand-in `auth` roles: both partners can read, an unrelated user and a signed-out client cannot, and nobody can check in as someone else.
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

**Check-in** (built on demo data; needs team confirmation)
- ⚠️ Check-in uses demo data even when Supabase is configured (`getCheckInApi` in `lib/api/index.js`). A check-in is saved in the browser's `localStorage`, so the partner does not actually receive it.
- ⚠️ Draft `sessions` table: one row per scheduled session, with `planned_tasks`. How sessions get created is still undecided.
- ⚠️ One check-in per person per session; "Undo and edit" deletes it so a new one can be sent.
- ⚠️ "Mark a planned break" asks for confirmation, then records the session as a planned break for the partner to see. Figma has only the link, no frame for what it does.
- No attendance option is preselected (Figma shows "Yes" selected); the user must choose, and "Choose whether you attended." appears if they don't.
- Tasks arrive with the session; two are already ticked in the demo to match Figma. Tasks the user adds can be removed (with Undo); planned tasks can't. Up to 8 tasks, 80 characters each.
- The note is optional, up to 280 characters, with a counter. Its placeholder changes with the attendance answer.
- The photo is previewed locally and only its file name is saved; there is no upload. Images only, up to 5 MB.
- After submitting, the screen shows a confirmation with a summary instead of routing elsewhere.
- States not in Figma: loading, load failed, nothing due, partner hasn't checked in, validation, submitting, submit failed, submitted, planned-break dialog, discard dialog.
- The session time reads "6–8 PM" (shared time formatter); Figma shows "6:00–8:00 PM".
- In demo mode the session is always dated today.

