/** Did you top a table? Nobody had more points than you, and you scored. A shared top counts. */
export function toppedBy(rows: { user_id: string; points: number }[], me: string): boolean {
  const mine = rows.find((r) => r.user_id === me);
  if (!mine || mine.points <= 0) return false;
  return rows.every((r) => r.points <= mine.points);
}
