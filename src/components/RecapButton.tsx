/** "Your season": opens the shareable recap for the current season. */
import React, { useMemo, useState } from 'react';
import { useLeagueScores, useMyGroups, useReveals, useSeasons } from '@/lib/data';
import { useCareer, useVisibleGlobalScores } from '@/lib/social';
import { hiddenShows, standings } from '@/lib/leaderboard';
import { lookFor } from '@/lib/cosmetics';
import { ordinal, recapNumbers } from '@/lib/recap';
import { useAuth } from '@/providers/AuthProvider';
import { Mask, Medallion } from './Art';
import { SeasonRecap, type Recap } from './SeasonRecap';
import { Button } from './ui';
import { c } from '@/theme/tokens';

export function RecapButton() {
  const { profile, userId } = useAuth();
  const [open, setOpen] = useState(false);
  const seasons = useSeasons();
  const career = useCareer(userId ?? undefined);
  const { rows, shows } = useVisibleGlobalScores();
  const reveals = useReveals();
  const groups = useMyGroups();
  const group = [...(groups.data ?? [])].sort((a, b) => b.members - a.members)[0];
  const gscores = useLeagueScores(open ? group?.id : undefined);
  const nowIso = new Date().toISOString();
  const season = (seasons.data ?? []).find((s) => s.starts_at <= nowIso && nowIso < s.ends_at) ?? (seasons.data ?? []).slice(-1)[0];

  const recap = useMemo((): Recap | null => {
    if (!profile || !userId || !season) return null;
    const range = { from: season.starts_at, to: season.ends_at };
    const inSeason = new Set(shows.filter((s) => s.starts_at >= range.from && s.starts_at < range.to).map((s) => s.id));
    const titles = new Map(shows.map((s) => [s.id, s.title]));
    const n = recapNumbers(rows, inSeason);
    const hidden = hiddenShows(shows, reveals.data ?? new Set(), profile.spoiler_free !== false);
    const rankIn = (t: { userId: string; points: number }[]) => {
      const me = t.find((r) => r.userId === userId);
      return me ? t.filter((r) => r.points > me.points).length + 1 : null;
    };
    const table = standings({ scores: rows, shows, hiddenShowIds: hidden, range, onlyShowId: null });
    const gtable = gscores.data ? standings({ scores: gscores.data, shows, hiddenShowIds: hidden, range, onlyShowId: null }) : [];
    const rank = rankIn(table);
    const grank = group && gtable.length ? rankIn(gtable) : null;
    const moments: Recap['moments'] = [];
    if (n.bestShow) moments.push({ icon: 'mic', title: `${titles.get(n.bestShow.id) ?? 'A show'}: ${n.bestShow.points} pts`, detail: 'Your best show' });
    if (n.boldest) moments.push({ icon: 'flash', title: `Only ${Math.max(1, Math.round(n.boldest.share * 100))}% saw it coming`, detail: `Your boldest call, ${titles.get(n.boldest.show) ?? 'this season'}` });
    if (n.locksLanded) moments.push({ icon: 'lock-closed', title: `${n.locksLanded} Lock${n.locksLanded === 1 ? '' : 's'} landed`, detail: 'Your surest calls, cashed in' });
    else if (career.stats.showWins) moments.push({ icon: 'star', title: `${career.stats.showWins} show win${career.stats.showWins === 1 ? '' : 's'}`, detail: 'Topped everyone on a card' });
    return {
      brand: 'BOOKED IT',
      season: season.name.toUpperCase(),
      ongoing: Date.parse(season.ends_at) > Date.now(),
      name: profile.display_name,
      position: rank ? { big: ordinal(rank), line: `of ${table.length.toLocaleString()} on the roster` } : null,
      also: grank && group ? `${ordinal(grank)} of ${gtable.length} in ${group.name}` : null,
      stats: [
        { label: 'Points', value: String(table.find((r) => r.userId === userId)?.points ?? n.points) },
        { label: 'Accuracy', value: `${Math.round(n.accuracy * 100)}%` },
        { label: 'Bold calls', value: String(n.boldCalls) },
        { label: career.level.title, value: `Level ${career.level.level}` },
      ],
      moments,
      footer: 'Call every match. Free to play.',
      colors: [c.primary, '#140708', c.gold],
    };
  }, [profile, userId, season, shows, rows, reveals.data, gscores.data, group, career.stats, career.level]);

  if (!profile) return null;
  const look = lookFor(profile, career.level.level, career.earned, career.eventTier);
  return (
    <>
      <Button variant="secondary" icon="images-outline" title="Your season, as a story" onPress={() => setOpen(true)} />
      {open && recap ? (
        <SeasonRecap r={recap} hero={look.art.key === 'mask' ? <Mask look={look} size={132} /> : <Medallion look={look} label="" size={128} />} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
