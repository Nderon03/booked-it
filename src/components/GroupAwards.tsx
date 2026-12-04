/**
 * A group's awards night, once a season is over (every show in it settled, and with Spoiler
 * Shield on, revealed). Stays up for 60 days after the season ends.
 */
import React, { useMemo } from 'react';
import { View } from 'react-native';
import { seasonAwards } from '@/lib/awards';
import { standings } from '@/lib/leaderboard';
import type { ScoreRow, Season, Show } from '@/lib/types';
import { AwardsNightButton, type NightAward } from './AwardsNight';
import { P, SectionHeader } from './ui';
import { c, space } from '@/theme/tokens';

const COLOR: Record<string, string> = { champion: c.gold, lock: c.gold, bold: c.primary, perfect: c.good, night: c.futures, sharp: c.smackdown, spoon: c.bronze };
const SHOW_FOR = 60 * 86400e3;

export function GroupAwards({ groupId, groupName, scores, shows, hidden, seasons, nameOf }: {
  groupId: string; groupName: string; scores: ScoreRow[]; shows: Show[]; hidden: Set<string>; seasons: Season[]; nameOf: (id: string) => string;
}) {
  const now = Date.now();
  const season = seasons.filter((s) => Date.parse(s.ends_at) <= now).slice(-1)[0];
  const result = useMemo(() => {
    if (!season || now - Date.parse(season.ends_at) > SHOW_FOR) return null;
    const inSeason = shows.filter((s) => !s.cancelled && s.starts_at >= season.starts_at && s.starts_at < season.ends_at);
    if (!inSeason.length) return null;
    if (inSeason.some((s) => s.status !== 'settled')) return null;
    if (inSeason.some((s) => hidden.has(s.id))) return 'hidden' as const;
    const ids = new Set(inSeason.map((s) => s.id));
    const rows = scores.filter((r) => ids.has(r.show_id));
    const table = standings({ scores: rows, shows: inSeason, hiddenShowIds: hidden, range: null });
    return seasonAwards(rows, new Map(table.map((t) => [t.userId, t.points])));
  }, [season, shows, hidden, scores, now]);
  if (!season || !result) return null;
  if (result === 'hidden') {
    return (
      <View style={{ gap: space(2) }}>
        <SectionHeader title={`${season.name} awards`} />
        <P muted style={{ fontSize: 13 }}>The awards night is ready. Reveal the last shows of the season to watch it.</P>
      </View>
    );
  }
  if (!result.length) return null;
  const awards: NightAward[] = result.map((a) => ({ ...a, winners: a.winners.map(nameOf), color: COLOR[a.key] ?? c.gold }));
  return (
    <View style={{ gap: space(3) }}>
      <SectionHeader title={`${season.name} awards`} />
      <AwardsNightButton storageKey={`awards-night:${groupId}:${season.id}`} heading={`${season.name} awards`} group={groupName} awards={awards} />
    </View>
  );
}
