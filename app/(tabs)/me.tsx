import React, { useEffect, useMemo, useState } from 'react';
import { AppearancePicker } from '@/components/AppearancePicker';
import { Pressable, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { useHeadToHeadWins, useLeagueScores, useReveals, useShows } from '@/lib/data';
import { hiddenShows } from '@/lib/leaderboard';
import { badgesFor, levelFor, statsFor, RUNGS, XP_PER_BOLD_CALL, XP_PER_CORRECT_LOCK, XP_PER_SHOW, type Badge } from '@/lib/progress';
import { useDeepCutStats } from '@/deepcut/api';
import { weeklyStreak } from '@/lib/engagement';
import { usernameAvailable } from '@/lib/auth';
import { usernameProblem } from '@/lib/validation';
import { Button, Card, Disclaimer, ErrorText, Input, Label, P, Pill, Row, Screen, SectionHeader, Segmented, Strong } from '@/components/ui';
import { ReminderSetting, SoundSetting } from '@/components/AppSettings';
import { Ladder } from '@/components/Ladder';
import { CardEditor } from '@/components/CardEditor';
import { PlayerAvatar } from '@/components/PlayerCard';
import { SHOWCASE_MAX, lookFor, shownBadges, type CardChoices } from '@/lib/cosmetics';
import { useCareer, useFriendships } from '@/lib/social';
import { RecapButton } from '@/components/RecapButton';
import { ShareCardButton } from '@/components/ShareCardButton';
import { CollectionButton } from '@/components/Collection';
import { OtherGames, SportsBrain } from '@/components/SportsBrain';
import { HowItWorksButton } from '@/components/Intro';
import { collectionFor } from '@/lib/collection';
import { PlayerCard } from '@/components/PlayerCard';
import { useAuth } from '@/providers/AuthProvider';
import { c, font, radius, space } from '@/theme/tokens';

type MeTab = 'profile' | 'badges' | 'settings';
// kept outside the screen so switching light/dark (which remounts the app) leaves you where you were
let lastTab: MeTab = 'profile';

export default function Me() {
  const { profile, profileError, refreshProfile, signOut, userId, session } = useAuth();
  const globalAll = useLeagueScores('global');
  const shows = useShows();
  const reveals = useReveals();
  // Spoiler Shield: shows you haven't revealed don't count towards XP or stats yet
  const hidden = useMemo(() => hiddenShows(shows.data ?? [], reveals.data ?? new Set(), profile?.spoiler_free !== false), [shows.data, reveals.data, profile?.spoiler_free]);
  const global = { data: (globalAll.data ?? []).filter((r) => !hidden.has(r.show_id)) };
  const myHidden = (globalAll.data ?? []).filter((r) => r.user_id === userId && hidden.has(r.show_id)).length;
  const [name, setName] = useState(profile?.display_name ?? '');
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const [showXpHelp, setShowXpHelp] = useState(false);
  const [uname, setUname] = useState(profile?.username ?? '');
  const [unameNote, setUnameNote] = useState<string | null>(null);
  useEffect(() => setUname(profile?.username ?? ''), [profile?.username]);
  async function saveUsername() {
    const problem = usernameProblem(uname);
    if (problem) return setUnameNote(problem);
    if (uname.toLowerCase() === (profile?.username ?? '').toLowerCase()) return;
    if (!(await usernameAvailable(uname).catch(() => false))) return setUnameNote('That username is taken');
    setUnameNote(null);
    await save({ username: uname } as never);
  }
  useEffect(() => setName(profile?.display_name ?? ''), [profile?.display_name]);

  const stats = useMemo(() => statsFor(userId ?? '', global.data ?? []), [userId, global.data]);
  const level = levelFor(stats.xp);
  const [tab, setTabState] = useState<MeTab>(lastTab);
  const setTab = (t: MeTab) => { lastTab = t; setTabState(t); };
  const streak = weeklyStreak(userId ?? '', global.data, shows.data ?? [], new Date());
  const dcStats = useDeepCutStats();
  const h2h = useHeadToHeadWins(shows.data);
  const badges = useMemo(
    () => badgesFor(userId ?? '', global.data ?? [], { showStart: new Map((shows.data ?? []).map((x) => [x.id, x.starts_at])), weekStreakBest: streak.best, deepcut: dcStats.data ?? null, headToHeadWins: h2h.data ?? 0 }),
    [userId, global.data, shows.data, streak.best, dcStats.data, h2h.data],
  );
  const earned = badges.filter((b) => b.earned).length;
  const friends = useFriendships();
  const career = useCareer(userId ?? undefined);
  const showcase = profile?.showcase ?? [];
  const look = lookFor(profile, level.level, [...badges, ...career.occasions], career.eventTier);
  const cardChoices: CardChoices = { card_color: profile?.card_color ?? null, card_emblem: profile?.card_emblem ?? null, catchphrase: profile?.catchphrase ?? null, fav_wrestler: profile?.fav_wrestler ?? null, card_art: profile?.card_art ?? null, card_pattern: profile?.card_pattern ?? null, card_effect: profile?.card_effect ?? null, card_title: profile?.card_title ?? null };
  async function saveCard(patch: CardChoices | { showcase: string[] }) {
    const { error } = await supabase.from('profiles').update(patch as never).eq('id', userId!);
    if (error) throw error;
    await refreshProfile();
  }

  async function save(patch: { display_name?: string; spoiler_free?: boolean; name_set?: boolean; username?: string }) {
    setSaving(true); setError(null);
    const { error } = await supabase.from('profiles').update(patch).eq('id', userId!);
    setSaving(false);
    if (error) setError(error); else refreshProfile();
  }

  return (
    <Screen>
      {profileError ? (
        <Card tone="bad">
          <Strong>Your profile didn’t load</Strong>
          <P muted style={{ fontSize: 14 }}>{(profileError as Error).message ?? String(profileError)}</P>
          <Row>
            <Button small variant="secondary" icon="refresh" title="Try again" onPress={() => refreshProfile()} />
            <Button small variant="ghost" title="Sign out and back in" onPress={signOut} />
          </Row>
        </Card>
      ) : null}
      {/* who you are */}
      <Row gap={4}>
        <Pressable onPress={() => userId && router.push(`/player/${userId}`)} accessibilityRole="link" accessibilityLabel="See your card as others do">
          <PlayerAvatar name={profile?.display_name ?? '?'} look={look} level={level.level} size={64} />
        </Pressable>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 28, color: c.text }} numberOfLines={1}>{profile?.display_name}</Text>
          {profile?.username ? <P muted style={{ fontSize: 14 }}>@{profile.username}</P> : null}
          <Pill label={`Level ${level.level} · ${level.title}`} icon="ribbon-outline" color={c.gold} />
        </View>
      </Row>

      {profile?.is_admin ? (
        <Card tone="gold" onPress={() => router.push('/admin')} style={{ paddingVertical: space(3.5) }}>
          <Row gap={3}>
            <Ionicons name="construct-outline" size={22} color={c.gold} />
            <View style={{ flex: 1 }}>
              <Label color={c.gold}>Admin</Label>
              <Strong>Cards, autopilot, results & storyline</Strong>
            </View>
            <Ionicons name="chevron-forward" size={18} color={c.faint} />
          </Row>
        </Card>
      ) : null}

      <RecapButton />

      <Card onPress={() => router.push('/friends')} style={{ paddingVertical: space(3.5) }}>
        <Row gap={3}>
          <Ionicons name="people-outline" size={22} color={c.primary} />
          <View style={{ flex: 1 }}>
            <Strong>Friends</Strong>
            <P muted style={{ fontSize: 13 }}>{friends.data ? `${friends.data.friends.length} friend${friends.data.friends.length === 1 ? '' : 's'}` : 'Find people and add them'}</P>
          </View>
          {friends.data?.incoming.length ? <Pill label={`${friends.data.incoming.length} request${friends.data.incoming.length === 1 ? '' : 's'}`} color={c.fill} solid /> : null}
          <Ionicons name="chevron-forward" size={18} color={c.faint} />
        </Row>
      </Card>

      <Segmented value={tab} onChange={setTab} options={[{ value: 'profile', label: 'Profile' }, { value: 'badges', label: `Badges ${earned}/${badges.length}` }, { value: 'settings', label: 'Settings' }]} />

      {tab === 'profile' ? (
        <>
      {/* your player card */}
      {profile ? (
        <View style={{ gap: space(3) }}>
          <SectionHeader title="Your player card" action={<Button small variant="ghost" icon="eye-outline" title="As others see it" onPress={() => router.push(`/player/${userId}`)} />} />
          <P muted style={{ fontSize: 13, marginTop: -space(1.5) }}>This is what everyone sees when they tap your name. Colours, emblems, art, arenas and animated effects unlock as you climb the ladder; titles come with badges. LIMITED ones only come from playing WrestleMania. Show off up to three badges from its Badges tab.</P>
          <CollectionButton groups={() => collectionFor(level.level, badges, career.occasions, career.eventTier)} />
          <HowItWorksButton />
          <ShareCardButton name={profile.display_name} colors={[look.color.colors[0], '#0B0B0E', '#EE5E55']}
            card={(w) => <PlayerCard width={w} name={profile.display_name} username={profile.username} look={look} level={level} streak={streak.current} badges={shownBadges(showcase, badges)} />}
            lines={[`Level ${level.level} · ${level.title}`, `${stats.points.toLocaleString()} points · ${stats.shows} shows${streak.current ? ` · ${streak.current} weeks in a row` : ''}`]} />
          <CardEditor
            key={JSON.stringify(cardChoices) + showcase.join()}
            name={profile.display_name}
            username={profile.username}
            level={level}
            streak={streak.current}
            allBadges={badges}
            showcase={showcase}
            eventTier={career.eventTier}
            occasions={career.occasions}
            saved={cardChoices}
            onSave={(choices, shown) => saveCard({ ...choices, showcase: shown } as CardChoices)}
          />
        </View>
      ) : null}

      {/* the ladder */}
      <Card style={{ flexDirection: 'row', gap: space(4), alignItems: 'center', paddingVertical: space(5) }}>
        <Ladder rungs={level.rungs} />
        <View style={{ flex: 1, gap: space(2) }}>
          <Label color={c.gold}>Climb the ladder</Label>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 34, lineHeight: 36, color: c.text }}>{level.xp.toLocaleString()} <Text style={{ fontSize: 18, color: c.muted }}>XP</Text></Text>
          {level.next !== null ? (
            <P muted style={{ fontSize: 14 }}>
              <Strong style={{ fontSize: 14 }}>{level.toNext} XP</Strong> to grab the briefcase and reach <Strong style={{ fontSize: 14, color: c.gold }}>{level.nextTitle}</Strong>.
            </P>
          ) : (
            <P muted style={{ fontSize: 14 }}>You’ve reached the top of the ladder. Hall of Famer.</P>
          )}
          <P faint style={{ fontSize: 12.5 }}>{level.rungs} of {RUNGS} rungs climbed</P>
          <Button small variant="ghost" title={showXpHelp ? 'Hide' : 'How do I earn XP?'} onPress={() => setShowXpHelp((v) => !v)} />
        </View>
      </Card>
      {myHidden > 0 ? (
        <Card tone="gold" style={{ paddingVertical: space(3) }}>
          <Row gap={3}>
            <Ionicons name="eye-off-outline" size={18} color={c.gold} />
            <P style={{ flex: 1, fontSize: 14 }}>{myHidden} show{myHidden > 1 ? 's' : ''} waiting to be revealed. Your XP will update when you reveal {myHidden > 1 ? 'them' : 'it'}.</P>
          </Row>
        </Card>
      ) : null}
      {showXpHelp ? (
        <Card style={{ gap: space(2) }}>
          {[
            ['mic-outline', `+${XP_PER_SHOW} for every card you play`],
            ['add-circle-outline', '+1 for every point you score (a bad night never costs XP)'],
            ['flame-outline', `+${XP_PER_BOLD_CALL} for each Bold Call`],
            ['briefcase-outline', `+${XP_PER_CORRECT_LOCK} when your Lock lands`],
          ].map(([icon, text]) => (
            <Row key={text} gap={3}><Ionicons name={icon as never} size={16} color={c.gold} /><P style={{ flex: 1, fontSize: 14 }}>{text}</P></Row>
          ))}
          <P faint style={{ fontSize: 12.5 }}>XP only counts confirmed results, so it never moves until a show is settled.</P>
        </Card>
      ) : null}

      {/* the numbers */}
      <View style={{ gap: space(3) }}>
        <SportsBrain here="wrestling" />
        <SectionHeader title="Career" action={<Button small variant="ghost" icon="time-outline" title="History" onPress={() => router.push('/history')} />} />
        {stats.shows === 0 ? (
          <Card><P muted>Your stats start after your first confirmed show. Make picks on the next card to make your debut.</P></Card>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
            <Stat label="Shows" value={String(stats.shows)} />
            <Stat label="Points" value={stats.points.toLocaleString()} />
            <Stat label="Accuracy" value={`${Math.round(stats.accuracy * 100)}%`} sub={`${stats.correct} of ${stats.picks}`} />
            <Stat label="Bold calls" value={String(stats.boldCalls)} icon="flame" />
            <Stat label="Locks landed" value={`${stats.locksLanded}/${stats.locksPlayed}`} icon="lock-closed" />
            <Stat label="Show wins" value={String(stats.showWins)} icon="star" />
            <Stat label="Week streak" value={String(streak.current)} sub={`best ${streak.best}`} icon="flame" />
          </View>
        )}
      </View>

        </>
      ) : null}

      {tab === 'badges' ? (
        <>
      {/* badges */}
      <View style={{ gap: space(3) }}>
        <P muted style={{ fontSize: 13 }}>Earn them again to upgrade: Bronze → Silver → Gold → Hall of Fame. Choose which ones show on your card in the Badges tab of your card on the Profile tab ({showcase.filter((k) => badges.some((b) => b.key === k && b.earned)).length}/{SHOWCASE_MAX}).</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
          {badges.map((b) => <BadgeTile key={b.key} b={b} shown={showcase.includes(b.key)} />)}
        </View>
        <ErrorText error={error} />
      </View>

        </>
      ) : null}

      {tab === 'settings' ? (
        <>
      {/* settings */}
      <View style={{ gap: space(3) }}>
        <Card>
          <Input label="Display name" value={name} onChangeText={setName} maxLength={30} placeholder="What your group calls you" />
          <Button title="Save name" small variant="secondary" onPress={() => save({ display_name: name.trim(), name_set: true })} loading={saving} disabled={!name.trim() || name.trim() === profile?.display_name} />
          <Input label="Username" value={uname} onChangeText={(v) => setUname(v.replace(/\s/g, ''))} autoCapitalize="none" autoCorrect={false} maxLength={20} />
          {unameNote ? <P style={{ fontSize: 13, color: c.bad }}>{unameNote}</P> : null}
          <Button title="Save username" small variant="secondary" onPress={saveUsername} disabled={!uname || uname === profile?.username} />
          <P faint style={{ fontSize: 12.5 }}>Signed in as {session?.user.email}</P>
        </Card>
        <Card>
          <Row gap={3} style={{ alignItems: 'flex-start' }}>
            <Ionicons name="eye-off-outline" size={22} color={c.primary} style={{ marginTop: 2 }} />
            <View style={{ flex: 1, gap: space(1) }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Strong>Spoiler Shield</Strong>
                <Switch accessibilityLabel="Spoiler-free" value={profile?.spoiler_free !== false} onValueChange={(v) => save({ spoiler_free: v })} trackColor={{ true: c.primary, false: c.raised }} thumbColor="#fff" {...({ activeThumbColor: "#fff" } as object)} />
              </Row>
              <P muted style={{ fontSize: 14 }}>Results, scores, XP and tables stay hidden until you tap reveal on each show. Notifications never include results.</P>
            </View>
          </Row>
        </Card>

        <Card><AppearancePicker /></Card>
        <SoundSetting />
        <ReminderSetting />
        <Button title="Sign out" variant="ghost" icon="log-out-outline" onPress={signOut} />
        <ErrorText error={error} />
      </View>
        </>
      ) : null}
      <OtherGames here="wrestling" />
      <Disclaimer />
    </Screen>
  );
}

function Stat({ label, value, sub, icon }: { label: string; value: string; sub?: string; icon?: string }) {
  return (
    <View style={{ flexBasis: '31%', flexGrow: 1, backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, padding: space(3), gap: 2 }}>
      <Row gap={1}>
        {icon ? <Ionicons name={icon as never} size={12} color={icon === 'flame' || icon === 'star' ? c.gold : c.muted} /> : null}
        <Label style={{ fontSize: 11 }}>{label}</Label>
      </Row>
      <Text style={{ fontFamily: font.displayHeavy, fontSize: 26, color: c.text }}>{value}</Text>
      {sub ? <P faint style={{ fontSize: 11.5 }}>{sub}</P> : null}
    </View>
  );
}

const TIER_COLOR = [c.faint, c.bronze, c.silver, c.gold, '#A88BFA'];

/** A badge that levels up: Bronze → Silver → Gold → Hall of Fame, with progress to the next tier. */
function BadgeTile({ b, shown, onPress }: { b: Badge; shown?: boolean; onPress?: () => void }) {
  const color = TIER_COLOR[b.tier];
  const prev = b.tier ? b.steps[b.tier - 1] : 0;
  const pct = b.next === null ? 1 : Math.max(0, Math.min(1, (b.count - prev) / (b.next - prev)));
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${b.name}, ${b.tierName ?? 'not yet earned'}${shown ? ', on your card' : ''}`}
      style={{ flexBasis: '48%', flexGrow: 1, backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: shown ? 2 : 1, borderColor: shown ? color : b.earned ? `${color}77` : c.border, padding: space(3), gap: space(2) }}
    >
      <Row gap={2}>
        <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: b.earned ? `${color}22` : c.surfaceAlt, borderWidth: b.earned ? 1.5 : 0, borderColor: color, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={b.icon as never} size={16} color={b.earned ? color : c.faint} />
        </View>
        <View style={{ flex: 1 }}>
          <Strong style={{ fontSize: 14 }} numberOfLines={1}>{b.name}</Strong>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase', color: b.earned ? color : c.faint }}>{b.tierName ?? 'Not yet'}</Text>
        </View>
        {onPress ? <Ionicons name={shown ? 'star' : 'star-outline'} size={15} color={shown ? c.gold : c.faint} /> : null}
      </Row>
      <P muted style={{ fontSize: 12, lineHeight: 16 }}>{b.how}</P>
      <View style={{ gap: 4 }}>
        <View style={{ height: 5, borderRadius: 3, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
          <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: b.earned ? color : c.borderStrong }} />
        </View>
        <P faint style={{ fontSize: 11 }}>{b.next === null ? `${b.count} · maxed out` : `${b.count} / ${b.next} for ${b.tier < 4 ? ['Bronze', 'Silver', 'Gold', 'Hall of Fame'][b.tier] : ''}`}</P>
      </View>
    </Pressable>
  );
}
