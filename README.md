# BOOKED IT

**Unofficial WWE predictions — Raw · SmackDown · PLEs.**

Friends call each card before the bell: who wins, how it ends, whether the title changes hands,
Royal Rumble specials and Money in the Bank cash-ins. Picks stay hidden until the lock. Then the
group's picks are revealed, and results are confirmed only when two independent sources agree.
Points are scored automatically. Bold calls (the ones your friends got wrong) earn more.

> BOOKED IT is an independent fan game. It is not affiliated with, endorsed by or connected to WWE
> or any wrestling promotion. It is free to play, with no betting and no prizes. Wrestler and show
> names are used only as plain text to describe real events. There are no logos, photos, footage
> or music.

One TypeScript codebase runs on **iOS, Android and the web** (Expo + React Native Web), backed by
**Supabase** (Postgres with Row Level Security, Auth, Edge Functions, cron).

The full game design, with every rule and edge case, is in [`docs/GAME_DESIGN.md`](docs/GAME_DESIGN.md).

---

## How the code is laid out

```
app/                         screens (expo-router)
  (tabs)/index.tsx           shows: open cards, locked cards, results
  (tabs)/groups.tsx          groups: create, join by code, the global league
  (tabs)/me.tsx              name, Spoiler Shield, sign out
  show/[id].tsx              the card: pick, Lock, reveal, results, receipt
  group/[id].tsx             leaderboards (last show / season / all time) + invite
  join/[code].tsx            invite links land here
  admin/…                    card builder, storyline, results queue
src/                         app code (data hooks, UI, theme)
supabase/
  functions/_shared/game/    THE GAME — pure TypeScript shared by the app, tests and server
    scoring.ts               Bold Call, Lock, futures early-call bonus, tie-breaks
    consensus.ts             2-source agreement → settled / waiting / needs a person
    parser.ts                results article text → answers (deterministic, no AI)
    templates.ts             questions per stipulation, Royal Rumble pack, MITB, futures
    derive.ts                answers worked out from the card (title-change count, any DQ, futures)
    cardPlan.ts              safe card updates before/after the lock
    lock.ts                  lock time (bell / taping / emergency), cool-down
    settle.ts                everything above → answers + scores for every league
  functions/settle-card/     Edge Function: collect results, check, publish
  migrations/                schema, RLS, RPCs
  cron.sql                   every-15-minutes automatic settling
tests/db/                    database tests incl. a full Royal Rumble night end to end
```

## How results stay correct

1. After a show, `settle-card` reads the show's results pages (two or more independent sites).
2. `parser.ts` turns each page into answers. It can **only** answer with one of the question's own
   options, it keeps the exact sentence as evidence, and it says "unknown" when wording is ambiguous.
3. `consensus.ts` settles a question only when **at least two sources agree**. If a source is
   unsure, the sources disagree, or an answer isn't one of the options, the question goes to the
   admin queue. A single source means waiting.
4. Some questions are always confirmed by hand with the evidence shown: Money in the Bank cash-ins,
   the Rumble winner's entry number and the number of surprise entrants.
5. Nothing is published until **every** question is settled or void and a 45-minute cool-down has
   passed, which catches reversed decisions.
6. Scores are always recomputed from scratch. A correction rescores the whole card and tells players.

## Results sources (tested)

The reader was tested against 16 real pages covering two Raws, a pre-taped SmackDown and Royal
Rumble 2025. Every one of its 80 readings was right, and two-source agreement settled 26 questions
on its own. The rest waited for the admin; finishes in particular are often stated by only one site.

| Site | What it reliably gives | Example URL shape |
|---|---|---|
| **wwe.com** (official) | winners (`A def. B`), Rumble prose (winners, entrant numbers) | `wwe.com/shows/raw/<date>/results` |
| **Sacnilk** | winners **and finishes** (`Result: A defeated B by pinfall.`) | `sacnilk.com/news/wwe-raw-…-results-winners-full-recap` |
| **Wrestling Inc** | winners and finishes (`Heading: A def. B via pinfall`) | `wrestlinginc.com/<id>/wwe-smackdown-…-results/` |
| **Fightful** | winners, often finishes and who scored the pin | `fightful.com/wrestling/…-results-…` |

**Recommended:** paste the wwe.com page plus Sacnilk or Wrestling Inc for each show, with Fightful as
a third source. None of these sites' robots.txt blocks their results pages. Read each site's terms of
use before relying on it.

Things the reader deliberately never trusts:
- previews and history ("will defend", "since dethroning", "last week")
- "related article" headlines that carry another show's date
- headings of the form "A vs. B Result: …"
- finisher names such as "Eat Defeat"
- sentences listing several entrants or eliminations without a clear subject

## Getting started

```bash
npm install
cp .env.example .env    # fill in your Supabase URL + anon key
npm run web             # or: npm run ios / npm run android
```

### Supabase setup

1. Create a Supabase project.
2. Apply the migrations, either with `supabase db push`, or by pasting each file in
   `supabase/migrations/` into the SQL editor in date order.
3. **Authentication → URL Configuration:** set Site URL to where the web app runs
   (`http://localhost:8081` while testing) and add `http://localhost:8081/**` to Redirect URLs.
   The sign-in email's link brings people back there signed in.
   - Supabase's built-in email only sends to members of your Supabase organisation and is heavily
     rate-limited. Before inviting friends, set up custom SMTP (Authentication → Emails → SMTP, e.g.
     Resend's free tier). That also unlocks editing the template: add `{{ .Token }}` to the
     Magic Link email, so phone users can type a 6-digit code.
4. Deploy the function: `supabase functions deploy settle-card`.
5. Make yourself admin (SQL editor): `update profiles set is_admin = true where id = '<your user id>';`
6. Optional: run `supabase/cron.sql` to collect and settle results every 15 minutes.

### Continue with Google (optional, recommended)

1. [Google Cloud Console](https://console.cloud.google.com/) → APIs & Services → Credentials →
   **Create credentials → OAuth client ID → Web application**.
   - Authorised redirect URI: `https://<your-project-ref>.supabase.co/auth/v1/callback`
2. Supabase → **Authentication → Sign In / Providers → Google**: switch on, then paste the client
   ID and secret.
3. Supabase → **Authentication → URL Configuration → Redirect URLs**: add the addresses the app
   runs at, e.g. `http://localhost:8081/**`, your web domain and `bookedit://**`.
4. In `.env`, set `EXPO_PUBLIC_OAUTH_PROVIDERS=google` and restart. The button appears only once
   this is set, so nobody ever sees a broken button.

### Accounts

Like Matchday: **sign up** in two steps (name + username, then email + password), with a live
"is this username free?" check; **sign in** with email + password; **forgot password** → a reset
email → set a new password. Plus **Continue with Google** once it's switched on (below).
Supabase → Authentication → Sign In / Providers → Email: keep **Confirm email** on.

### Sign-in emails (branded)

Supabase's built-in email sends the plain default template, only to members of your Supabase
organisation, and only a few per hour. Before inviting friends:

1. Create a free [Resend](https://resend.com) account and verify a domain (or use their test
   sender while trying it out).
2. Supabase → **Authentication → Emails → SMTP Settings**: turn on custom SMTP and use Resend's
   host `smtp.resend.com`, port `465`, user `resend`, with your Resend API key as the password.
3. **Authentication → Emails → Templates:**
   - **Magic Link:** subject `Your BOOKED IT sign-in link`; paste `supabase/templates/magic-link.html`.
   - **Confirm signup:** subject `Confirm your BOOKED IT account`; paste `supabase/templates/confirm-signup.html`.
   - **Reset password:** subject `Reset your BOOKED IT password`; paste `supabase/templates/reset-password.html`.

The templates use the logo from this public repo (`assets/brand/email-header.png`) and
table-based layout so they look the same in Gmail, Outlook and Apple Mail.

### Running a show (admin)

1. **Me → Admin → New show.** Set the kind (Raw / SmackDown / PLE / Futures), bell time, and the
   taping time if it's pre-taped. A pre-taped show locks at taping time.
2. **Add matches as they're confirmed.** Pick the stipulation, then the sides
   (`Alpha vs Bravo`, `The Crew (Ace & Max) vs Leo & Kai`, `A vs B vs C`). For a Rumble, list the
   announced entrants one per line.
3. **Sync questions → Publish.** Sync again whenever the card changes:
   - unchanged questions keep their picks;
   - a changed match is replaced before the lock and voided after it.
4. **Storyline:** keep the Money in the Bank holders current. Each active holder gets a cash-in
   question on every card.
5. **After the show:** paste two or more results page URLs, then press **Collect** and
   **Check status**. Answer anything marked "Needs you", then **Publish results**.
   - The scheduler does Collect + Publish on its own when everything agrees.
   - If spoilers leak before the bell, use **Lock picks now**.

### Futures (e.g. "Who wins the Royal Rumble?")

1. Create a **Futures** show. Set "Locks at" to the event's bell and "Picks open at" to when the
   futures open.
2. Add a future with candidates, choose the event it settles from, and give the event question's
   key (shown on the event's admin page, e.g. `mens-royal-rumble:winner`).
3. Once the event is settled, settle the futures card. Earlier picks earn up to +50%.

## DEEP CUT (daily trivia)

Seven "name one…" WWE questions a day at `/deep-cut` (2 easy, 2 medium, 3 hard; question 7 is the Deep Cut, worth double).
Any correct answer scores; the fewer players who gave the same name, the more it's worth (`100 × (1 − share)²`, at least 10).
While few people have played, famous answers are nudged down so the first "Hulk Hogan" isn't worth 100.

- **Answers come from Wikipedia tables, never typed by hand.** `scripts/deepcut/fetch.sh <dir>` downloads the champion lists,
  Royal Rumble, Money in the Bank and Hall of Fame pages; `node scripts/deepcut/build.mjs <dir>` turns them into
  `supabase/deepcut_bank.sql` (people with ring-name aliases + questions). If a table changes shape the builder stops rather than guess.
- **Answers are checked on the server.** Players only ever get the prompt; `deepcut_submit` checks the name and returns the result.
- Code lives in `src/deepcut/` (logic, data, the ladder-splash animation) and `app/(tabs)/deep-cut.tsx`, so it can be split into its own app later.
- To refresh the bank: run both scripts, then paste `supabase/deepcut_bank.sql` into the SQL editor (safe to re-run).

## Tests

```bash
npm run test:unit        # game engine: scoring, consensus, parser, templates, settlement
npm run test:db          # real Postgres: locking, privacy, RLS, a full Rumble night
npm run typecheck
npm run functions:check  # type-checks the Edge Function
```

`test:db` starts a throwaway local Postgres (15+) and needs no Docker.

## Known limitations / next steps

- **Results sources:** see "Results sources (tested)" above. Sites change their layouts, so re-run
  the check if a site starts showing up as "Sources disagree" in the admin queue.
- **No push for new cards yet.** Results notifications are sent and are spoiler-safe.
- **Not yet built:**
  - emoji reactions on picks
  - group-written custom questions
  - achievements
  - creator leagues (the paid tier)
- **App icon and splash** are placeholders. Store builds need EAS setup (`eas init`).
