/** "Updated just now" / "Updated 3 min ago" / "Updated 2 hr ago", for live data. */
export function updatedAgo(at: number, now: number): string {
  if (!at) return '';
  const min = Math.floor(Math.max(0, now - at) / 60_000);
  if (min < 1) return 'Updated just now';
  if (min < 60) return `Updated ${min} min ago`;
  return `Updated ${Math.floor(min / 60)} hr ago`;
}
