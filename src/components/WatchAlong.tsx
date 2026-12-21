/**
 * Watch-along: during the show, your group's running tally from the live results. One row per
 * person, one dot per match (green called it, red didn't, faded = only one site so far).
 * Only shown once you've chosen to see live results, so Spoiler Shield is never broken.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { watchAlong, type LiveAnswer } from '@/lib/watchAlong';
import type { PickRow, QuestionRow } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { Card, P, Row, Strong } from './ui';
import { c, font, space } from '@/theme/tokens';

export function WatchAlong({ groupName, questions, picks, names, live }: { groupName: string; questions: QuestionRow[]; picks: PickRow[]; names: Map<string, string>; live: Map<string, LiveAnswer> }) {
  const { userId } = useAuth();
  const rows = watchAlong({ questions, picks, members: [...names.keys()], live });
  if (rows.length < 2) return null;
  const anyResult = rows.some((r) => r.right + r.wrong > 0);
  const color = { right: c.good, wrong: c.bad, waiting: c.border, none: 'transparent' } as const;
  return (
    <Card style={{ gap: space(2.5) }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={2}>
          <Ionicons name="people" size={16} color={c.primary} />
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 16, letterSpacing: 1, color: c.text }}>WATCH-ALONG</Text>
        </Row>
        <P muted style={{ fontSize: 12.5 }} numberOfLines={1}>{groupName}</P>
      </Row>
      <P muted style={{ fontSize: 13 }}>{anyResult ? 'Who’s calling it so far. One dot per match, faded if only one site has it yet.' : 'Your group’s calls light up here as each match finishes.'}</P>
      {rows.map((r, i) => (
        <Row key={r.userId} gap={2.5}>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 14, color: i === 0 && anyResult ? c.gold : c.muted, width: 16 }}>{i + 1}</Text>
          <Strong style={{ flex: 1, fontSize: 14, color: r.userId === userId ? c.primary : c.text }} numberOfLines={1}>{names.get(r.userId) ?? 'Someone'}</Strong>
          <View accessible accessibilityLabel={`${r.right} right, ${r.wrong} wrong`} style={{ flexDirection: 'row', gap: 4 }}>
            {r.dots.map((d, j) => (
              <View key={j} style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color[d.dot], borderWidth: d.dot === 'none' ? 1 : 0, borderColor: c.border, opacity: d.early ? 0.5 : 1 }} />
            ))}
          </View>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: c.text, minWidth: 34, textAlign: 'right' }}>{r.right}/{r.right + r.wrong}</Text>
        </Row>
      ))}
    </Card>
  );
}
