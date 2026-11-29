import fs from 'fs';
import path from 'path';
import { exactPerson, norm, rarity, rarityLabel, searchPeople, shareText, splashPlan, type Person } from '../logic';

const people: Person[] = [
  { id: 'dwayne johnson', name: 'The Rock', aliases: ['dwayne johnson', 'rock', 'rocky maivia'] },
  { id: 'randy orton', name: 'Randy Orton', aliases: ['randy orton'] },
  { id: 'randy savage', name: 'Randy Savage', aliases: ['randy savage', 'macho man randy savage'] },
  { id: 'bret hart', name: 'Bret Hart', aliases: ['bret hart', 'bret hitman hart'] },
  { id: 'andre the giant', name: 'André the Giant', aliases: ['andre the giant'] },
];

test('norm matches the server rules: case, accents, punctuation, a leading "The"', () => {
  expect(norm('  The ROCK!! ')).toBe('rock');
  expect(norm('André the Giant')).toBe('andre the giant');
  expect(norm('Bret "Hitman" Hart')).toBe('bret hitman hart');
  expect(norm('Rock & Sock')).toBe('rock and sock');
});

test('every name in the generated bank is already normalised the way the app normalises', () => {
  const bank = fs.readFileSync(path.join(__dirname, '../../../supabase/deepcut_bank.sql'), 'utf8');
  const arrays = [...bank.matchAll(/^\('(?:[^']|'')*', '(?:[^']|'')*', array\[([^\]]*)\]/gm)].map((m) => m[1]);
  expect(arrays.length).toBeGreaterThan(300);
  for (const a of arrays.flatMap((x) => x.split("','").map((s) => s.replace(/^'|'$/g, '').replace(/''/g, "'")))) expect(norm(a)).toBe(a);
});

test('type-ahead: prefix beats contains, ring names work, results are alphabetical not by fame', () => {
  expect(searchPeople(people, 'ran').map((p) => p.name)).toEqual(['Randy Orton', 'Randy Savage']);
  expect(searchPeople(people, 'macho').map((p) => p.name)).toEqual(['Randy Savage']);
  expect(searchPeople(people, 'rocky')[0].name).toBe('The Rock');
  expect(searchPeople(people, 'andre')[0].name).toBe('André the Giant');
  expect(searchPeople(people, 'r')).toEqual([]);
  expect(exactPerson(people, 'the rock')?.id).toBe('dwayne johnson');
  expect(exactPerson(people, 'randy')).toBeNull();
});

test('rarity drives the splash: rarer = taller ladder, bigger jump, more flashes', () => {
  expect(rarity(10)).toBe(0);
  expect(rarity(100)).toBe(1);
  expect(rarity(200, true)).toBe(1);
  const [chalk, deep] = [splashPlan(rarity(15), true), splashPlan(rarity(95), true)];
  expect(deep.ladderRungs).toBeGreaterThan(chalk.ladderRungs);
  expect(deep.jump).toBeGreaterThan(chalk.jump);
  expect(deep.flashes).toBeGreaterThan(chalk.flashes * 4);
  expect(splashPlan(0, false).flashes).toBe(1);
  // the effects stack up tier by tier
  const tiers = [0.05, 0.3, 0.5, 0.8, 0.95].map((r) => splashPlan(r, true));
  expect(tiers.map((t) => t.tier)).toEqual([0, 1, 2, 3, 4]);
  expect(tiers.map((t) => t.cheerRows)).toEqual([0, 2, 4, 6, 6]);
  expect(tiers.map((t) => t.shockwave)).toEqual([false, false, true, true, true]);
  expect(tiers[4].confetti).toBeGreaterThan(0);
  expect(tiers[3].confetti).toBe(0);
  expect(tiers[3].whiteout).toBeGreaterThan(tiers[2].whiteout);
  expect(splashPlan(1, false)).toMatchObject({ tier: -1, cheerRows: 0, splinters: 0, confetti: 0 });
  expect(rarityLabel(0.95, true)).toBe('The deepest cut');
  expect(rarityLabel(0.05, true)).toBe('Chalk');
  expect(rarityLabel(1, false)).toBe('Botched');
});

test('share text gives nothing away', () => {
  const t = shareText({ day: '2026-11-29', total: 412, beaten: 30, players: 41, questions: [
    { slot: 1, difficulty: 'easy', prompt: 'p', bonus: false, pool: 9, mine: { name: 'Bret Hart', correct: true, points: 95, share: 0.02 }, top: null, deepest: null, source: '' },
    { slot: 2, difficulty: 'easy', prompt: 'p', bonus: false, pool: 9, mine: { name: 'x', correct: false, points: 0, share: null }, top: null, deepest: null, source: '' },
    { slot: 3, difficulty: 'easy', prompt: 'p', bonus: false, pool: 9, mine: null, top: null, deepest: null, source: '' },
  ] }, 'https://example.test/deep-cut');
  expect(t).toBe('DEEP CUT 29 Nov\n🟪🟥⬛\n412 pts · beat 75% of players\nhttps://example.test/deep-cut');
  expect(t).not.toMatch(/Bret/);
});
