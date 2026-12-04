/**
 * The unlock moment: when you open the app after levelling up, a better PLE finish or a new title,
 * a full-screen reveal shows what's new — already on your card — with a way straight to your card
 * editor. Remembers what you've seen on this device; the very first time it just takes note.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCareer } from '@/lib/social';

import { TITLES, lookFor, titleEarned, type CardChoices } from '@/lib/cosmetics';
import { showcaseChoice, unlockNews, type Snapshot, type UnlockNews } from '@/lib/unlocks';
import { EVENT_TIERS } from '@/lib/events';
import { PlayerCard } from './PlayerCard';
import { TIER_NAME, tierFor } from './TierFrame';
import { Button, P } from './ui';
import { useAuth } from '@/providers/AuthProvider';
import { c, font, radius, space } from '@/theme/tokens';

const KEY = (uid: string) => `unlock-snapshot:${uid}`;
const ICON: Record<string, string> = { colours: 'color-palette', emblem: 'star', art: 'trophy', arena: 'grid', effect: 'sparkles', title: 'ribbon', frame: 'albums' };

export function UnlockMoment() {
  const { profile, userId } = useAuth();
  const career = useCareer(userId ?? undefined);
  const [news, setNews] = useState<{ news: UnlockNews; now: Snapshot } | null>(null);
  const checked = useRef(false);
  const ready = !!profile && !!userId && career.ready;

  useEffect(() => {
    if (!ready || checked.current) return;
    checked.current = true;
    const now: Snapshot = {
      level: career.level.level,
      eventTier: career.eventTier,
      titles: TITLES.filter((t) => titleEarned(t, career.level.level, career.earned, career.eventTier)).map((t) => t.key),
      occasions: career.occasions.map((o) => o.key),
    };
    AsyncStorage.getItem(KEY(userId!))
      .then((raw) => {
        if (!raw) return AsyncStorage.setItem(KEY(userId!), JSON.stringify(now)); // first time: just take note
        const n = unlockNews(JSON.parse(raw) as Snapshot, now);
        if (n) setNews({ news: n, now });
        else return AsyncStorage.setItem(KEY(userId!), JSON.stringify(now));
      })
      .catch(() => {});
  }, [ready, career.earned, career.occasions, career.level.level, career.eventTier, userId]);

  const close = (go?: boolean) => {
    if (news && userId) AsyncStorage.setItem(KEY(userId), JSON.stringify(news.now)).catch(() => {});
    setNews(null);
    if (go) router.push('/me');
  };

  if (!news || !profile) return null;
  return <Reveal name={profile.display_name} username={profile.username} choices={profile} news={news.news} level={career.level} eventTier={career.eventTier} badges={career.earned} streak={career.streak.current} onClose={close} />;
}

export function Reveal({ name, username, choices, news, level, eventTier, badges, streak, onClose }: {
  name: string; username?: string | null; choices: CardChoices;
  news: UnlockNews; level: ReturnType<typeof useCareer>['level']; eventTier: number; badges: ReturnType<typeof useCareer>['earned']; streak: number;
  onClose: (go?: boolean) => void;
}) {
  const { width } = useWindowDimensions();
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 60, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [pop]);
  // your card, wearing the best of what's new
  const look = lookFor({ ...choices, ...showcaseChoice(news.items) }, level.level, badges, eventTier);
  const cardW = Math.min(480, width - space(8));
  // a new frame tier gets its own moment: the old frame breaks and the new one slams on
  const was = tierFor(news.from), tier = tierFor(level.level);
  const tierUp = news.levelUp && was !== tier ? was : undefined;
  const headline = news.levelUp ? `LEVEL ${level.level}` : news.eventUp ? 'PLE REWARD' : news.occasion ? 'LIMITED EDITION' : 'NEW TITLE';
  const sub = news.levelUp ? (tierUp ? `${level.title} · ${TIER_NAME[tier]} frame` : level.title) : news.eventUp ? EVENT_TIERS[eventTier] : news.occasion ? `Only for those who played ${news.occasion}` : 'Earned with a badge';
  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => onClose()}>
      <View style={{ flex: 1, backgroundColor: '#07080B', alignItems: 'center', justifyContent: 'center', padding: space(4) }}>
        <ScrollView contentContainerStyle={{ alignItems: 'center', gap: space(4), paddingVertical: space(6) }} showsVerticalScrollIndicator={false}>
          <Animated.View style={{ alignItems: 'center', gap: space(1), opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
            <Ionicons name={news.eventUp && !news.levelUp ? 'trophy' : 'arrow-up-circle'} size={40} color={c.gold} />
            <Text style={{ fontFamily: font.displayHeavy, fontSize: 40, color: c.text, fontStyle: 'italic', letterSpacing: 1 }}>{headline}</Text>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 14, letterSpacing: 2, color: c.gold }}>{sub.toUpperCase()}</Text>
          </Animated.View>

          <Animated.View style={{ opacity: pop, transform: [{ translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }}>
            <PlayerCard width={cardW} name={name} username={username} look={look} level={level} streak={streak} tierUp={tierUp} />
          </Animated.View>

          <View style={{ width: cardW, gap: space(2) }}>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 12, letterSpacing: 1.5, color: c.muted }}>YOU UNLOCKED</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
              {news.items.map((it) => (
                <View key={`${it.kind}-${it.key}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space(1.5), backgroundColor: it.kind === 'title' ? c.goldSoft : c.surface, borderRadius: radius.pill, borderWidth: 1, borderColor: it.kind === 'title' ? c.gold : c.border, paddingHorizontal: space(3), paddingVertical: space(1.5) }}>
                  <Ionicons name={ICON[it.kind] as never} size={13} color={c.gold} />
                  <Text style={{ fontFamily: font.bodySemi, fontSize: 12.5, color: c.text }}>{it.name}</Text>
                </View>
              ))}
            </View>
            {!news.items.length ? <P muted style={{ fontSize: 13 }}>Nothing new to wear at this level. Keep going, there’s more ahead.</P> : null}
          </View>

          <View style={{ width: cardW, gap: space(2) }}>
            <Button title="Try them on" icon="color-palette-outline" onPress={() => onClose(true)} />
            <Pressable onPress={() => onClose()} accessibilityRole="button" style={{ alignItems: 'center', padding: space(2) }}>
              <P muted>Later</P>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
