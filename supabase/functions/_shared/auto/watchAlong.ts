/**
 * Watch-along: once a match's winner is confirmed during the show, each group that had at least
 * two people pick it hears how the group did ("3 of 5 called it"). Each person hears about a
 * match once, from their biggest group, and only if Spoiler Shield is off.
 */
export interface GroupCall { groupId: string; groupName: string; right: number; total: number; users: string[] }

export function groupCalls(p: {
  correctOptionIds: string[];
  picks: { user_id: string; option_id: string }[];
  memberships: { group_id: string; user_id: string }[];
  groupNames: Map<string, string>;
  /** people who said they don't mind spoilers */
  spoilerOk: Set<string>;
}): GroupCall[] {
  const picked = new Map(p.picks.map((x) => [x.user_id, x.option_id]));
  const byGroup = new Map<string, string[]>();
  for (const m of p.memberships) if (picked.has(m.user_id)) byGroup.set(m.group_id, [...(byGroup.get(m.group_id) ?? []), m.user_id]);
  const groups = [...byGroup.entries()].filter(([, us]) => us.length >= 2).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const told = new Set<string>();
  const out: GroupCall[] = [];
  for (const [groupId, us] of groups) {
    const users = us.filter((u) => p.spoilerOk.has(u) && !told.has(u));
    users.forEach((u) => told.add(u));
    if (!users.length) continue;
    const right = us.filter((u) => p.correctOptionIds.includes(picked.get(u)!)).length;
    out.push({ groupId, groupName: p.groupNames.get(groupId) ?? 'Your group', right, total: us.length, users });
  }
  return out;
}

export function groupCallMessage(c: GroupCall, match: string): { title: string; body: string } {
  const body = c.right === c.total ? `All ${c.total} of you called it.` : c.right === 0 ? `None of the ${c.total} of you called it.` : `${c.right} of ${c.total} called it.`;
  return { title: `${c.groupName}: ${match}`, body: `${body} Tap to see who.` };
}
