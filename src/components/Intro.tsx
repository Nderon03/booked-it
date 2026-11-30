import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Button, Card, Label, P, Row, Strong } from './ui';
import { c, space } from '@/theme/tokens';

const KEY = 'seen-intro-v1';
const STEPS: [React.ComponentProps<typeof Ionicons>['name'], string, string, string][] = [
  ['hand-left-outline', c.primary, 'Call the card', 'Before every Raw, SmackDown and PLE, pick who wins, how it ends and more. Picks stay secret until the bell.'],
  ['lock-closed', c.gold, 'Lock your surest pick', 'One per card: ×2 if you’re right, up to ×3 if hardly anyone else saw it — nothing lost if you’re wrong (only “safe bets” cost).'],
  ['briefcase', c.gold, 'Climb the ladder', 'The rarer your right call, the more it’s worth. Earn XP and badges, win your weekly head-to-head and take the title in your group.'],
];

/** Shown once, on the first visit. */
export function Intro() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => setShow(!v)).catch(() => setShow(false));
  }, []);
  if (!show) return null;
  const done = () => {
    setShow(false);
    AsyncStorage.setItem(KEY, '1').catch(() => {});
  };
  return (
    <Card style={{ gap: space(4) }}>
      <Label color={c.primary}>How it works</Label>
      {STEPS.map(([icon, color, title, body], i) => (
        <Row key={title} gap={3} style={{ alignItems: 'flex-start' }}>
          <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: `${color}22`, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={icon} size={17} color={color} />
          </View>
          <View style={{ flex: 1 }}>
            <Strong>{i + 1}. {title}</Strong>
            <P muted style={{ fontSize: 14 }}>{body}</P>
          </View>
        </Row>
      ))}
      <Button title="Got it — let’s go" onPress={done} />
    </Card>
  );
}
