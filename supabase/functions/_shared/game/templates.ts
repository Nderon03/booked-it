/**
 * Question templates. A card is generated from what is known about a show: its announced matches
 * (with stipulations and title status), the Money in the Bank holders, and the Rumble entrants.
 * Re-running the generator after the card changes gives the same keys for unchanged questions,
 * so picks survive updates (see cardPlan.ts).
 */
import type { MatchDef, OptionDef, QuestionDef, ShowKind, Stipulation } from './types.ts';
import { isFieldMatch, isTeamElimination, matchType } from './matchTypes.ts';

export const SURPRISE_LABEL = 'Unannounced / surprise entrant';
export const SOMEONE_ELSE_LABEL = 'Someone else';
export const NO_WINNER_LABEL = 'No winner (draw / no contest)';

export function slug(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** lockPenalty: points lost if this answer is Locked and wrong — 0 for normal picks; only the
 *  "safe bet" answers (that would otherwise be free to Lock every week) cost anything. */
const opt = (label: string, points: number, lockPenalty = 0, extra: Partial<OptionDef> = {}): OptionDef => ({
  key: extra.key ?? slug(label),
  label,
  points,
  lockPenalty,
  ...extra,
});

/** Finish options depend on the match type. null = no finish question (one way to win). */
export function finishOptions(stip: Stipulation): OptionDef[] | null {
  switch (matchType(stip).finish) {
    case 'standard':
      return [opt('Pinfall', 10), opt('Submission', 20), opt('DQ / count-out', 30, 0, { key: 'dq' }), opt('Referee stoppage / other', 35, 0, { key: 'other' }), opt('No contest / draw', 40, 0, { key: 'nc' })];
    case 'no_dq':
      return [opt('Pinfall', 10), opt('Submission', 20), opt('Other', 35)];
    case 'cage':
      return [opt('Pinfall', 12), opt('Submission', 20), opt('Escape', 20)];
    case 'pin_sub':
      return [opt('Pinfall', 10), opt('Submission', 20), opt('Other', 35)];
    default:
      return null;
  }
}

function matchTitle(m: MatchDef): string {
  if (m.name) return m.name;
  return m.sides.map((s) => s.label).join(' vs ');
}

function rumblePack(m: MatchDef): QuestionDef[] {
  const t = m.name ?? 'Royal Rumble';
  const entrants = m.sides.flatMap((s) => s.names);
  const people = (points: number, surprise: number) => [
    ...entrants.map((n) => opt(n, points)),
    opt(SURPRISE_LABEL, surprise, 0, { key: 'surprise', isCatchAll: true }),
  ];
  const q = (kind: QuestionDef['kind'], prompt: string, options: OptionDef[], extra: Partial<QuestionDef> = {}): QuestionDef => ({
    key: `${m.key}:${kind}`,
    matchKey: m.key,
    kind,
    prompt,
    options,
    lockable: true,
    adminConfirmOnly: false,
    ...extra,
  });
  return [
    q('winner', `Who wins the ${t}?`, people(15, 40)),
    q('first_eliminated', `${t}: who is eliminated first?`, people(15, 25)),
    q('iron_man', `${t}: who lasts the longest? (Iron Man of the match)`, people(20, 30)),
    q('most_eliminations', `${t}: who gets the most eliminations? (ties: all leaders count)`, people(20, 30), { multiCorrect: true }),
    q('entrant_1', `${t}: who enters at #1?`, people(15, 25)),
    q('entrant_30', `${t}: who enters at #30?`, people(20, 30)),
    q('winner_entry_band', `${t}: what number does the winner enter at?`, [opt('#1–10', 15), opt('#11–20', 12), opt('#21–30', 10)], { adminConfirmOnly: true }),
    q('surprise_count', `${t}: how many unannounced entrants?`, [opt('0–2', 15), opt('3–5', 15), opt('6 or more', 20, 0, { key: '6-plus' })], { adminConfirmOnly: true }),
  ];
}

/**
 * The questions a match asks, from its type (see matchTypes.ts):
 * every match → who wins (+ title change if a title is on the line); then the type's own extras —
 * how it ends, who scores the fall, first eliminated, most eliminations, Iron Man, sole survivor.
 */
export function matchQuestions(m: MatchDef): QuestionDef[] {
  const type = matchType(m.stipulation);
  if (type.rumblePack) return rumblePack(m);
  const title = matchTitle(m);
  const multi = m.sides.length >= 3;
  const people = [...new Set(m.sides.flatMap((s) => s.names))];
  const teamsKnown = !isTeamElimination(m.stipulation) || m.sides.every((s) => s.names.length >= 2);
  const q = (kind: QuestionDef['kind'], prompt: string, options: OptionDef[], extra: Partial<QuestionDef> = {}): QuestionDef => ({ key: `${m.key}:${kind}`, matchKey: m.key, kind, prompt, options, lockable: true, adminConfirmOnly: false, ...extra });
  const personOptions = (points: number) => [...people.map((n) => opt(n, points)), ...(type.surprise ? [opt('Someone unannounced', points * 2, 0, { key: 'surprise', isCatchAll: true })] : [])];
  const out: QuestionDef[] = [];

  // who wins
  const field = isFieldMatch(m.stipulation);
  const winnerOptions = field ? personOptions(multi ? 15 : 10) : m.sides.map((s) => opt(s.label, multi ? 15 : 10));
  if (type.noWinner) winnerOptions.push(opt(NO_WINNER_LABEL, 30, 0, { key: 'no-winner' }));
  const winPrompt = m.stipulation === 'mitb_ladder' ? `${title}: who grabs the briefcase?` : isTeamElimination(m.stipulation) ? `${title}: which team wins?` : `${title}: who wins?`;
  out.push(q('winner', winPrompt, winnerOptions));

  // how it ends
  const finish = finishOptions(m.stipulation);
  if (finish) out.push(q('finish', `${title}: how does it end?`, finish));

  // who scores the fall (tag / multi-person / WarGames)
  const tagOrMulti = multi || m.sides.some((s) => s.names.length > 1);
  if ((type.extras.includes('fall') || (tagOrMulti && (m.stipulation === 'standard' || m.stipulation === 'no_dq' || m.stipulation === 'hell_in_a_cell'))) && people.length >= 2 && teamsKnown) {
    out.push(q('fall', `${title}: who scores the winning pin or submission? (void if there isn't one)`, people.map((n) => opt(n, 15))));
  }

  if (teamsKnown && people.length >= 2) {
    if (type.extras.includes('first_eliminated')) out.push(q('first_eliminated', `${title}: who is eliminated first?`, personOptions(15)));
    if (type.extras.includes('most_eliminations')) out.push(q('most_eliminations', `${title}: who gets the most eliminations? (ties: all leaders count)`, personOptions(20), { multiCorrect: true }));
    if (type.extras.includes('iron_man')) out.push(q('iron_man', `${title}: who lasts the longest?`, personOptions(20)));
    if (type.extras.includes('sole_survivor')) {
      // "Sole survivor? Yes — who, or No — more than one survives"
      out.push(q('sole_survivor', `${title}: is there a sole survivor?`, [...people.map((n) => opt(`Yes — ${n}`, 30, 0, { key: slug(n) })), opt('No — more than one survives', 10, 10, { key: 'no' })]));
    }
  }

  if (m.isTitleMatch) {
    out.push(q('title_change', `Does the ${m.titleName ?? 'title'} change hands?`, [opt('Yes — new champion', 20, 0, { key: 'yes' }), opt('No — champion retains', 5, 15, { key: 'no' })]));
  }
  return out;
}

export interface MitbHolder {
  name: string;
  /** e.g. "men's", "women's" — used in prompts */
  briefcase?: string | null;
}

export interface FuturesSpec {
  key: string;
  prompt: string;
  candidates: string[];
  /** the question (on the event's card) this future is settled from, e.g. "mens-rumble:winner" */
  mirrorQuestionKey?: string | null;
}

export interface ShowSpec {
  kind: ShowKind;
  matches: MatchDef[];
  mitbHolders?: MitbHolder[];
  futures?: FuturesSpec[];
}

export function showQuestions(spec: ShowSpec): QuestionDef[] {
  if (spec.kind === 'futures') {
    return (spec.futures ?? []).map((f) => ({
      key: `futures:${f.key}`,
      kind: 'futures_winner' as const,
      prompt: f.prompt,
      options: [...f.candidates.map((c) => opt(c, 25)), opt(SOMEONE_ELSE_LABEL, 50, 0, { key: 'someone-else', isCatchAll: true })],
      lockable: true,
      adminConfirmOnly: false,
      earlyBonus: true,
      derived: f.mirrorQuestionKey ? ('mirror' as const) : null,
    }));
  }

  const out: QuestionDef[] = spec.matches.flatMap(matchQuestions);

  const titleMatches = spec.matches.filter((m) => m.isTitleMatch && m.stipulation !== 'rumble');
  if (titleMatches.length >= 2) {
    const n = titleMatches.length;
    const options = [opt('None', 10, 10, { key: '0' }), opt('1', 15, 0, { key: '1' })];
    if (n >= 2) options.push(opt('2', 25, 0, { key: '2' }));
    if (n >= 3) options.push(opt('3 or more', 40, 0, { key: '3-plus' }));
    out.push({ key: 'show:title_changes_count', kind: 'title_changes_count', prompt: 'How many of the announced title matches end with a new champion?', options, lockable: true, adminConfirmOnly: false, derived: 'title_changes_count' });
  }

  const withFinish = spec.matches.filter((m) => finishOptions(m.stipulation)?.some((o) => o.key === 'dq'));
  if (withFinish.length >= 2) {
    out.push({
      key: 'show:any_dq',
      kind: 'any_dq',
      prompt: 'Will any announced match end by DQ or count-out?',
      options: [opt('Yes', 20, 0, { key: 'yes' }), opt('No', 5, 15, { key: 'no' })],
      lockable: true,
      adminConfirmOnly: false,
      derived: 'any_dq',
    });
  }

  for (const h of spec.mitbHolders ?? []) {
    const k = slug(h.name);
    const brief = (h.briefcase ?? '').replace(/\s*briefcase\s*$/i, '').trim();
    const who = brief ? `${h.name} (${brief} briefcase)` : h.name;
    out.push({
      key: `mitb:${k}:cash_in`,
      kind: 'mitb_cash_in',
      prompt: `Will ${who} cash in Money in the Bank tonight?`,
      // "No" is right almost every week, so it pays little and a wrong Lock on it hurts.
      options: [opt('Yes', 30, 0, { key: 'yes' }), opt('No', 3, 25, { key: 'no' })],
      lockable: true,
      adminConfirmOnly: false, // read from results: two full reports must agree
    });
    out.push({
      key: `mitb:${k}:cash_in_success`,
      kind: 'mitb_cash_in_success',
      prompt: `If ${h.name} cashes in tonight, do they win the title? (void if no cash-in)`,
      options: [opt('Yes', 10, 0, { key: 'yes' }), opt('No', 30, 0, { key: 'no' })],
      lockable: true,
      adminConfirmOnly: false,
    });
  }
  return out;
}
