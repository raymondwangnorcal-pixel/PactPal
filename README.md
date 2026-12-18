# PactPal

Accountability app that pairs students with a partner working toward the same goal.
COMS W4170 (Fall 2026), Team 17: Raymond Wang, Waseem Ghanem, Congge Xu, Nihal Jain.

**Status:** Home (`/`), Create a Pact (`/pacts/new`), Chat (`/chat`), Check-in (`/check-in`), and Profile (`/profile`) are implemented with Supabase and demo modes.

| | |
| --- | --- |
| Live preview | https://pactpal-orpin.vercel.app |
| Repository | https://github.com/raymondwangnorcal-pixel/PactPal |
| Figma | [PactPal](https://www.figma.com/design/J9ZISQUV8ab6RLlWO7CZv2/PactPal?node-id=0-1) · [Chat](https://www.figma.com/design/J9ZISQUV8ab6RLlWO7CZv2/PactPal?node-id=1-201) |

The live preview needs a sign-in to read and save data. Demo account credentials are shared privately. To look around without signing in, add `?demo=1` to any page, for example [Check-in in demo mode](https://pactpal-orpin.vercel.app/check-in?demo=1). See [Demo mode](#demo-mode) for the parameters that show loading and error states.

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
| `demo-chat=empty` | Hide sample Chat messages. Messages saved in this browser still appear. |
| `demo-pact=none` | Hide the sample session card when no upcoming pact has been saved in this browser. |
| `demo-home=empty` | Show Home with no active pact. |
| `demo-home=due` | Show Home after a session when check-in is due. |
| `demo-home=no-link` | Show a virtual session without a meeting link. |

### Home and Profile

- Open [Home](http://localhost:3000/?demo=1), [empty Home](http://localhost:3000/?demo=1&demo-home=empty), [check-in due](http://localhost:3000/?demo=1&demo-home=due), or [no link](http://localhost:3000/?demo=1&demo-home=no-link). The demo uses the sample session in the Figma frames.
- In Supabase mode, Home reads active pacts, scheduled sessions, milestones and submitted check-ins. If session records are unavailable, it can still show the next planned window from the pact. A check-in that needs attention stays visible until submitted or until the next session starts. Home displays planned and submitted tasks. Task editing takes place in Check-in.
- Home offers Join for the current partner's virtual session shortly before the start or while it is live. It looks for a recognized conferencing URL in the pair's recent Chat history when they have a single active pact together. The schema has no explicit session-to-link relationship.
- Open [Profile](http://localhost:3000/profile?demo=1) and change a preference. Save, then reload to confirm it persisted. Use [the save failure demo](http://localhost:3000/profile?demo=1&demo-fail=save) to keep the draft and retry. Select another tab with unsaved changes to test Save changes, Discard changes, and Keep editing.
- Supabase mode stores Profile settings in the signed-in user's existing profile row. The partner type is a preference. Automatic matching and scheduled reminders remain outside these screens.

### Chat

- Open [the local Chat demo](http://localhost:3000/chat?demo=1) to see the Figma conversation and try sending a message. The Demo mode label identifies the sample partner, presence and confirmation. Demo drafts are sent to this browser's storage and are available after reload.
- Open [the loading and retry demo](http://localhost:3000/chat?demo=1&demo-slow=1&demo-fail=save) to try the sending indicator, a failed send and a successful retry. Try [the load error](http://localhost:3000/chat?demo=1&demo-fail=load) or open [the empty state](http://localhost:3000/chat?demo=1&demo-chat=empty&demo-pact=none) in a fresh browser profile.
- For Supabase, configure the public URL and publishable key, follow Database setup, and open `/chat` without demo parameters. Sign in as Jamie in one browser profile and Alex in another. Send a message, select **Refresh** as the recipient, and reload both windows to confirm persistence. For an empty account, Chat shows the no-partner state.
- Chat opens the most recent partnership, matching Create a Pact. It derives the next available time from an active or pending pact's weekly windows and planned breaks, using the browser's local calendar because pact times have no stored time zone. Pending and Planned describe the pact schedule. The database tracks neither individual session confirmation nor online presence.
- Chat fetches incoming messages when opened, reloaded or refreshed. This keeps the checkpoint independent of a Realtime publication and persistent connection. The plus button adds an HTTP(S) meeting URL to the text draft.

Check-in (`/check-in`) adds, in demo mode:

| Parameter | Effect |
| --- | --- |
| `demo-session=none` | No session is due (empty state) |
| `demo-partner=waiting` | Partner hasn't checked in yet |
| `demo-reset=1` | Forget the saved check-in and show the form again |

`demo-slow`, `demo-fail=load`, `demo-fail=save` and `demo-fail=save-always` work on Check-in too.

## Database

Supabase (Postgres, Auth, row-level security).

1. In a fresh local or test Supabase project, apply the migrations in filename order. The `0002_check_in.sql` migration creates the sessions and check-ins used by Home and Check-in. The `20261212012515_profile_partner_preference.sql` migration defaults existing profiles to **New partner** and uses the existing profile permissions. Apply only migrations missing from an existing test project.
2. Create `jamie@pactpal.test` and `alex@pactpal.test` under Authentication → Users (auto-confirm).
3. Run `supabase/seed.sql` to add their profiles and partnership.
4. Optionally run `supabase/seed_check_in.sql` to add an active Pact for Jamie and Alex with a session on every scheduled day from Dec 7, 2026 to Jan 3, 2027.

The team project already has the Create a Pact schema and accounts. Apply missing migrations to the shared project after the team approves the database changes. Demo account credentials are shared privately.

### Access control

Signed-out requests have no access. Signed-in users:

| Table | Privileges | Scope |
| --- | --- | --- |
| `profiles` | select, insert, update | Own row; partner's row is readable |
| `partnerships` | select | Rows involving the user |
| `pacts` | select, insert | Pacts the user created or is the partner on |
| `pact_milestones`, `pact_breaks` | select, insert | Visible Pacts; insert by creator only |
| `sessions` | select | Sessions of visible Pacts |
| `check_ins` | select, insert, delete | Check-ins on visible Pacts' sessions; insert and delete own only |
| `chat_messages` | select, insert | Participants in a partnership can read its messages. The sender must be the signed-in user and have a partnership to the recipient. |

Profile writes use the existing owner-only update policy. The existing profile read policy also gives a current partner access to that row. Prospective matching and profile visibility controls are outside the scope of this checkpoint.

Pacts are created through `create_pact(p jsonb)`, a `SECURITY INVOKER` function that validates the payload and inserts the Pact, milestones and breaks in one transaction. There is no update or delete access yet.

Check-ins are plain inserts: one per person per session, enforced by a unique constraint. "Undo and edit" deletes the user's own row.

## Deployment

The app is deployed on Vercel from the `main` branch at https://pactpal-orpin.vercel.app. The Vercel project is connected to this repository, so a push to `main` redeploys it. It reads the team's Supabase project through the two public environment variables in [Configuration](#configuration).

To deploy a copy, import the repository into Vercel, set those two variables, and apply the migrations in [Database](#database) to the Supabase project they point to.

## Project structure

```
app/                  Home, New Pact, Chat, Check-in, Profile, and sign-in routes
components/
  chat/               Chat history, pact summary and composer
  create-pact/        Create a Pact screen, form and sections
  check-in/           Check-in screen and form
  home/               Dashboard, session states and notifications
  profile/            Preference editor and navigation guard
  ui/                 Shared components (nav, controls, dialog, toast, icons)
lib/
  chat/               Message validation, pact scheduling and sample data
  pact/               Form state, validation and date/time helpers
  checkin/            Check-in form state and validation
  api/                Data access: Supabase and demo backends
  supabase/           Browser client
supabase/             Migrations and seed data
tests/                Unit tests (node:test)
```

## Testing

- Run `npm test` and `npm run build`. The tests also cover Check-in form state, the due-session rules and the Supabase Check-in code against a stand-in client. The Chat tests cover validation, retry, demo persistence, empty and failure states, and pact scheduling.
- The Create a Pact flow was previously verified against the shared Supabase project for all three partner options.
- Chat was verified in Chromium against an isolated local Supabase stack. The checks covered two-account messaging, reload persistence, a retry after a lost response, and access restrictions for unrelated and signed-out users. The demo was also checked at mobile and desktop widths using keyboard navigation and axe.
- Check-in was walked through in a browser in demo mode: loading, load failure, nothing due, partner waiting, validation, add/remove task, photo, submitting, submit failure and retry, submitted, undo, planned break, and the discard dialog.
- The Check-in access rules were verified on the live database as Jamie (in a transaction that was rolled back): she can read the session and Alex's check-in, check in once, and undo her own; she cannot check in twice, check in as Alex, delete Alex's check-in or create sessions. An unrelated user and a signed-out client were checked on a local Postgres copy.
- Home and Profile tests cover dashboard state, meeting link parsing, preferences, validation, failures and reload persistence. The browser flow was checked with demo data and an isolated Supabase project. Home's Check-in shortcut was tested against the implementation from PR #2.

## Tools and acknowledgments

- [Next.js](https://nextjs.org) 16 and [React](https://react.dev) 19 (MIT)
- [Supabase](https://supabase.com): [`@supabase/supabase-js`](https://github.com/supabase/supabase-js), [`@supabase/ssr`](https://github.com/supabase/ssr) (MIT)
- [Vercel](https://vercel.com) for hosting
- [Inter](https://rsms.me/inter/) via Google Fonts (SIL OFL)
- Shared icons are original SVGs. Chat uses the navigation and plus icons exported from Figma.

## AI use

For Chat, we used OpenAI Codex to inspect the existing code and Figma frame, implement the screen and database policies, and draft and run automated checks. Codex exercised the flow with two accounts on a local Supabase stack. Before submission, we will manually compare the preview to Figma, repeat send, reload and retry with both test accounts, and review the migration before applying it to any shared environment.

For Home and Profile, we used OpenAI Codex to read all eight Figma frames, implement the screens against the existing app and Supabase schema, and run tests and browser screenshot comparisons. Codex tested session states, Profile save and retry, and persistence on a disposable Supabase project. Before submission, a team member will repeat those flows, compare the screens to Figma on a phone-sized viewport, and review the Profile migration.

## Assumptions - Validate

Decisions made during implementation that need team confirmation. ⚠️ = affects other screens or the submission.

**Stack and submission**
- ⚠️ We use Next.js + Supabase + Vercel in place of the course's StackBlitz + Firebase setup, as described in our Checkpoint 4 video.
- ⚠️ The GitHub repository and Vercel preview links stand in for the StackBlitz links.
- JavaScript, not TypeScript.

**Shared data model**
- ⚠️ Table and column names as defined in the migration.
- ⚠️ Preferred times are stored as `[{ days: [0–6], start: "HH:MM", end: "HH:MM" }]` (0 = Sunday).
- ⚠️ The current partner is the most recent `partnerships` row (stored in both directions).
- ⚠️ The `sessions` table (added in `0002_check_in.sql`) holds one row per scheduled session. Nothing in the app creates sessions yet; it's undecided whether they are created on accept or derived from the Pact.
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

**Check-in** (needs team confirmation)
- ⚠️ `sessions` table: one row per scheduled session, with `planned_tasks`. Nothing in the app creates sessions; they come from `seed_check_in.sql`.
- ⚠️ The seed adds a second "CS 101 Final Prep" Pact with status `active` (Dec 7, 2026 to Jan 3, 2027), because the existing one is `pending` and nothing can accept it. Home will see both.
- ⚠️ The session to check in for is the most recent one that has started, on any active Pact. It stays due until the next one starts; on a day with no session the card is titled "Latest session".
- ⚠️ One check-in per person per session; "Undo and edit" deletes it so a new one can be sent.
- ⚠️ "Mark a planned break" asks for confirmation, then records the session as a planned break for the partner to see. Figma has only the link, no frame for what it does.
- Tasks are saved inside the check-in. Ticking or adding a task doesn't change the session's planned tasks or the partner's list.
- No attendance option is preselected (Figma shows "Yes" selected); the user must choose, and "Choose whether you attended." appears if they don't.
- Tasks arrive with the session, unticked (in demo mode two are ticked to match Figma). Tasks the user adds can be removed (with Undo); planned tasks can't. Up to 8 tasks, 80 characters each.
- The note is optional, up to 280 characters, with a counter. Its placeholder changes with the attendance answer.
- ⚠️ "Add photo" is disabled on Supabase, with a note saying photos aren't available yet, because there is no file storage. In demo mode it works as a local preview only (images up to 5 MB).
- After submitting, the screen shows a confirmation with a summary instead of routing elsewhere.
- States not in Figma: loading, load failed, signed out, no active Pact, nothing due, partner hasn't checked in, validation, submitting, submit failed, submitted, planned-break dialog, discard dialog.
- The session time reads "6–8 PM" (shared time formatter); Figma shows "6:00–8:00 PM".
- In demo mode the session is always dated today.

