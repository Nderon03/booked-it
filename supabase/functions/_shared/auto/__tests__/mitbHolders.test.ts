import fs from 'fs';
import path from 'path';
import { currentHolders, holderChanges } from '../mitbHolders.ts';

const html = fs.readFileSync(path.join(__dirname, 'fixtures-mitb.html'), 'utf8');

test('finds the current briefcase holder from the real Wikipedia tables', () => {
  const r = currentHolders(html)!;
  expect(r.holders).toEqual([{ name: 'Penta', briefcase: "men's" }]); // Tiffany Stratton cashed in at Crown Jewel 2026
  expect(r.cashedIn).toBeGreaterThan(30);
});

test('a page that looks wrong changes nothing', () => {
  expect(currentHolders('<html><p>Rate limited</p></html>')).toBeNull();
});

test('adds new holders, retires only the ones autopilot added', () => {
  const active = [
    { id: '1', holder: 'Tiffany Stratton', title: "women's briefcase", auto: true },
    { id: '2', holder: 'Someone Admin Added', title: "men's briefcase", auto: false },
  ];
  expect(holderChanges([{ name: 'Penta', briefcase: "men's" }], active)).toEqual({ add: [{ name: 'Penta', briefcase: "men's" }], retire: ['1'] });
  expect(holderChanges([{ name: 'Penta', briefcase: "men's" }], [{ id: '3', holder: 'PENTA', title: 'x', auto: false }])).toEqual({ add: [], retire: [] });
});
