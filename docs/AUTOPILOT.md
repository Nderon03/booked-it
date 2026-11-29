# Autopilot — how BOOKED IT runs itself

Every 15 minutes the `autopilot` function runs the steps below. Each step is safe to repeat: it
never creates a show twice, never adds the same announcement twice and never sends the same
notification twice. The app never guesses. Anything it can't be sure about goes to the admin's
**Needs you** inbox and sends the admin a push notification.

## A week on autopilot

| When | What happens | Who does it |
|---|---|---|
| 2 weeks ahead | Raw (Mon 8pm ET) and SmackDown (Fri 8pm ET) are created as hidden drafts | Autopilot |
| Days before | WWE.com posts match previews; clear ones go straight onto the card | Autopilot |
| First match added | The card goes live and players get a "New card" notification | Autopilot |
| Any time before the bell | A preview the app can't read clearly goes to **Needs you** | **Admin** — one tap: add or ignore |
| Before a taped show airs | A "spoilers" or "taping results" article appears, so picks lock immediately | Autopilot |
| 1 hour before the lock | Players with picks left get a reminder | Autopilot |
| Bell | Picks lock (on the server clock) | Automatic |
| After the show | That night's results pages are found, read and cross-checked | Autopilot |
| 45 min after it ends | When two sources agree on everything, results and scores publish | Autopilot |
| 3 hours after it ends | Anything still unconfirmed (e.g. a Money in the Bank cash-in) goes to the admin | **Admin** — tap the answer |
| After results | New champions are recorded; a used briefcase stops getting cash-in questions | Autopilot |

**PLEs are found automatically.** Every 6 hours the autopilot looks at WWE.com's `/shows` page.
For each PLE series (Royal Rumble, Survivor Series, Wrestlepalooza …) it reads the next event's
date from the series page; the 2027 Royal Rumble came out as 6 February. It then creates the PLE
with that date and its WWE.com page. A Royal Rumble also gets its men's and women's Rumble
matches, whose entrants fill in as WWE announces them.

- **Start time:** from two official WWE sources, checked every run until the bell:
  - WWE.com's "where to watch" listing, which is on every page ("Royal Rumble · Saturday Feb. 6
    at 6 ET", "Wrestlepalooza · Saturday Dec. 12 at 6 a.m. ET").
  - The event's own timestamp on its series page.

  Both agree → set. One → set from it. They disagree → the earlier time (picks closing early is
  the safe side), and the admin is told. Nothing listed yet → a safe early placeholder, and the
  admin hears about it only if there's still no time 3 days out.

  On today's pages: Royal Rumble 2027 = 6pm ET (both sources agree). Wrestlepalooza 2026 is in
  Perth = **6am ET**, which shows why guessing "usual evening" would be wrong.
- **Going live:** never waits for a person. The card goes live once it has matches.
- **Anything ambiguous** (two upcoming dates, no year page): nothing is created, and the admin
  can still add the PLE by hand.

## Match types (each remembers its own questions)

Defined once in `supabase/functions/_shared/game/matchTypes.ts`. The card builder, the announcement
reader, the results reader and the admin screen all use it.

| Type | Questions |
|---|---|
| Standard (singles, tag, Triple Threat…) | Winner, how it ends, who scores the fall (tag / multi) |
| Title match (any type) | + Does the title change hands? |
| Royal Rumble | Winner, first eliminated, Iron Man (lasts longest), most eliminations, #1, #30, winner's entry number, surprise entrants |
| Money in the Bank ladder | Who grabs the briefcase (from everyone in it) |
| Elimination Chamber | Winner, first eliminated, most eliminations |
| Survivor Series elimination (teams) | Winning team, first eliminated, sole survivor ("Yes — who" or "No — more than one") |
| WarGames | Winning team, who gets the winning pin or submission |
| Battle royal | Winner (surprise allowed), first eliminated, most eliminations |
| Gauntlet | Winner, most eliminations |
| Hell in a Cell | Winner, pinfall / submission / other |
| Ladder, TLC, I Quit, Last Man Standing, Submission | Winner |
| No DQ / Street Fight / Hardcore… | Winner, pinfall / submission / other |

**First eliminated** comes from an explicit "X was eliminated first", or else the first named
elimination in the report ("…eliminated Knight").

**Sole survivor** comes from "X was the sole survivor / last one standing", and only counts if X is
on the winning team and isn't eliminated later in the report. "X and Y survived" means "No".

Pronouns ("…to eliminate him") are never guessed. Two sources must agree, as always.

Tested on the real report of the 28 Nov 2026 Traditional Survivor Series match: Team Mexico won,
LA Knight was eliminated first, and Penta was the sole survivor.

## Fair-play rules

- **Kickoff / pre-show matches** happen before the main bell, so a card with one closes when the
  Kickoff starts (an hour early). Otherwise people could pick after watching it.
- **Matches made on the night** (a GM books "that match is next") are deliberately never added.
  Live viewers and spoiler readers would know the context before everyone else could pick. The
  results reader ignores anything that isn't on the card, so they can't affect scores.
- **Matches announced on show day** are added within 15 minutes. Players who already picked get a
  "New match added" notification, and the question shows a **NEW** tag.
- **Taped shows** lock as soon as spoilers appear. **Time changes** follow WWE's listing.
  **Changed or pulled matches** update before the bell and are frozen after it.

## Health

Every run is recorded. Admin → Autopilot shows when it last ran and what it did, with a warning if
it hasn't run for 40 minutes. If WWE.com's schedule can't be read for 24 hours (e.g. WWE changes
its site), the admin gets one alert.

## Where it reads from

- **WWE.com show pages:** `/shows/raw` and `/shows/smackdown` list the next episode's match
  previews ("Chelsea Green battles Blake Monroe"). Each episode has `/shows/<show>/<date>/results`.
- **Wrestling Inc and Fightful feeds:** used to find that night's results article (the second
  source) and any spoilers or taping articles.
- All of it is fetched politely: one page per show per run, and only around show nights.

## How it reads a match announcement

| Headline shape | Result |
|---|---|
| "A battles B", "A vs. B", "A faces B", "A goes one-on-one with B" | Singles match, added |
| "A & B join forces against C & D" | Tag match, added |
| "A & B challenge Women's Tag Team **Champions** C & D" | Title match, champions known, added |
| "A defends the X Championship against B", "A challenges B for the X Title" | Title match, added |
| "A, B and C collide in a Triple Threat Match" | Multi-person match, added |
| "Ladder Match", "Steel Cage", "Street Fight" … in the headline or description | Correct stipulation |
| "X declares for the Men's Royal Rumble" | Added to that Rumble's entrants |
| "CM Punk kicks off SmackDown", "… Party", "… returns" | Ignored (not a match) |
| Anything else, or names it can't read cleanly | **Needs you** |
| Someone in the new match is already on the card (WWE changed a match) | **Needs you** |
| …unless their old match's preview has disappeared | Treated as the replacement: updated automatically |

Tested on the five real WWE.com previews from SmackDown on 27 November 2026: all five were read
correctly.

## Problems it handles

| Problem | What happens |
|---|---|
| Daylight saving changes | Times are stored as US Eastern, so 8pm stays 8pm |
| A show starts at a different time ("tonight at 7 ET", or a dated listing for that night) | The start time is read from WWE.com and moved |
| Raw or SmackDown changes slot permanently ("Monday at 7 ET", a new night) | The schedule follows WWE's listing; upcoming shows move with it |
| PLE start time | From WWE's schedule listing and the event page; see above |
| Pre-taped show | Locks as soon as spoilers are published, and the admin is told |
| No show that week (pre-empted, holiday) | No matches are announced, so the draft is never shown and is hidden at the bell |
| WWE changes a match's preview headline | Re-read. A clear change updates the match and tells everyone who picked it. An unclear one goes to the admin, and the old match stays |
| WWE pulls a match (its preview disappears) | Removed only if it's still missing 45 minutes later and the page is clearly working. The admin and the players who picked it are told |
| WWE.com is down or empty | Nothing is changed. A missing page never removes a match |
| A match changes after the lock | Nothing is touched. If it didn't happen, the results sources void it, with no points either way |
| A results site is down or changes its layout | The other sources carry on. If nothing agrees, it goes to the admin |
| Sources disagree, or a page contradicts itself | Never settled automatically; goes to the admin with the evidence |
| A results correction | The admin corrects it, the whole card is re-scored, and players get a notification without spoilers |
| A cash-in, new champion or vacated title | The storyline updates from settled results only |
| Duplicate runs, retries or overlapping schedules | Each step is safe to repeat (unique keys, a "send once" log) |
| Autopilot itself fails | The admin gets one alert per hour, with the error |

## What still needs a person

- Tapping **Add** or **Ignore** on unclear announcements.
- Confirming a few hand-checked answers after a show: Money in the Bank cash-ins, the Rumble
  winner's entry number and the number of surprise entrants.
- Anything sources disagree on.

## Setup (once)

1. `npx supabase functions deploy autopilot` (and `settle-card`).
2. Run `supabase/cron.sql` in the SQL editor. It stores the key in Vault and schedules the run
   every 15 minutes.
3. **Admin → Autopilot → Run now** to see it work immediately.
