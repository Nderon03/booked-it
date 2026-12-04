/**
 * Banter on locked picks: a row of reaction chips under someone's pick, and a list of your mates'
 * picks with them. Your own pick shows what you've had back; you can't react to yourself.
 */
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EMOJI, tally, useReact, useReactions, type Emoji, type Reaction } from '@/lib/reactions';
import { useAuth } from '@/providers/AuthProvider';
import { c, font, radius, space } from '@/theme/tokens';

export function ReactionBar({ owner, target, list, me, onReact }: {
  owner: string; target: string; list: Reaction[]; me: string | null; onReact: (emoji: Emoji | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const { counts, mine } = tally(list, owner, target, me);
  const self = owner === me;
  if (self && !counts.length) return null;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        {counts.map(([e, n]) => (
          <Pressable key={e} disabled={self} onPress={() => onReact(mine === e ? null : e)} accessibilityRole="button"
            accessibilityLabel={`${e} ${n}${mine === e ? ', yours. Tap to take it back' : ''}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, borderWidth: 1, borderColor: mine === e ? c.primary : c.border, backgroundColor: mine === e ? `${c.primary}22` : c.surfaceAlt }}>
            <Text style={{ fontSize: 13 }}>{e}</Text>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: c.text }}>{n}</Text>
          </Pressable>
        ))}
        {!self ? (
          <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityLabel={open ? 'Close reactions' : 'React'} hitSlop={6}
            style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, borderWidth: 1, borderColor: open ? c.primary : c.border, flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <Ionicons name={open ? 'close' : 'happy-outline'} size={14} color={open ? c.primary : c.muted} />
            {!counts.length && !open ? <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: c.muted }}>React</Text> : null}
          </Pressable>
        ) : null}
      </View>
      {open ? (
        <View style={{ flexDirection: 'row', gap: 4, padding: 4, alignSelf: 'flex-start', borderRadius: radius.pill, backgroundColor: c.surfaceAlt, borderWidth: 1, borderColor: c.border }}>
          {EMOJI.map((e) => (
            <Pressable key={e} onPress={() => { onReact(mine === e ? null : e); setOpen(false); }} accessibilityRole="button" accessibilityLabel={`React ${e}`}
              style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: mine === e ? `${c.primary}33` : pressed ? c.surface : 'transparent', transform: [{ scale: pressed ? 1.2 : 1 }] })}>
              <Text style={{ fontSize: 20 }}>{e}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export interface PickRow {
  owner: string;
  name: string;
  /** the pick itself, e.g. "2–1" or "Rhea Ripley" */
  pick: string;
  /** a second line, e.g. the question */
  sub?: string;
  target: string;
  /** colour of the pick text (right / wrong / pending) */
  tone?: string;
}

/** Everyone's picks with reactions; yours first (with what you've had back). */
export function PicksWithReactions({ rows }: { rows: PickRow[] }) {
  const { userId } = useAuth();
  const targets = [...new Set(rows.map((r) => r.target))];
  const reactions = useReactions(targets);
  const react = useReact(targets);
  const list = reactions.data ?? [];
  const sorted = [...rows].sort((a, b) => (a.owner === userId ? -1 : b.owner === userId ? 1 : a.name.localeCompare(b.name)));
  return (
    <View style={{ gap: 0 }}>
      {sorted.map((r, i) => (
        <View key={`${r.owner}|${r.target}`} style={{ paddingVertical: space(3), gap: 6, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space(2) }}>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: c.muted, minWidth: 64 }} numberOfLines={1}>{r.owner === userId ? 'You' : r.name}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: font.displayHeavy, fontSize: 16, color: r.tone ?? c.text }} numberOfLines={2}>{r.pick}</Text>
              {r.sub ? <Text style={{ fontFamily: font.body, fontSize: 12, color: c.faint }} numberOfLines={1}>{r.sub}</Text> : null}
            </View>
          </View>
          <View style={{ paddingLeft: 64 + space(2) }}>
            <ReactionBar owner={r.owner} target={r.target} list={list} me={userId ?? null} onReact={(emoji) => react.mutate({ owner: r.owner, target: r.target, emoji })} />
          </View>
        </View>
      ))}
    </View>
  );
}
