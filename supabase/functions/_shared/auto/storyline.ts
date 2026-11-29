/**
 * Keep champions and briefcase holders up to date from settled results — so cash-in questions
 * stop when someone cashes in, and the next card knows who the champion is. Only settled answers
 * are used; nothing is guessed.
 */
import { slug } from '../game/templates.ts';

export interface SettledQuestion {
  key: string;
  kind: string;
  matchKey: string | null;
  status: 'settled' | 'void' | 'open';
  correctKeys: string[];
  correctLabels: string[];
}

export interface StoryMatch {
  key: string;
  titleName: string | null;
  isTitleMatch: boolean;
  championSide: number | null;
  sides: { label: string }[];
}

export interface StoryRow {
  id: string;
  kind: 'champion' | 'mitb';
  title: string;
  holder: string;
  active: boolean;
}

export type StoryAction =
  | { type: 'new_champion'; title: string; holder: string; endIds: string[] }
  | { type: 'seed_champion'; title: string; holder: string }
  | { type: 'briefcase_used'; id: string; holder: string };

const sameTitle = (a: string, b: string) => slug(a).replace(/-?(championship|title|titles)$/, '') === slug(b).replace(/-?(championship|title|titles)$/, '');

export function storylineActions(questions: SettledQuestion[], matches: StoryMatch[], story: StoryRow[]): StoryAction[] {
  const out: StoryAction[] = [];
  const byKey = new Map(questions.map((q) => [q.key, q]));
  for (const m of matches) {
    if (!m.isTitleMatch || !m.titleName) continue;
    const change = byKey.get(`${m.key}:title_change`);
    const winner = byKey.get(`${m.key}:winner`);
    if (!change || change.status !== 'settled') continue;
    const current = story.filter((s) => s.kind === 'champion' && s.active && sameTitle(s.title, m.titleName!));
    if (change.correctKeys.includes('yes')) {
      // the new champion is the winner — only if the winner question settled to exactly one side
      if (winner?.status !== 'settled' || winner.correctLabels.length !== 1) continue;
      const holder = winner.correctLabels[0];
      if (!m.sides.some((s) => s.label === holder)) continue;
      out.push({ type: 'new_champion', title: m.titleName, holder, endIds: current.map((s) => s.id) });
    } else if (change.correctKeys.includes('no') && m.championSide != null && current.length === 0) {
      out.push({ type: 'seed_champion', title: m.titleName, holder: m.sides[m.championSide].label });
    }
  }
  for (const q of questions) {
    const mm = q.key.match(/^mitb:(.+):cash_in$/);
    if (!mm || q.status !== 'settled' || !q.correctKeys.includes('yes')) continue;
    const row = story.find((s) => s.kind === 'mitb' && s.active && slug(s.holder) === mm[1]);
    if (row) out.push({ type: 'briefcase_used', id: row.id, holder: row.holder });
  }
  return out;
}
