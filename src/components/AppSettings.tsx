/** Settings rows for the Me tab: sounds and reminders. */
import React, { useEffect, useState } from 'react';
import { Platform, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, P, Row, Strong } from './ui';
import { bell, setSoundsOn, soundsOn } from '@/lib/sound';
import { disableWebPush, enableWebPush, webPushState, webPushSupported } from '@/lib/pwa';
import { useAuth } from '@/providers/AuthProvider';
import { c, space } from '@/theme/tokens';

function SettingRow({ icon, title, body, right }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; body: string; right?: React.ReactNode }) {
  return (
    <Card>
      <Row gap={3} style={{ alignItems: 'flex-start' }}>
        <Ionicons name={icon} size={22} color={c.primary} style={{ marginTop: 2 }} />
        <View style={{ flex: 1, gap: space(1) }}>
          <Row style={{ justifyContent: 'space-between' }} gap={2}>
            <Strong style={{ flex: 1 }}>{title}</Strong>
            {right}
          </Row>
          <P muted style={{ fontSize: 14 }}>{body}</P>
        </View>
      </Row>
    </Card>
  );
}

export function SoundSetting() {
  const [on, setOn] = useState(soundsOn());
  return (
    <SettingRow
      icon="musical-notes-outline"
      title="Sounds"
      body={Platform.OS === 'web' ? 'Short sounds for picks, your Lock, the ring bell and DEEP CUT answers.' : 'Vibration for picks, your Lock and DEEP CUT answers.'}
      right={<Switch accessibilityLabel="Sounds" value={on} onValueChange={async (v) => { setOn(v); await setSoundsOn(v); if (v) bell(1); }} trackColor={{ true: c.primary, false: c.raised }} thumbColor="#fff" {...({ activeThumbColor: "#fff" } as object)} />}
    />
  );
}

export function ReminderSetting() {
  const { userId } = useAuth();
  const [state, setState] = useState<'on' | 'off' | 'blocked' | 'unsupported' | 'loading'>('loading');
  useEffect(() => { webPushState().then(setState).catch(() => setState('unsupported')); }, []);
  if (Platform.OS !== 'web') {
    return <SettingRow icon="notifications-outline" title="Reminders" body="An hour before picks close, if you’ve still got picks to make. Turn notifications on for BOOKED IT in your phone’s settings." />;
  }
  if (!webPushSupported()) {
    return <SettingRow icon="notifications-outline" title="Reminders" body="This browser can’t show reminders. Try Chrome or Edge." />;
  }
  return (
    <SettingRow
      icon="notifications-outline"
      title="Reminders"
      body={state === 'blocked' ? 'Notifications are blocked for this site. Allow them in your browser’s site settings.' : 'An hour before picks close, only if you’ve still got picks to make. Never any results.'}
      right={state === 'blocked' || state === 'loading' ? null : (
        <Switch accessibilityLabel="Reminders"
          value={state === 'on'}
          onValueChange={async (v) => {
            if (!userId) return;
            if (v) setState(await enableWebPush(userId).catch(() => 'blocked' as const));
            else { await disableWebPush(userId); setState('off'); }
          }}
          trackColor={{ true: c.primary, false: c.raised }}
          thumbColor="#fff" {...({ activeThumbColor: "#fff" } as object)}
        />
      )}
    />
  );
}
