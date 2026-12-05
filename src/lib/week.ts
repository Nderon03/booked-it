/** Week maths for "Your week" (pure, see __tests__/week.test.ts). The same file in all three apps. */
/** Monday 00:00 (local) of the week before this one, and of this one. */
export function lastWeek(now = new Date()): { from: number; to: number; key: string } {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const to = d.getTime();
  const from = new Date(d).setDate(d.getDate() - 7);
  const f = new Date(from);
  return { from, to, key: `${f.getFullYear()}-${f.getMonth() + 1}-${f.getDate()}` };
}
