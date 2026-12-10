# PactPal

PactPal pairs a student with a partner who is working toward the same goal, so a real person, not a swipe-able reminder, keeps them on track. This is our COMS W4170 (Fall 2026) semester project, Team 17: Raymond Wang, Waseem Ghanem, Congge Xu and Nihal Jain.

This repo is the shared Next.js app. The **Create a Pact** screen (`/pacts/new`) is built here; the other tabs are placeholders for their owners to replace (see [Project structure](#project-structure)).

## Links

| What | Link |
| --- | --- |
| Working preview (Vercel) | _add after the first deploy_ |
| Source code (GitHub) | https://github.com/raymondwangnorcal-pixel/PactPal |
| Figma file | _add the share link_ |

## Run it

You need Node.js 20 or newer.

```bash
npm install
npm run dev          # http://localhost:3000/pacts/new
npm test             # unit tests for the form logic
npm run build        # production build, same as Vercel runs
```

With no Supabase settings the app runs in **demo mode**: it uses the Jamie Lee / Alex Chen sample data from our Figma file and saves Pacts only in your browser. A dashed "Demo mode" label shows at the top of the screen.

### Showing every state (demo mode)

Add these to the URL to show each state in a demo or the showcase video. On a deployed site that uses Supabase, add `demo=1` as well (for example `/pacts/new?demo=1&demo-fail=save`).

| URL | What you see |
| --- | --- |
| `/pacts/new` | The default form, filled in from the Profile |
| `/pacts/new?demo-slow=1` | 3-second loading and sending states |
| `/pacts/new?demo-fail=load` | "Couldn't load your Pact settings" with Try again |
| `/pacts/new?demo-fail=save` | The first Send fails ("Couldn't send. Try again."); the retry works |
| `/pacts/new?demo-fail=save-always` | Every Send fails |
| `/pacts/new?demo-partner=none` | No current partner, so the form starts on "Find a new partner" |

Other states need no URL: press Send with no name (validation), press Cancel or a tab after typing (the "Discard this Pact?" dialog), remove a milestone (the "Milestone removed. Undo" message), and send successfully (the confirmation).

## Connect Supabase

Our team project is already set up: the migration is applied, the access rules are tested (see below), and two demo accounts exist, **jamie@pactpal.test** and **alex@pactpal.test**. They share one password, kept in Nihal's `.env.local` as `DEMO_PASSWORD` and never committed; ask Nihal for it, and share it privately, not in the repo or a public channel. To point a copy of the app at it, put the project URL and **publishable key** (Supabase → Project Settings → API Keys) in `.env.local`, using `.env.example` as the template. Never use the secret or `service_role` key: anything starting with `NEXT_PUBLIC_` is sent to the browser.

To set up a fresh project instead:

1. Create a free Supabase project (no billing needed).
2. In **SQL Editor**, run `supabase/migrations/0001_create_pact.sql`. It creates the tables, the access grants, the row-level security rules and the `create_pact` function.
3. In **Authentication → Users → Add user**, create `jamie@pactpal.test` and `alex@pactpal.test` with "Auto confirm user" ticked. (Supabase's normal sign-up rejects `.test` addresses, which is why our team project's two accounts were created directly in its user table, already confirmed.)
4. In **SQL Editor**, run `supabase/seed.sql`. It gives both users the Figma profiles and makes them partners.
5. Fill in `.env.local` as above, run `npm run dev`, open `/pacts/new`, and sign in as Jamie.

### Who can see and change what

Signed-out visitors can't read or write anything. Signed-in users can only do what the app needs, and row-level security limits them to their own rows:

| Table | Signed-in users can | Limited to |
| --- | --- | --- |
| `profiles` | read, create, update | their own profile; they can also read their partner's |
| `partnerships` | read | rows they are part of |
| `pacts` | read, create (through `create_pact`) | Pacts they created or are the partner on |
| `pact_milestones`, `pact_breaks` | read, add | Pacts they can see; only the creator can add |

Nobody can edit or delete a Pact yet; the accept and decline flow will need an update rule for the partner.

These rules were checked against the live database as three test users (Jamie, Jamie's partner Alex, and a stranger) plus a signed-out visitor, inside a transaction that was rolled back afterwards. 18 of 18 checks passed: Jamie can create Pacts of all three kinds with their milestones and breaks; bad input (a milestone after the end, a non-partner, a past start date, a 41-character name) is rejected and nothing is half-saved; nobody can create a Pact as someone else or edit one; Alex sees only the Pact Alex is in and can't add to it; the stranger sees nothing; and signed-out requests are refused.

### Deploy to Vercel

Import the GitHub repo into Vercel, add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` under **Settings → Environment Variables**, and deploy. Before submitting, open the preview link in a signed-out browser and check that it still loads and saves.

## How Create a Pact works

**What the screen does.** It answers four questions in the order of the Figma frame: what you're working toward, who with, for how long, and how often you'll meet and check in. Sending creates a Pact request; it starts once both people confirm.

**What it shows while data loads, saves or fails** (Checkpoint 5 rubric, as practiced in IA3 Parts 9–11):

| Moment | What the user sees |
| --- | --- |
| Loading Profile and partner | Placeholder cards; screen readers hear "Loading your Pact settings" |
| Load fails | An error card with **Try again** |
| Not signed in (Supabase) | "Sign in to create a Pact" with a Sign in button |
| Send pressed with problems | A summary ("2 things need fixing"), a message under each field, focus moved to the first problem |
| Sending | Button reads "Sending…" with a spinner; every control is locked so nothing changes mid-send and a double tap can't send twice |
| Send fails or takes over 15 s | A red banner ("Couldn't send. Try again. Your answers are still here."), focused and announced; nothing is lost |
| Sent | A confirmation that says what happens next, with **Go to Home**, **Message Alex** and **Create another Pact** |
| Leaving with unsaved work | "Discard this Pact?" for Cancel and tab taps, and the browser's own warning on refresh or close |

**How it saves.** The screen calls one database function, `create_pact`, so the Pact, its milestones and its planned breaks are saved together or not at all. The function runs as the signed-in user, so the row-level security rules still apply, and it re-checks the rules the form checks (partner, dates, milestone weeks, break dates). Database constraints back them up.

**Accessibility.** Pick-one controls are real radio buttons and pick-many controls are real checkboxes, styled as chips, so they work with a keyboard and a screen reader. Every field has a label; errors are linked to their field with `aria-describedby` and marked `aria-invalid`; status messages use live regions; the dialog is a native `<dialog>` (traps focus, closes with Escape); the slider announces "Supportive: One reminder plus some encouragement."; muted text is about 7:1 against the cards; animations stop when the system asks for reduced motion.

## Project structure

```
app/
  pacts/new/page.js        Create a Pact route
  login/page.js            Email + password sign-in (Supabase mode)
  page.js, chat/, check-in/, profile/, invite/[token]/
                           Placeholders so the tab bar works; owners replace these
  globals.css              Shared styles and colour tokens from Figma
components/
  create-pact/             CreatePactScreen (loading, errors, sent, leave check),
                           PactForm (state, validation, send), sections (the six cards)
  ui/                      Shared: BottomNav, controls (Card, RadioGroup, CheckChip,
                           Stepper, PressureSlider), AddTimeForm, ConfirmDialog, Toast, icons
lib/
  pact/                    Form state, validation, payload, date and time helpers (no React)
  api/                     One interface, two backends: demo.js and supabase.js
  supabase/client.js       Browser Supabase client
supabase/
  migrations/0001_create_pact.sql   Tables, row-level security, create_pact
  seed.sql                          Jamie Lee and Alex Chen
tests/create-pact.test.js  Unit tests (node:test, no extra packages)
```

`components/ui/` and `app/globals.css` are meant to be shared. Profile uses the same chips, segmented buttons, "+ Add time" form and pressure slider.

## Tools

- **Next.js 16** (App Router) and **React 19**, in JavaScript
- **Supabase**: Postgres, Auth and row-level security, through `@supabase/supabase-js` and `@supabase/ssr`
- **Vercel** for hosting
- **Node's built-in test runner** for unit tests; Playwright was used locally to click through every state, but it is not a project dependency

## Acknowledgments

- [Next.js](https://nextjs.org) and [React](https://react.dev) (MIT)
- [Supabase JS client](https://github.com/supabase/supabase-js) and [`@supabase/ssr`](https://github.com/supabase/ssr) (MIT)
- [Inter](https://rsms.me/inter/) typeface via Google Fonts (SIL Open Font License)
- Icons are simple SVGs drawn for this project to match the Figma tab bar
- The screen follows our own Figma mockups and annotations from Checkpoint 4

## AI process note

_Draft: the team should check and edit this before submitting._

We used **Claude Code** (Anthropic) to write the first version of the Create a Pact implementation. We gave it our Checkpoint 1–5 documents, the Checkpoint 3 test data, the Checkpoint 4 design document, the Figma exports and annotations, and the stack we had chosen (Next.js, Supabase, Vercel). It wrote the database schema, the screen and its shared components, the unit tests and this README, and it listed every decision it made without us under [Assumptions - Validate](#assumptions---validate). We [reviewed / changed / rejected: fill in] and tested [fill in]. Generated material is not participant evidence; the evaluation data comes only from our own sessions.

## Assumptions - Validate

These were decided while building, without the team's input. Each needs a yes, or a change. ⚠️ marks the ones that affect other people's screens or the submission.

### Not yet tested

1. ✅ **Tested end to end on the live Supabase project** (Dec 10, 2026). In a real browser: signed out, the screen asks you to sign in; a wrong password shows "That email and password don't match"; Jamie signs in and lands back on the form with Alex and the Profile times filled in; one Pact of each kind (current partner with milestones and a break, find a new partner, invite a friend in person) saves with the right status. Through the API: Alex sees only the Pact that names Alex as partner, plus its milestones, and can't edit it; signed-out requests are refused. Those three test Pacts are still in the database as sample data.

### Stack and submission

2. ⚠️ **Next.js + Supabase + Vercel is approved by our mentor.** Checkpoint 5 requires React and teaches StackBlitz + Firebase; Supabase is allowed if we tell our mentor, and anything else needs their OK.
3. ⚠️ **The submission can use the GitHub repo and Vercel link** in place of the "StackBlitz project link + working preview link" the brief asks for.
4. **JavaScript, not TypeScript**, to match the React code from class.
5. **This repo is the one shared app.** Other screens are placeholders at `/`, `/chat`, `/check-in`, `/profile` and `/invite/[token]`, to be replaced by their owners.

### Shared data (needs sign-off from the other screen owners)

6. ⚠️ **Table and column names**: `profiles`, `partnerships`, `pacts`, `pact_milestones`, `pact_breaks`, as in the migration. Profile writes `profiles`; Home, Chat and Check In read `pacts`.
7. ⚠️ **Profile stores preferred times as JSON** `[{ days: [1..5], start: "18:00", end: "20:00" }]`, with 0 = Sunday, and its options as `study_format` (`in_person`, `virtual`, `either`), `checkin_freq` (`daily`, `weekly`, `before_sessions`) and `pressure` (`gentle`, `supportive`, `firm`).
8. ⚠️ **"Current partner" means the most recent row in `partnerships`**, stored once in each direction. Nothing creates these rows yet except `seed.sql`; accepting a Pact or a match should.
9. ⚠️ **No `sessions` table yet.** Home and Check In show individual sessions. Someone needs to decide whether sessions are created when a Pact is accepted, or calculated from the Pact's times.
10. ⚠️ **Pact statuses** are `pending` (sent to a current partner), `matching`, `invited`, then `active`, `declined`, `cancelled`, `completed`. Only the first three are set by this screen.
11. ⚠️ **Accepting or declining a Pact is not built**, and has no Figma frame. It needs a screen or a Home card, plus a database rule letting the partner update the status.
12. ⚠️ **Matching is not built.** "Find a new partner" saves the Pact as `matching`; the matching job, and the 48-hour "invite a friend instead" suggestion, belong to that task.
13. **Invites are not actually sent.** The Pact stores the friend's email or phone and an invite token; the link opens a placeholder page.
14. **Sign-in is email and password** with the two seeded demo accounts; there is no sign-up screen.

### Form behaviour

15. **Start date defaults to the next Monday** (today, if today is Monday), from the annotation "defaults to next Monday". It can't be in the past; the database allows one day of slack for time zones.
16. **Goal type starts on the first goal from the Profile**, as in the Figma frame where "Finals prep" is picked.
17. **"Where" starts from the Profile's study format.** If the Profile says "Either", nothing is picked and the user must choose.
18. **The location is optional** for in-person Pacts (the annotation shows a box but doesn't say it is required).
19. **Milestones start empty.** The Figma frame shows three as an example. There is at most one per week, an empty milestone blocks Send, and the week menu only offers weeks inside the Pact.
20. **Shortening the Pact doesn't delete anything.** Milestones and breaks that fall after the new end date are flagged with an error when you press Send, so nothing disappears silently.
21. **Planned breaks must be inside the Pact's dates and can't overlap.** The suggested break is week 2 of the Pact.
22. **"Invite a friend" needs an email or phone number, or a copied invite link**, and the email or phone must look valid.
23. **With no current partner, the form starts on "Find a new partner"** and shows a short note instead of the Alex Chen row.
24. **Errors appear only after the first Send**, then update as you type, so nobody sees red before they've tried.
25. **The Send button changes with the partner option**: "Send Pact to Alex", "Find my partner" or "Create invite". The Figma frame only shows the first.
26. ⚠️ **After Send, the app shows a "Sent" confirmation instead of opening Chat.** The main Figma frame's FEEDBACK note says you land in Chat with the Pact marked "Pending", but Chat isn't built yet, so the confirmation explains what happens next and offers Go to Home, Message Alex and Create another Pact. It now has its own Figma frame ("Create a Pact - Sent"). Pick one and update the other.
27. **"Discard this Pact?" highlights Keep editing** as the safe default, and Discard is the outlined button. The wording comes from the Cancel annotation.
28. **Sending gives up after 15 seconds** and shows the failure banner.
29. **Check-in and pressure descriptions come from the Profile annotations**: Daily at 6 PM, Weekly on Sundays at 6 PM, 15 minutes before sessions; Gentle is a nudge with no follow-up, Supportive adds encouragement, Firm adds one follow-up after a missed check-in.
30. **The start date uses the browser's own date picker**, which shows "12/14/2026" with "Mon, Dec 14, 2026" underneath, instead of the custom field drawn in Figma.
31. **Character limits**: Pact name 40 (from the annotation); goal 30, milestone 80, location 120 and friend's contact 120 (our choice).
32. **Helper text that isn't in Figma** was written from the annotations: "Your partner sees this on Home, Chat and Check In.", the matching privacy note ("They only see your name, year, major, goal type and study times…") and "During a break you won't get check-in reminders, and nothing is flagged as missed."

### Figma

33. ⚠️ **The Figma file has no state frames for Create a Pact.** Checkpoint 5 asks for the important states of each screen. The states built here (loading, validation errors, sending, send failed, sent, discard dialog, no current partner, invite) should be added to Figma before submission.
