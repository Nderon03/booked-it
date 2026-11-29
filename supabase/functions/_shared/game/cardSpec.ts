/** Database rows → the ShowSpec the templates understand (shared by the admin app and functions). */
import type { ShowSpec } from './templates.ts';
import type { MatchDef, ShowKind, Side, Stipulation } from './types.ts';

export interface MatchRow {
  key: string;
  sort: number;
  stipulation: string;
  name: string | null;
  sides: Side[];
  title_name: string | null;
  is_title_match: boolean;
  is_kickoff: boolean;
  champion_side?: number | null;
  mirror_question_key?: string | null;
}

export interface StorylineRow {
  kind: 'champion' | 'mitb';
  title: string;
  holder: string;
  active: boolean;
}

export function specFromRows(kind: ShowKind, matches: MatchRow[], storyline: StorylineRow[]): ShowSpec {
  const sorted = [...matches].sort((a, b) => a.sort - b.sort);
  if (kind === 'futures') {
    return {
      kind,
      matches: [],
      futures: sorted.map((m) => ({
        key: m.key,
        prompt: m.name ?? 'Who wins?',
        candidates: m.sides.flatMap((s) => s.names),
        mirrorQuestionKey: m.mirror_question_key ?? null,
      })),
    };
  }
  // a Rumble with fewer than two announced entrants has nothing to ask yet
  const usable = sorted.filter((m) => m.sides.length >= 2 || (m.stipulation !== 'rumble' && m.sides.length >= 2));
  const defs: MatchDef[] = usable.map((m) => ({
    key: m.key,
    stipulation: m.stipulation as Stipulation,
    sides: m.sides,
    name: m.name,
    titleName: m.title_name,
    isTitleMatch: m.is_title_match,
    isKickoff: m.is_kickoff,
    championSide: m.champion_side ?? null,
  }));
  return {
    kind,
    matches: defs,
    // Money in the Bank questions appear on every show while someone holds a briefcase
    mitbHolders: storyline.filter((s) => s.kind === 'mitb' && s.active).map((s) => ({ name: s.holder, briefcase: s.title })),
  };
}

/** Parse "A vs B", "A & B vs C & D", "A vs B vs C" into sides. Team names: "The Crew (A & B)". */
export function parseSides(text: string): Side[] {
  return text
    .split(/\s+vs\.?\s+/i)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const team = chunk.match(/^(.+?)\s*\((.+)\)$/);
      if (team) return { label: team[1].trim(), names: team[2].split(/\s*(?:&|,| and )\s*/i).filter(Boolean) };
      const names = chunk.split(/\s*&\s*/).filter(Boolean);
      return { label: chunk, names };
    });
}

/** One name per line or comma → single-person sides (Rumble entrants, futures candidates). */
export function parseEntrants(text: string): Side[] {
  return text
    .split(/\n|,/)
    .map((n) => n.trim())
    .filter(Boolean)
    .map((n) => ({ label: n, names: [n] }));
}
