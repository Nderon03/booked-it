/**
 * Your collection: everything you can unlock, in one place, with how much of each set you have.
 * A button that opens it full screen; the sets come from lib/collection.
 */
import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from './ui';
import type { CollectionGroup } from '@/lib/collection';
import { c, font, radius, space } from '@/theme/tokens';

const pct = (got: number, all: number) => (all ? Math.round((got / all) * 100) : 0);

function Bar({ value, color }: { value: number; color: string }) {
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(2, value)}%`, height: 6, borderRadius: 3, backgroundColor: color }} />
    </View>
  );
}

export function Collection({ groups, onClose }: { groups: CollectionGroup[]; onClose: () => void }) {
  const all = groups.reduce((n, g) => n + g.items.length, 0);
  const got = groups.reduce((n, g) => n + g.items.filter((i) => i.got).length, 0);
  const total = pct(got, all);
  return (
    <Modal animationType="slide" visible onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <ScrollView contentContainerStyle={{ padding: space(4), paddingTop: space(6), gap: space(5), maxWidth: 640, width: '100%', alignSelf: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontFamily: font.displayHeavy, fontSize: 26, color: c.text }}>YOUR COLLECTION</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12}><Ionicons name="close" size={26} color={c.text} /></Pressable>
          </View>
          <View style={{ gap: space(2), backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, padding: space(4) }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space(2) }}>
              <Text style={{ fontFamily: font.displayHeavy, fontSize: 44, color: c.gold }}>{total}%</Text>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: c.muted }}>{got} of {all} collected</Text>
            </View>
            <Bar value={total} color={c.gold} />
            <Text style={{ fontFamily: font.body, fontSize: 13, color: c.muted }}>Most things open as you level up. Badges and titles come from how you play, and LIMITED ones only on their day.</Text>
          </View>
          {groups.map((g) => {
            const n = g.items.filter((i) => i.got).length;
            const p = pct(n, g.items.length);
            return (
              <View key={g.title} style={{ gap: space(2.5) }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
                  <Ionicons name={g.icon as never} size={16} color={p === 100 ? c.gold : c.muted} />
                  <Text style={{ fontFamily: font.bodySemi, fontSize: 13, letterSpacing: 1.2, color: c.text, flex: 1 }}>{g.title.toUpperCase()}</Text>
                  <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: p === 100 ? c.gold : c.muted }}>{n}/{g.items.length}{p === 100 ? ' · COMPLETE' : ''}</Text>
                </View>
                <Bar value={p} color={p === 100 ? c.gold : c.primary} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(1.5) }}>
                  {g.items.map((i) => (
                    <View key={i.key} accessibilityLabel={`${i.name}, ${i.got ? 'collected' : `opens with ${i.why}`}`}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10, borderRadius: radius.pill, borderWidth: 1, borderColor: i.got ? c.border : c.border, backgroundColor: i.got ? c.surface : 'transparent', opacity: i.got ? 1 : 0.6 }}>
                      {i.swatch ? (
                        <View style={{ width: 14, height: 14, borderRadius: 7, overflow: 'hidden', flexDirection: 'row', borderWidth: 1, borderColor: 'rgba(127,127,127,0.4)' }}>
                          {i.swatch.map((s, k) => <View key={k} style={{ flex: 1, backgroundColor: s }} />)}
                        </View>
                      ) : i.icon ? <Ionicons name={i.icon as never} size={13} color={i.got ? i.color ?? c.text : c.faint} /> : null}
                      <Text style={{ fontFamily: font.bodySemi, fontSize: 12.5, color: i.got ? c.text : c.muted }} numberOfLines={1}>{i.name}</Text>
                      {i.got ? <Ionicons name="checkmark" size={12} color={c.good} /> : <Text style={{ fontFamily: font.bodySemi, fontSize: 10, color: c.faint }}>{i.why.toUpperCase()}</Text>}
                    </View>
                  ))}
                </View>
              </View>
            );
          })}
          <Button title="Done" variant="secondary" onPress={onClose} />
        </ScrollView>
      </View>
    </Modal>
  );
}

export function CollectionButton({ groups }: { groups: () => CollectionGroup[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button small variant="ghost" icon="albums-outline" title="Your collection" onPress={() => setOpen(true)} />
      {open ? <Collection groups={groups()} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
