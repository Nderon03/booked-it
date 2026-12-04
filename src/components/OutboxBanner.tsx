/**
 * Offline picks: sends what's waiting when you're back (see lib/outbox), and says so. A slim bar
 * at the top while picks are waiting; a note if one couldn't be sent.
 */
import React, { useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { rpc } from '@/lib/api';
import { dismissFailures, useOutboxSender, useOutboxState } from '@/lib/outbox';
import { useAuth } from '@/providers/AuthProvider';
import { font } from '@/theme/tokens';

const send = (fn: string, args: Record<string, unknown>) => rpc(fn, args);

export function OutboxBanner({ noun = 'pick' }: { noun?: string }) {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const onSent = useCallback(() => { qc.invalidateQueries(); }, [qc]);
  useOutboxSender(userId ?? null, send, onSent);
  const { items, failures } = useOutboxState();
  const insets = useSafeAreaInsets();
  const waiting = items.filter((i) => i.user === userId).length;
  if (!waiting && !failures.length) return null;
  const plural = (n: number) => `${n} ${noun}${n === 1 ? '' : 's'}`;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: insets.top + 6, alignItems: 'center', zIndex: 50 }}>
      {waiting ? (
        <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: '#2A2410', borderWidth: 1, borderColor: '#F5C54266', maxWidth: '92%' }}>
          <Ionicons name="cloud-offline-outline" size={16} color="#F5C542" />
          <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: '#FFF4D0', flexShrink: 1 }}>
            You're offline. {plural(waiting)} saved on this device, sending when you're back.
          </Text>
        </View>
      ) : null}
      {failures.length ? (
        <Pressable onPress={dismissFailures} accessibilityRole="button" accessibilityLabel="Dismiss" style={{ marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, backgroundColor: '#3A1216', borderWidth: 1, borderColor: '#FF6B6B66', maxWidth: '92%' }}>
          <Ionicons name="alert-circle-outline" size={16} color="#FF8A8A" />
          <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: '#FFE3E3', flexShrink: 1 }}>
            {failures.length === 1 ? `${failures[0].label} didn't send: ${failures[0].message}` : `${plural(failures.length)} didn't send: ${failures[0].message}`}
          </Text>
          <Ionicons name="close" size={15} color="#FFE3E3" />
        </Pressable>
      ) : null}
    </View>
  );
}
