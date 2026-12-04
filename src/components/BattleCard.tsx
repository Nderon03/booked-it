/**
 * Weekly battle: you against one friend this week, live, with your record against them. No battle
 * yet? Pick a friend. Shows how last week's went, too.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Record3 } from '@/lib/battles';
import { Card } from './ui';
import { c, font } from '@/theme/tokens';

export interface BattleCardProps {
  current: { opponent: string; me: number; them: number; endsIn: string; record?: Record3 } | null;
  last: { opponent: string; me: number; them: number; outcome: 'won' | 'lost' | 'drew' } | null;
  friends: { id: string; name: string }[];
  onStart: (id: string) => void;
  starting: string | null;
  error: string | null;
  onAddFriends: () => void;
  onOpen?: (id: string) => void;
  opponentId?: string;
  /** what the points are for: "this week's matches" */
  scope: string;
}

const recordLine = (r?: Record3) => (r && r.wins + r.losses + r.draws ? `Overall ${r.wins}–${r.losses}${r.draws ? `–${r.draws}` : ''}` : 'First meeting');

export function BattleCard({ current, last, friends, onStart, starting, error, onAddFriends, onOpen, opponentId, scope }: BattleCardProps) {
  const lead = current ? Math.sign(current.me - current.them) : 0;
  const col = lead > 0 ? c.good : lead < 0 ? c.bad : c.muted;
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name="flash" size={14} color={c.gold} />
        <Text style={{ fontFamily: font.bodySemi, fontSize: 11.5, letterSpacing: 1.5, color: c.gold }}>WEEKLY BATTLE</Text>
        {current ? <Text style={{ marginLeft: 'auto', fontFamily: font.body, fontSize: 12, color: c.faint }}>Ends in {current.endsIn}</Text> : null}
      </View>

      {current ? (
        <Pressable onPress={() => opponentId && onOpen?.(opponentId)} accessibilityRole="button" accessibilityLabel={`You ${current.me}, ${current.opponent} ${current.them}. ${recordLine(current.record)}`}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: c.muted }}>You</Text>
              <Text style={{ fontFamily: font.displayHeavy, fontSize: 34, color: lead >= 0 ? c.text : c.muted }}>{current.me}</Text>
            </View>
            <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: `${col}22` }}>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: col }}>{lead > 0 ? 'WINNING' : lead < 0 ? 'BEHIND' : 'LEVEL'}</Text>
            </View>
            <View style={{ flex: 1, alignItems: 'flex-end' }}>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: c.muted }} numberOfLines={1}>{current.opponent}</Text>
              <Text style={{ fontFamily: font.displayHeavy, fontSize: 34, color: lead <= 0 ? c.text : c.muted }}>{current.them}</Text>
            </View>
          </View>
          <Text style={{ fontFamily: font.body, fontSize: 12.5, color: c.faint }}>Points from {scope}. {recordLine(current.record)} against {current.opponent}.</Text>
        </Pressable>
      ) : (
        <View style={{ gap: 8 }}>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: c.text }}>Take on a friend this week</Text>
          <Text style={{ fontFamily: font.body, fontSize: 13, color: c.muted }}>Most points from {scope} wins. It's on for both of you, and your record builds up week to week.</Text>
          {friends.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {friends.slice(0, 10).map((f) => (
                <Pressable key={f.id} onPress={() => onStart(f.id)} disabled={!!starting} accessibilityRole="button" accessibilityLabel={`Battle ${f.name} this week`}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: c.border, backgroundColor: pressed ? c.surfaceAlt : 'transparent', opacity: starting && starting !== f.id ? 0.5 : 1 })}>
                  <Ionicons name={starting === f.id ? 'hourglass-outline' : 'flash-outline'} size={14} color={c.gold} />
                  <Text style={{ fontFamily: font.bodySemi, fontSize: 13.5, color: c.text }}>{f.name}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Pressable onPress={onAddFriends} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: c.border, opacity: pressed ? 0.7 : 1 })}>
              <Ionicons name="person-add-outline" size={14} color={c.primary} />
              <Text style={{ fontFamily: font.bodySemi, fontSize: 13.5, color: c.text }}>Add a friend first</Text>
            </Pressable>
          )}
          {error ? <Text style={{ fontFamily: font.body, fontSize: 13, color: c.bad }}>{error}</Text> : null}
        </View>
      )}

      {last ? (
        <Text style={{ fontFamily: font.body, fontSize: 12.5, color: c.muted, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 8 }}>
          Last week: you {last.outcome === 'won' ? 'beat' : last.outcome === 'lost' ? 'lost to' : 'drew with'} {last.opponent} {last.me}–{last.them}
        </Text>
      ) : null}
    </Card>
  );
}
