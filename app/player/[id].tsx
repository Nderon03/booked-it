/**
 * A player's profile, as everyone sees it: their card (colours and emblem only if their level has
 * unlocked them), the badges they chose to show off (only ones they've really earned), their
 * numbers, and how you've done against them. Your Spoiler Shield is respected throughout.
 */
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { lookFor, shownBadges } from '@/lib/cosmetics';
import { useCareer, useFriendAction, useFriendships, usePlayer, versus } from '@/lib/social';
import { TIER_COLOR } from '@/components/PlayerCard';
import { FlipCard } from '@/components/FlipCard';
import { Button, Card, ErrorText, Label, LoadError, Loading, P, Row, Screen, SectionHeader, Strong } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { c, font, radius, space } from '@/theme/tokens';

export default function PlayerProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const me = id === userId;
  const player = usePlayer(id);
  const career = useCareer(id);
  const fs = useFriendships();
  const act = useFriendAction();
  const [width, setWidth] = useState(0);

  if (player.isLoading) return <Loading />;
  if (player.isError || !player.data) return <LoadError error={player.error} onRetry={() => player.refetch()} />;
  const p = player.data;
  const look = lookFor(p, career.level.level, career.earned, career.eventTier);
  const shown = shownBadges(p.showcase, career.badges);
  const s = career.stats;
  const h2h = me || !userId ? null : versus(userId, p.id, career.rows);

  const friendButton = () => {
    if (me) return <Button small variant="secondary" icon="color-palette-outline" title="Customise your card" onPress={() => router.push('/me')} />;
    const f = fs.data;
    if (!f) return null;
    const busy = act.isPending;
    if (f.friends.includes(p.id)) {
      return (
        <Row gap={2} style={{ justifyContent: 'center' }}>
          <Ionicons name="people" size={16} color={c.good} />
          <P style={{ color: c.good, fontSize: 14 }}>Friends</P>
          <Pressable onPress={() => act.mutate({ action: 'remove', user: p.id })} hitSlop={8} accessibilityRole="button"><P faint style={{ fontSize: 13 }}>· Unfriend</P></Pressable>
        </Row>
      );
    }
    if (f.outgoing.includes(p.id)) return <Button small variant="secondary" icon="time-outline" title="Request sent · cancel" loading={busy} onPress={() => act.mutate({ action: 'remove', user: p.id })} />;
    if (f.incoming.includes(p.id)) return <Button small icon="person-add" title={`Accept ${p.display_name}'s request`} loading={busy} onPress={() => act.mutate({ action: 'accept', user: p.id })} />;
    return <Button small icon="person-add-outline" title="Add friend" loading={busy} onPress={() => act.mutate({ action: 'request', user: p.id })} />;
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: me ? 'Your card' : p.display_name }} />
      <View onLayout={(e) => setWidth(Math.min(520, e.nativeEvent.layout.width))} style={{ alignItems: 'center' }}>
        {width ? <FlipCard width={width} name={p.display_name} username={p.username} look={look} level={career.level} streak={career.streak.current} badges={shown} stats={career.stats} /> : null}
        <P faint style={{ fontSize: 12, marginTop: space(1.5) }}>Tap the card to turn it over</P>
      </View>
      {friendButton()}
      <ErrorText error={act.error} />

      {shown.length ? (
        <Row gap={2} style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          {shown.map((b) => {
            const col = TIER_COLOR[b.tier];
            return (
              <View key={b.key} style={{ alignItems: 'center', gap: 4, width: 104, paddingVertical: space(2.5), borderRadius: radius.md, borderWidth: 1, borderColor: `${col}99`, backgroundColor: `${col}14` }}>
                <Ionicons name={b.icon as never} size={22} color={col} />
                <Strong style={{ fontSize: 12.5, textAlign: 'center' }} numberOfLines={1}>{b.name}</Strong>
                <Text style={{ fontFamily: font.bodySemi, fontSize: 11, letterSpacing: 0.6, color: col }}>{b.tierName?.toUpperCase()}</Text>
              </View>
            );
          })}
        </Row>
      ) : null}

      <View style={{ gap: space(3) }}>
        <SectionHeader title="Career" />
        {s.shows === 0 ? (
          <Card><P muted>No confirmed shows yet.</P></Card>
        ) : (
          <Row gap={2} style={{ flexWrap: 'wrap' }}>
            {([
              ['Shows', String(s.shows)],
              ['Points', s.points.toLocaleString()],
              ['Accuracy', `${Math.round(s.accuracy * 100)}%`],
              ['Bold calls', String(s.boldCalls)],
              ['Show wins', String(s.showWins)],
              ['Week streak', career.streak.current ? `🔥${career.streak.current}` : '–'],
            ] as const).map(([label, v]) => (
              <View key={label} style={{ flexGrow: 1, flexBasis: '30%', backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, padding: space(3), gap: 2 }}>
                <Label style={{ fontSize: 11 }}>{label}</Label>
                <Text style={{ fontFamily: font.displayHeavy, fontSize: 24, color: c.text }}>{v}</Text>
              </View>
            ))}
          </Row>
        )}
      </View>

      {h2h ? (
        <View style={{ gap: space(3) }}>
          <SectionHeader title="Head to head" />
          <Card style={{ gap: space(2) }}>
            {h2h.shows ? (
              <>
                <Row style={{ justifyContent: 'space-between' }}>
                  <View><Label>You</Label><Text style={{ fontFamily: font.displayHeavy, fontSize: 34, color: h2h.mine >= h2h.theirs ? c.good : c.text }}>{h2h.mine}</Text></View>
                  <Label color={c.faint}>{h2h.tied ? `${h2h.tied} tied` : 'Shows won'}</Label>
                  <View style={{ alignItems: 'flex-end' }}><Label>{p.display_name}</Label><Text style={{ fontFamily: font.displayHeavy, fontSize: 34, color: h2h.theirs > h2h.mine ? c.primary : c.text }}>{h2h.theirs}</Text></View>
                </Row>
                <View style={{ flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: c.borderStrong }}>
                  <View style={{ flex: h2h.mine, backgroundColor: c.good }} />
                  <View style={{ flex: h2h.tied }} />
                  <View style={{ flex: h2h.theirs, backgroundColor: c.primary }} />
                </View>
                <P muted style={{ fontSize: 12.5 }}>Over the {h2h.shows} show{h2h.shows === 1 ? '' : 's'} you’ve both played, by points.</P>
              </>
            ) : <P muted style={{ fontSize: 13 }}>You haven’t played the same card yet. Next show, it’s on.</P>}
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}
