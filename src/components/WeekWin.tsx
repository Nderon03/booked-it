/**
 * Won a show? The next time you open the app, you hoist the belt. Checks the last settled show
 * you can see (Spoiler Shield respected) against everyone and each of your groups; shown once per
 * win, on this device.
 */
import React, { useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { q } from '@/lib/api';
import { useMyGroups } from '@/lib/data';
import { useCareer, useVisibleGlobalScores } from '@/lib/social';
import { lookFor } from '@/lib/cosmetics';
import { toppedBy } from '@/lib/weekwin';
import { useAuth } from '@/providers/AuthProvider';
import { Belt } from './Art';
import { TrophyLift } from './TrophyLift';
import { c } from '@/theme/tokens';

const SEEN = (uid: string) => `trophy-lift:${uid}`;

export function WeekWin() {
  const { profile, userId } = useAuth();
  const career = useCareer(userId ?? undefined);
  const { rows: visible, shows } = useVisibleGlobalScores();
  const groups = useMyGroups();
  // the latest settled show that's in your (spoiler-safe) rows
  const last = useMemo(() => {
    const seen = new Set(visible.map((r) => r.show_id));
    return [...shows].filter((s) => s.status === 'settled' && seen.has(s.id)).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)).pop();
  }, [visible, shows]);
  const scores = useQuery({
    queryKey: ['show-win', last?.id],
    enabled: !!last && !!userId,
    staleTime: 5 * 60_000,
    queryFn: () => q<{ user_id: string; group_id: string | null; points: number }[]>(supabase.from('scores').select('user_id, group_id, points').eq('show_id', last!.id)),
  });
  const win = useMemo(() => {
    if (!scores.data || !groups.data || !userId || !last) return null;
    const by = new Map<string, { user_id: string; points: number }[]>();
    for (const r of scores.data) {
      const k = r.group_id ?? 'all';
      by.set(k, [...(by.get(k) ?? []), { user_id: r.user_id, points: Number(r.points) }]);
    }
    // groups first (that's where the bragging is), then everyone
    const tables = [...groups.data.map((g) => ({ id: g.id, name: g.name })), { id: 'all', name: 'everyone' }];
    for (const t of tables) {
      const rows = by.get(t.id) ?? [];
      if (rows.length < 2 || !toppedBy(rows, userId)) continue;
      const mine = rows.find((r) => r.user_id === userId)!;
      return { key: `${last.id}:${t.id}`, table: t.name, points: mine.points, shared: rows.filter((r) => r.points === mine.points).length > 1, show: last.title };
    }
    return null;
  }, [scores.data, groups.data, userId, last]);

  const [show, setShow] = useState<typeof win>(null);
  useEffect(() => {
    if (!win || !userId) return;
    AsyncStorage.getItem(SEEN(userId)).then((seen) => { if (seen !== win.key) setShow(win); }).catch(() => {});
  }, [win, userId]);

  if (!show || !profile) return null;
  const close = () => { AsyncStorage.setItem(SEEN(userId!), show.key).catch(() => {}); setShow(null); };
  const look = lookFor(profile, career.level.level, career.earned, career.eventTier);
  return (
    <TrophyLift
      kicker={show.shared ? 'CO-CHAMPIONS' : 'AND NEW'}
      title={`You won ${show.show}`}
      sub={`${show.shared ? 'Joint top' : 'Top'} of ${show.table === 'everyone' ? 'the whole roster' : show.table} with ${show.points} pts`}
      cta="Raise the gold"
      trophy={<Belt look={look} label={profile.display_name} width={260} />}
      colors={[c.gold, c.primary, '#FFFFFF', look.color.colors[0], look.color.colors[1]]}
      onClose={close}
    />
  );
}
