#!/usr/bin/env node
/**
 * DEEP CUT question bank builder.
 *   node scripts/deepcut/build.mjs <folder of Wikipedia HTML from fetch.sh>
 * Writes supabase/deepcut_bank.sql (people + "name one…" questions, every answer traced to a page).
 * The logic lives in bank.mjs (also run in the cloud by the deepcut-bank function).
 */
import fs from 'node:fs';
import path from 'node:path';
import { buildBank } from '../../supabase/functions/deepcut-bank/bank.mjs';

const dir = process.argv[2];
if (!dir) { console.error('usage: build.mjs <html dir>'); process.exit(1); }
let bank;
try {
  bank = buildBank((f) => fs.readFileSync(path.join(dir, f + '.html'), 'utf8'));
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
const out = path.join(path.dirname(new URL(import.meta.url).pathname), '../../supabase/deepcut_bank.sql');
fs.writeFileSync(out, bank.sql);
console.log(`people ${bank.people} (used ${bank.used}), questions ${bank.questions}`, bank.by);
if (process.env.DEBUG) for (const x of bank.report) console.log(x.difficulty.padEnd(6), String(x.n).padStart(3), x.prompt, '→', x.names.slice(0, 6).join(', '));
