/** Home: the next premium live event you can book, before its card is out. */
import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card, P, Row } from './ui';
import { useBookableEvents } from '@/lib/booking';
import { countdown } from '@/lib/format';
import { c, font, space } from '@/theme/tokens';

export function BookPromo() {
  const events = useBookableEvents();
  const now = Date.now();
  const ev = (events.data ?? []).find((e) => Date.parse(e.locks_at) > now);
  if (!ev) return null;
  const body = ev.booked
    ? `You’ve booked ${ev.booked} match${ev.booked === 1 ? '' : 'es'}. WWE has announced ${ev.announced}. Change it until the bell.`
    : ev.announced
      ? `WWE has announced ${ev.announced} match${ev.announced === 1 ? '' : 'es'}. Book the rest of the card before they do.`
      : 'No matches announced yet. Book the card you think WWE will run; every match you call first scores.';
  return (
    <Card onPress={() => router.push(`/book/${ev.id}`)} stripe={c.gold} style={{ gap: space(1.5) }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={1.5}>
          <Ionicons name="create-outline" size={16} color={c.gold} />
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 15, letterSpacing: 1, color: c.text }}>BOOK IT YOURSELF</Text>
        </Row>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: c.faint }}>{countdown(ev.locks_at, now)}</Text>
      </Row>
      <View style={{ gap: space(0.5) }}>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: c.text }} numberOfLines={1}>{ev.title}</Text>
        <P muted style={{ fontSize: 13 }}>{body}</P>
      </View>
    </Card>
  );
}
