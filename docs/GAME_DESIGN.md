# BOOKED IT — Game Design Notes

An independent, unofficial wrestling prediction game for groups of friends.
Status: design draft, pre-development. Name needs a trademark check.

---

## 1. The game in one paragraph

Before every wrestling show, the app publishes a **Card**: a short set of questions built from
what has been announced for that show. You and your group make your picks. Picks lock the moment
the show starts (or when taping starts — see §6). After the lock, everyone's picks are revealed,
so you can see who went bold. When the show ends, results are confirmed and points are awarded
automatically. Being right when your friends were wrong is worth more. Leaderboards update for
the show, the season and all time. Then the next show's card drops and you do it again.

## 2. The weekly loop

1. **Card drops.** For weekly TV, about 1–2 days before the show. For a premium event (PLE), when
   the card is mostly announced. The card updates as matches get confirmed (§5).
2. **Pick.** About 2 minutes for TV and 5 for a PLE. One tap per question. One **Lock** per card.
3. **Lock + reveal.** Picks freeze at the lock time. The group sees the split
   ("5 of 7 of you say the champ retains").
4. **Show happens.** No live interaction is needed in the MVP.
5. **Results confirmed → points awarded.** Points are scored automatically from verified results (§7).
6. **Receipts.** A share card for the boldest correct call:
   "CALLED IT — only 1 of 9 picked this."
7. **Spoiler Shield.** Notifications never contain results. You tap to reveal.

## 3. Scoring (all numbers tunable)

- Each question has **base points** that reflect how hard it is:
  winner 10 · finish type 15 · who scores the fall 15 · exact-number questions 20 ·
  Rumble specials 15–30 · futures 25–50.
- **Bold Call bonus.** A correct pick earns more the fewer of your group made it.
  `points = base × clamp(1.25 / (share + 0.25), 1, 3)` with share taken from your group:
  75%+ picked it → ×1–1.25, half → ×1.67, one in four → ×2.5, 10% or fewer (a blinder) → ×3.
  It roughly pays the odds, so a long shot that lands makes up for the ones that missed, but the
  safe pick stays the better bet on average. A "sole correct caller" in a group of 4+ gets ×3.
  - In groups with fewer than 3 members, the global pick share is used instead. Otherwise a group
    of one would always earn the maximum.
  - The global league always uses the global share.
- **Lock.** One question per card at ×2, rising to ×3 the fewer people made that pick
  (`2 + 2 × max(0, 0.5 − share)`). No single pick is worth more than ×5 its base points
  (Bold Call × Lock × early bonus), so a blinder can win a week but not a whole season. A wrong Lock **costs points**, and the cost depends on
  how "safe" the locked pick was. This stops people farming safe Locks, like locking
  "No cash-in tonight" every single week.
  - Every option has its own base points, so likely outcomes are worth little and unlikely ones a
    lot. For a Money in the Bank cash-in: **Yes = 30, No = 3**.
  - Lock right → `2 × points`.
  - Lock wrong → `−max(5, penalty)`, where the penalty is set per option. "Safe" options carry big
    penalties. Locking cash-in "No" and being wrong = **−25**. Locking cash-in "Yes" and being
    wrong = −5.
  - Questions can be marked `lockable = false` when even that isn't enough, e.g. very lopsided
    show-level questions.
  - Bold Call already pushes safe picks toward ×1, because everyone makes them.
- **Void questions** (§8) score 0 for everyone. A Lock on a voided question is refunded, so you
  can't lose points to a cancellation.
- **Tie-breaks.** On a show leaderboard: more correct picks, then the bolder correct picks, then
  who submitted first.
- **Seasons.** Seasons are tied to the calendar, e.g. "Road to the big April show" and
  "Summer season". The season ranking uses total points. Missing a show is allowed, since there
  are too many shows to demand perfect attendance.

## 4. Question library (tailored to what is known)

The rule for every question is that it must resolve **objectively** from the final announced
result, using a **fixed list of options**. There are never free-text answers.

### 4.1 Generic (any match)
| Question | Options | Notes |
|---|---|---|
| Who wins? | Each competitor/team, "No winner" (draw/NC/double count-out) | Every match gets this |
| How does it end? | Pinfall · Submission · DQ/Count-out · No contest/Draw | Options adapt to the stipulation (§4.3) |
| Who scores the fall? (tag/multi-person) | Each eligible person | Only when the result reports it clearly |
| Title changes hands? | Yes / No | Title matches only |

### 4.2 Show-level questions
- Will the main event champion retain?
- How many title changes tonight? (0 / 1 / 2 / 3+)
- **Money in the Bank:** "Will the briefcase be cashed in tonight?" This is asked on *every*
  show while someone holds the contract. If yes: "Will the cash-in succeed?"
- Will a match end by DQ or count-out tonight? (Yes / No)
- Opening match winner, *if the opening match is confirmed*.

### 4.3 Stipulation-aware finish options
| Stipulation | Finish options |
|---|---|
| Standard | Pinfall · Submission · DQ/Count-out · No contest/Draw |
| No DQ / Street fight / Hardcore | Pinfall · Submission · Other (no DQ option) |
| Ladder (incl. Money in the Bank) | Winner only (finish is always the retrieval) |
| Cage | Pinfall · Submission · Escape |
| I Quit / Submission match | Winner only |
| Last Man Standing | Winner only |
| Elimination matches (Chamber, WarGames-style, survivor-style) | Winner · First eliminated · Who eliminates the most · Sole survivor (yes/no) |
| Ironman / time-limit falls matches | Winner · Total falls (bands) |
| Tournament (e.g. King/Queen tournaments) | Bracket picks per round · Overall winner (futures) |

### 4.4 Royal Rumble pack (also usable for other battle royals)
- **Winner.** Options are every announced entrant plus "Unannounced / surprise entrant".
  This options rule applies to every Rumble question that names a person.
- **First eliminated.**
- **Iron man / iron woman:** who lasts the longest.
- **Most eliminations.** Ties resolve as "all tied leaders count as correct".
- **Entrant #1 and #30.**
- **Winning entry number band:** 1–10 / 11–20 / 21–30.
- **Number of surprise entrants**, as bands (0–2 / 3–5 / 6+).
  - "Surprise" needs a strict definition. Proposed: an entrant not announced on the official card
    at lock time.
- **Fastest elimination** is not used, because it is too often disputed or unreported.
- Men's and women's Rumbles are separate packs.

### 4.5 Storyline-linked questions (the "ongoing product" layer)
These questions come from a small **Storyline State** table that the admin tool keeps up to date:
| State | Example questions it unlocks |
|---|---|
| Current champions (all major titles) | "Does X retain?" · "Champion after this PLE?" |
| Money in the Bank holders + days held | Cash-in question on every show · Futures: "Cashed in before the next big summer show?" |
| Rumble/tournament winners and the title shot they earned | "Which champion will the Rumble winner challenge?" (when the choice is pending) |
| Announced returns / injuries | "Will X appear on this show?" (only when a source can verify an appearance) |
| Factions | "Who wins the faction warfare match?" |
| Title reign lengths / streaks | "Does the streak end tonight?" |

### 4.6 Futures (long-range picks)
These open weeks early and pay more for calling them early:
- **In the MVP for the Royal Rumble.** "Who wins the men's/women's Rumble?" opens about 4 weeks before. Picks made earlier score up
  to ×1.5. You can change your pick, but a change resets the early bonus.
- "Who main-events night 1 of the biggest show of the year?"
- "Who holds the world title on [date]?"

### 4.7 Questions we deliberately do NOT ask
Anything subjective, or anything that results don't reliably report:
- "Will there be a heel/face turn?" Turns are subjective and a match of opinion.
- "Will X interfere?" Commonly asked, but reports differ. It's allowed **only** when phrased as
  "Will X appear during the match?" and the admin confirms it (§7.4).
- Crowd reactions, match ratings, match length to the minute, "best match".
- Anything that depends on backstage news or rumours.

## 5. Card lifecycle (tailoring as matches get confirmed)

```
draft → published → (updated N times) → locked → settling → settled (→ corrected)
```

- **Templates by show type.** A weekly TV card starts with 3–4 show-level questions plus any
  matches already announced. A PLE card is built match by match as the card fills in.
- **Adding questions** after publication is allowed until the lock. Players who have already
  picked get a "2 new questions on your card" notification. It is not a spoiler.
- **Changed match:** a participant is replaced, or a singles match becomes a triple threat.
  - If the options change, the question is reopened and existing picks for it are cleared, with
    a notification.
  - After the lock, the question is voided (§8).
- **Late-announced matches** that are added during the show are not added to the card.
- **Pre-show / kickoff matches** are included only if announced before the lock. They're marked
  with a "kickoff" badge.

## 6. Timing, lock rules and pre-taped shows

- All times are stored in UTC and shown in local time.
- **Lock time = the earliest moment the outcome could be known publicly.**
  - Live shows lock at the scheduled bell time.
  - **Pre-taped shows (rare) lock at the *taping* start time, not the air time.** Otherwise people
    could read spoilers and pick from them. The card shows "Taped show — picks close [time]".
    When the taping date isn't known, the card locks at the latest safe time we can verify, and
    the admin can bring the lock forward.
  - A show split across two tapings, e.g. one night recorded straight after another, locks at the
    first taping.
  - **Emergency early lock:** if spoilers leak before the lock, the admin can lock immediately.
- Locking is **enforced server-side**, not just in the app UI. Picks are rejected after the lock,
  and picks submitted within seconds of the lock use the server time.
- **Spoiler Shield** for people watching later (UK/Europe the next morning, or on replay):
  - Push notifications are neutral ("Results are in for your group").
  - Results, leaderboards and receipts are blurred until you tap reveal, per show.
  - There's a "spoiler-free mode" setting that keeps everything hidden until you open the show.

## 7. Automatic scoring with zero hallucinated results

**Principle:** scoring is 100% deterministic code that runs on **structured, verified results**.
No AI model ever decides a result on its own. If we can't verify a result, we wait.
Being late is better than being wrong.

### 7.1 The honest reality
There is no official, licensed, real-time wrestling results API. Results are published by
fan-maintained databases, encyclopedia pages and news sites' live results articles. So
"automatic" means **automatic collection, cross-checked between independent sources, settled by
rules**, with a human tap as the fallback, not the default.

### 7.2 Results pipeline
1. **Collect.** After the scheduled end time, poll 2–3 independent public results sources.
   Each source's terms and robots rules must be checked before it is used. Sources that offer an
   API are preferred.
2. **Extract.** Turn each source into the card's fixed options, e.g. "Match 3 → winner = option B,
   finish = Pinfall". Parsing is rule-based where possible. If an AI parser is used, it may only:
   - choose from the question's option list, never invent an answer;
   - quote the exact source sentence that supports the answer (stored as evidence);
   - return "unknown" when it isn't sure.
3. **Agree.** A question auto-settles **only if at least 2 independent sources agree** on the same
   option.
   - Any disagreement or "unknown" from a source → **manual queue**.
   - One source only → wait. Retry for a set window, then manual queue.
4. **Cool-down.** Results are held for a short window (about 30–60 min after the show ends) to
   catch reversed decisions and source edits.
5. **Settle.** The scoring function runs. Points are published and the receipts are generated.
6. **Audit trail.** Every settled answer stores its sources, evidence quotes, timestamps and who
   or what confirmed it.

### 7.3 Corrections
- If a result is wrong, the admin corrects it. The **whole card is automatically re-scored**,
  leaderboards are recomputed, and affected players get a "Score corrected" notice.
  - Nobody silently loses points.
  - Scores are always *derived* from picks + results, never stored as hand-edited totals, so
    re-scoring is always safe.
- Corrections are allowed for 7 days after a show. After that, results are final.

### 7.4 Admin-confirm-only questions
Some question types never auto-settle and always need one admin tap with the evidence shown:
"appears during the match", "number of surprise entrants", Money in the Bank cash-in on a TV show.
The admin screen shows the extracted answer and evidence side by side, so the tap is a check
rather than data entry.

### 7.5 The admin's job, realistically
- **Build cards:** templates make this about 10 minutes per PLE and about 3 for TV.
- **Keep Storyline State current:** a few taps a week.
- **Clear the manual queue:** usually empty, occasionally 1–2 taps.

## 8. Exceptions and edge cases (resolution rules)

| Situation | Rule |
|---|---|
| Match cancelled / doesn't happen | All questions about it are **voided**. Locks are refunded |
| Participant replaced after lock | Questions naming people are voided. Finish-type questions still stand if the match happens |
| Match becomes multi-person after lock | Winner question voided. Show-level questions stand |
| No contest / double count-out / draw / time-limit draw | Winner = "No winner". Finish = "No contest/Draw" |
| Decision reversed or match restarted | **Final official result at the end of the broadcast** counts |
| Post-show change (decision overturned next day) | Ignored. The end-of-broadcast result stands |
| Title vacated during the show | Title-change question = Yes only if a *new* champion is crowned. Otherwise void |
| Tag match "who scores the fall" with unclear reporting | Admin-confirm, or voided if the sources disagree |
| Rumble tie for most eliminations | All tied leaders count as correct |
| Rumble entrant eliminated but returns | Follow the official elimination order. The first official elimination counts |
| Surprise entrant / unannounced winner | Resolves to "Unannounced / surprise entrant" |
| Show cut short / broadcast ends early | Unplayed matches are voided |
| Show postponed | Card stays open. Lock moves to the new time and players are notified |
| Show cancelled | Whole card voided. It doesn't count toward season attendance |
| Spoilers leaked pre-lock | Admin emergency lock. If picks were clearly made from spoilers, the affected questions can be voided for everyone |
| Pick submitted at the exact lock second | Server timestamp decides |
| Player joins a group mid-season | Starts at 0. The season table can show points per show as an alternative ranking |
| Player in several groups | Same picks count in every group. You pick once per card |
| Group size changes after the lock (someone leaves) | The Bold Call share is frozen at the lock |
| Group of 1–2 people | Bold Call uses the global share (§3) |

## 9. Social features (MVP)

- Create a group, invite by link or code, and a QR code (reused from Matchday).
- Group reveal screen after the lock, showing the split per question.
- Leaderboards per show, per season and all time, per group plus global.
- Receipts share card.
- Light trash talk: one emoji reaction on someone's pick after the lock. No chat in the MVP.

## 10. Legal and branding guardrails

- Independent name, logo, colours and illustrations.
- No promotion logos, photos, footage, music, belt images or event logos. Event names appear in
  card titles only as plain text where needed.
- Wrestlers appear as **plain-text ring names** in answer options, used to state facts.
  No headshots.
- "Unofficial fan game. Not affiliated with any wrestling promotion" in the app, the store listing
  and the footer.
- Store listing keeps promotion names out of the title and keywords, to avoid app store rejection.
- **Free to play. No cash prizes, no paid entry, nothing that could be treated as betting.**
- Get a short legal review before launch.

## 11. MVP scope

**In:**
- Auth and profiles
- Groups and invites
- Cards with question templates (generic, stipulation-aware, Rumble pack, MITB cash-in)
- Picks and locking (incl. taping lock)
- Reveal screen
- Scoring with Bold Call and Lock
- Leaderboards
- Receipts
- Spoiler Shield
- Admin console: cards, storyline state, results queue, corrections
- Results pipeline with the 2-source agreement rule and a manual fallback

**Coverage at launch: WWE only. Raw (weekly), SmackDown (weekly) and every PLE.** The Royal Rumble
is the launch event, with Rumble futures live about 4 weeks before.

**Later:**
- Group-written custom questions
- Other promotions (not planned)
- F1 Teammate Wars mode
- Achievements
- Creator leagues (the paid tier)

## 12. Tech plan (separate app, Matchday-style stack)

- Expo + React Native Web + TypeScript, Supabase (Postgres + RLS + Edge Functions + cron),
  Netlify for web.
- Core tables:
  - `shows`, `cards`, `questions`, `options`, `picks`, `locks`
  - `results` (with `sources` + `evidence`), `scores` (derived view/materialised),
    `groups`, `memberships`
  - `storyline_state`, `roster` (names only), `audit_log`
- Scoring is a pure, heavily unit-tested function `score(card, picks, results) → points`. Every
  edge case in §8 gets a test.
- Lock enforcement via RLS + a `locks_at` check in the pick RPC.

## 13. Decisions made
- WWE only: Raw, SmackDown, PLEs.
- Rumble futures are in the MVP.
- A wrong Lock loses points, with the penalty scaled by how safe the locked option was (§3).
- The branding should make it obvious the app is for WWE fans, without using WWE trademarks as
  the app's name or logo (see §10).
  - "WWE", "Raw", "SmackDown" and event names are used as plain text to describe shows and cards,
    plus an "Unofficial" disclaimer.

## 14. Open questions
1. Final app name.
2. GitHub repo name.
3. Which results sources are acceptable after the ToS review?
