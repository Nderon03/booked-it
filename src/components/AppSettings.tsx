/** Settings rows for the Me tab: sounds, reminders, and adding the app to your home screen. */
import React, { useEffect, useState } from 'react';
import { Platform, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, P, Row, Strong } from './ui';
import { bell, setSoundsOn, soundsOn } from '@/lib/sound';
import { canPromptInstall, disableWebPush, enableWebPush, isIOS, isStandalone, onInstallChange, promptInstall, webPushNeedsInstall, webPushState, webPushSupported } from '@/lib/pwa';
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
      body={Platform.OS === 'web' ? 'The ring bell when you confirm picks, the crowd pop on a DEEP CUT answer.' : 'Vibration when you confirm picks and on DEEP CUT answers.'}
      right={<Switch value={on} onValueChange={async (v) => { setOn(v); await setSoundsOn(v); if (v) bell(1); }} trackColor={{ true: c.primary, false: c.raised }} thumbColor="#fff" {...({ activeThumbColor: "#fff" } as object)} />}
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
    return <SettingRow icon="notifications-outline" title="Reminders" body={webPushNeedsInstall() ? 'Add BOOKED IT to your home screen first (below), then turn reminders on from the app.' : 'This browser can’t show reminders. Try Chrome, Edge or the home-screen app.'} />;
  }
  return (
    <SettingRow
      icon="notifications-outline"
      title="Reminders"
      body={state === 'blocked' ? 'Notifications are blocked for this site — allow them in your browser’s site settings.' : 'An hour before picks close, only if you’ve still got picks to make. Never any results.'}
      right={state === 'blocked' || state === 'loading' ? null : (
        <Switch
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

/** "Add to home screen": a real Install button where the browser allows it, steps for iPhone. */
export function InstallSetting({ compact = false }: { compact?: boolean }) {
  const [, force] = useState(0);
  useEffect(() => onInstallChange(() => force((n) => n + 1)), []);
  if (Platform.OS !== 'web' || isStandalone()) return null;
  const ios = isIOS();
  const body = ios
    ? 'In Safari, tap the Share button, then “Add to Home Screen”. It opens full-screen like an app, and reminders work from there.'
    : canPromptInstall()
      ? 'Opens full-screen from your home screen, like an app — and gets reminders.'
      : 'Use your browser’s menu → “Install app” or “Add to Home screen”.';
  return (
    <SettingRow
      icon="phone-portrait-outline"
      title={compact ? 'Get the app on your home screen' : 'Add to home screen'}
      body={body}
      right={!ios && canPromptInstall() ? <Button small title="Install" onPress={() => { promptInstall().catch(() => {}); }} /> : null}
    />
  );
}

/** A one-time, dismissible nudge on the home screen to install the app (web only). */
export function InstallPrompt() {
  const [hidden, setHidden] = useState(true);
  const [, force] = useState(0);
  useEffect(() => onInstallChange(() => force((n) => n + 1)), []);
  useEffect(() => {
    if (Platform.OS !== 'web' || isStandalone()) return;
    try { setHidden(window.localStorage.getItem('install-dismissed') === '1'); } catch { setHidden(false); }
  }, []);
  if (hidden || Platform.OS !== 'web' || isStandalone()) return null;
  const dismiss = () => { setHidden(true); try { window.localStorage.setItem('install-dismissed', '1'); } catch { /* private mode */ } };
  return (
    <Card style={{ gap: space(2), paddingVertical: space(3.5) }}>
      <Row gap={3}>
        <Ionicons name="phone-portrait-outline" size={22} color={c.gold} />
        <View style={{ flex: 1 }}>
          <Strong>Put BOOKED IT on your home screen</Strong>
          <P muted style={{ fontSize: 13 }}>{isIOS() ? 'Safari → Share → “Add to Home Screen”. Full-screen, plus pick reminders.' : 'Full-screen like an app, plus pick reminders.'}</P>
        </View>
        <Ionicons name="close" size={18} color={c.faint} onPress={dismiss} accessibilityLabel="Dismiss" />
      </Row>
      {!isIOS() && canPromptInstall() ? <Button small title="Install" onPress={async () => { if (await promptInstall()) dismiss(); }} /> : null}
    </Card>
  );
}
