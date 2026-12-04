/**
 * Card peek: tap anyone in a table and their card pops up right there (tilt it, see their look),
 * with a way through to their full card page. Mounted once at the root; `peek(id)` opens it.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Modal, Platform, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { lookFor, shownBadges } from '@/lib/cosmetics';
import { useCareer, usePlayer } from '@/lib/social';
import { PlayerCard } from './PlayerCard';
import { Button } from './ui';
import { c, font, space } from '@/theme/tokens';

let open: ((id: string) => void) | null = null;
/** show someone's card over the current screen (their card page if the peek isn't mounted) */
export const peek = (id: string) => (open ? open(id) : router.push(`/player/${id}`));

export function CardPeekHost() {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    open = setId;
    return () => { open = null; };
  }, []);
  return id ? <Peek id={id} onClose={() => setId(null)} /> : null;
}

function Peek({ id, onClose }: { id: string; onClose: () => void }) {
  const player = usePlayer(id);
  const career = useCareer(id);
  const { width } = useWindowDimensions();
  const cardW = Math.min(440, width - space(8));
  const pop = useRef(new Animated.Value(0)).current;
  const p = player.data;
  const ready = !!p && career.ready;
  useEffect(() => {
    if (ready) Animated.spring(pop, { toValue: 1, friction: 6, tension: 80, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [ready, pop]);
  const view = () => { onClose(); router.push(`/player/${id}`); };
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <Pressable onPress={onClose} accessibilityLabel="Close" style={{ flex: 1, backgroundColor: 'rgba(4,4,8,0.85)', alignItems: 'center', justifyContent: 'center', padding: space(4) }}>
        {ready && p ? (
          <Animated.View style={{ alignItems: 'center', gap: space(3), opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) }] }}>
            {/* taps on the card itself shouldn't close it (you can tilt it) */}
            <Pressable onPress={() => {}} accessible={false}>
              <PlayerCard width={cardW} name={p.display_name} username={p.username} look={lookFor(p, career.level.level, career.earned, career.eventTier)} level={career.level} streak={career.streak.current} badges={shownBadges(p.showcase, career.badges)} />
            </Pressable>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 13, letterSpacing: 1.5, color: c.gold }}>LEVEL {career.level.level} · {career.level.title.toUpperCase()}</Text>
            <View style={{ flexDirection: 'row', gap: space(2) }}>
              <Button title="Full card" icon="person-outline" onPress={view} />
              <Button title="Close" variant="secondary" onPress={onClose} />
            </View>
          </Animated.View>
        ) : player.isError ? (
          <Text style={{ color: c.muted, fontFamily: font.body }}>Couldn’t load their card. Tap to close.</Text>
        ) : (
          <ActivityIndicator color={c.gold} />
        )}
      </Pressable>
    </Modal>
  );
}
