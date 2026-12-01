/**
 * Edit your player card: ring-gear colours, emblem, catchphrase and the wrestler you're a fan of,
 * with a live preview. Anything locked can still be tried on (the preview says what opens it);
 * saving keeps only what you've unlocked.
 */
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ARTS, CATCHPHRASE_MAX, EFFECTS, EMBLEMS, FAV_MAX, GEAR_COLORS, PATTERNS, TIER_NAMES, TITLES, isOpen, keepUnlocked, lockedChoices, nextUnlock, titleEarned, tryOnLook, type CardChoices } from '@/lib/cosmetics';
import type { Badge, LevelInfo } from '@/lib/progress';
import { PlayerCard } from './PlayerCard';
import { CardPattern } from './CardFx';
import { Button, Card, ErrorText, Input, Label, P, Row } from './ui';
import { c, font, radius, space } from '@/theme/tokens';

export function CardEditor({ name, username, level, streak, badges, allBadges = [], eventTier = 0, saved, onSave }: {
  name: string; username?: string | null; level: LevelInfo; streak: number; badges: Badge[]; allBadges?: Badge[]; eventTier?: number;
  saved: CardChoices; onSave: (choices: CardChoices) => Promise<void>;
}) {
  const [draft, setDraft] = useState<CardChoices>(saved);
  const [width, setWidth] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const set = (patch: CardChoices) => setDraft((d) => ({ ...d, ...patch }));
  // the preview shows exactly what you picked, locked or not
  const look = { ...tryOnLook(draft), eventTier: Math.max(1, eventTier) };
  const locked = lockedChoices(draft, level.level, allBadges, eventTier);
  const clean = (ch: CardChoices) => ({
    card_color: ch.card_color ?? null,
    card_emblem: ch.card_emblem ?? null,
    catchphrase: ch.catchphrase?.trim() || null,
    fav_wrestler: ch.fav_wrestler?.trim() || null,
    card_art: ch.card_art ?? null,
    card_pattern: ch.card_pattern ?? null,
    card_effect: ch.card_effect ?? null,
    card_title: ch.card_title ?? null,
  });
  const toSave = clean(keepUnlocked(draft, saved, level.level, allBadges, eventTier));
  const changed = JSON.stringify(toSave) !== JSON.stringify(clean(saved));
  const next = nextUnlock(level.level);

  async function save() {
    setError(null);
    setBusy(true);
    try {
      await onSave(toSave);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: space(3) }}>
      <View onLayout={(e) => setWidth(Math.min(520, e.nativeEvent.layout.width))} style={{ alignItems: 'center' }}>
        {width ? <PlayerCard width={width} name={name} username={username} look={look} level={level} streak={streak} badges={badges} /> : null}
      </View>
      {locked.length ? (
        <View style={{ gap: space(2), backgroundColor: c.goldSoft, borderColor: c.gold, borderWidth: 1, borderRadius: radius.md, padding: space(3) }}>
          <Row gap={2}>
            <Ionicons name="eye-outline" size={16} color={c.gold} />
            <Text style={{ fontFamily: font.bodySemi, fontSize: 12, letterSpacing: 1, color: c.gold }}>TRYING IT ON</Text>
          </Row>
          {locked.map((l) => <P key={l.field} style={{ fontSize: 13 }}>{l.name} <Text style={{ color: c.muted }}>· {l.why.startsWith('level') ? 'unlocks at' : l.why.endsWith('badge') ? 'earned with a' : 'earned by'} {l.why}</Text></P>)}
          <Row gap={2} style={{ flexWrap: 'wrap' }}>
            <Button small variant="secondary" icon="arrow-undo" title="Back to my look" onPress={() => setDraft(keepUnlocked(draft, saved, level.level, allBadges, eventTier))} />
          </Row>
          <P faint style={{ fontSize: 12 }}>Everyone else sees your card without these until you unlock them. Saving keeps your unlocked picks.</P>
        </View>
      ) : null}

      <Card style={{ gap: space(4) }}>
        <View style={{ gap: space(2) }}>
          <Label>Ring gear colours</Label>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2) }}>
            {GEAR_COLORS.map((g) => {
              const locked = g.unlock > level.level;
              const on = look.color.key === g.key;
              return (
                <Pressable key={g.key} onPress={() => set({ card_color: g.key })} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${g.name}${locked ? `, locked: tap to try it on (level ${g.unlock})` : ''}`} style={{ alignItems: 'center', gap: 4, opacity: locked && !on ? 0.6 : 1, width: 60 }}>
                  <View style={{ width: 52, height: 36, borderRadius: radius.sm, overflow: 'hidden', borderWidth: 2, borderColor: on ? c.text : c.border, backgroundColor: g.colors[1] }}>
                    <View style={{ position: 'absolute', left: 0, top: 0, right: 0, height: 18, backgroundColor: g.colors[0] }} />
                    <View style={{ position: 'absolute', left: 30, top: 0, bottom: 0, width: 5, backgroundColor: g.accent, opacity: 0.6 }} />
                    {locked ? <View style={{ position: 'absolute', right: 2, top: 2, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 8, padding: 2 }}><Ionicons name="lock-closed" size={9} color="#fff" /></View> : null}
                  </View>
                  <Text style={{ fontFamily: font.bodySemi, fontSize: 10.5, color: on ? c.text : c.muted, textAlign: 'center' }} numberOfLines={1}>{g.name}</Text>
                  {locked ? <Text style={{ fontSize: 9, color: on ? c.gold : c.faint }}>LVL {g.unlock}</Text> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <View style={{ gap: space(2) }}>
          <Label>Emblem</Label>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2.5) }}>
            {EMBLEMS.map((em) => {
              const locked = em.unlock > level.level;
              const on = look.emblem.key === em.key;
              return (
                <Pressable key={em.key} onPress={() => set({ card_emblem: em.key })} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${em.name} emblem${locked ? `, locked: tap to try it on (level ${em.unlock})` : ''}`} style={{ alignItems: 'center', gap: 4, opacity: locked && !on ? 0.6 : 1, width: 56 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: on ? c.text : c.border, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name={em.icon as never} size={20} color={on ? look.color.colors[0] : c.muted} />
                    {locked ? <View style={{ position: 'absolute', right: -3, top: -3, backgroundColor: c.bg, borderRadius: 8, padding: 2 }}><Ionicons name="lock-closed" size={9} color={on ? c.gold : c.muted} /></View> : null}
                  </View>
                  <Text style={{ fontFamily: font.bodySemi, fontSize: 10.5, color: on ? c.text : c.muted }} numberOfLines={1}>{em.name}</Text>
                  {locked ? <Text style={{ fontSize: 9, color: on ? c.gold : c.faint }}>LVL {em.unlock}</Text> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <Choices label="Card art" items={ARTS.map((x) => ({ key: x.key, name: x.name, locked: x.unlock > level.level, why: `LVL ${x.unlock}`, icon: x.key === 'belt' ? 'trophy' : x.key === 'mask' ? 'happy' : 'ellipse' }))} value={look.art.key} onPick={(k) => set({ card_art: k })} />
        <Choices
          label="Arena"
          items={PATTERNS.map((x) => ({ key: x.key, name: x.name, locked: !isOpen(x, level.level, eventTier), why: `LVL ${x.unlock}`, icon: 'grid', event: x.event !== undefined }))}
          value={look.pattern.key}
          onPick={(k) => set({ card_pattern: k })}
          preview={(k) => (
            <View style={{ width: 62, height: 36, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: look.color.colors[0] }}>
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 18, backgroundColor: look.color.colors[1], opacity: 0.6 }} />
              <CardPattern look={{ ...look, pattern: PATTERNS.find((x) => x.key === k)! }} width={62} height={36} />
            </View>
          )}
        />
        <Choices label="Effect (animated)" items={EFFECTS.map((x) => ({ key: x.key, name: x.name, locked: !isOpen(x, level.level, eventTier), why: `LVL ${x.unlock}`, icon: EFFECT_ICON[x.key] ?? 'sparkles', event: x.event !== undefined }))} value={look.effect.key} onPick={(k) => set({ card_effect: k })} />
        <Choices
          label="Title"
          items={[{ key: '', name: 'No title', locked: false, why: '', icon: 'remove' }, ...TITLES.map((t) => ({ key: t.key, name: t.name, locked: !titleEarned(t, level.level, allBadges, eventTier), why: t.level ? `LVL ${t.level}` : `${TIER_NAMES[t.tier ?? 1]} ${allBadges.find((b) => b.key === t.badge)?.name ?? ''}`, icon: t.event !== undefined ? 'trophy' : 'ribbon', event: t.event !== undefined }))]}
          value={look.title?.key ?? ''}
          onPick={(k) => set({ card_title: k || null })}
        />

        <Input label="Catchphrase" value={draft.catchphrase ?? ''} onChangeText={(t) => set({ catchphrase: t.slice(0, CATCHPHRASE_MAX) })} placeholder="Called it before the bell" maxLength={CATCHPHRASE_MAX} />
        <Input label="Favourite wrestler" value={draft.fav_wrestler ?? ''} onChangeText={(t) => set({ fav_wrestler: t.slice(0, FAV_MAX) })} placeholder="Who you’re a fan of" maxLength={FAV_MAX} />

        <Row gap={2} style={{ backgroundColor: c.goldSoft, padding: space(3), borderRadius: radius.md, alignItems: 'flex-start' }}>
          <Ionicons name="trophy" size={16} color={c.gold} style={{ marginTop: 2 }} />
          <P style={{ flex: 1, fontSize: 13 }}>
            <Text style={{ fontFamily: font.bodySemi }}>PLE rewards</Text> — the bigger the show, the better the gear.{' '}
            {eventTier ? `Your best so far: ${['', 'played one', 'top half', 'top 3', 'a win'][eventTier]}. ` : ''}
            {eventTier < 4 ? `Next: ${['play a PLE', 'finish in the top half of one', 'finish top 3 at one', 'win one'][eventTier]} for ${['the Premium Live Event arena', 'Fireworks and silver lights', 'the Big Match Player title and gold lights', 'Golden pyro, the PLE Champion title and platinum lights'][eventTier]}.` : 'You’ve won one — everything’s yours.'}
          </P>
        </Row>
        {next ? (
          <Row gap={2} style={{ backgroundColor: c.goldSoft, padding: space(3), borderRadius: radius.md }}>
            <Ionicons name="lock-open-outline" size={16} color={c.gold} />
            <P style={{ flex: 1, fontSize: 13 }}>Level {next.level} unlocks: <Text style={{ fontFamily: font.bodySemi }}>{next.items.join(', ')}</Text></P>
          </Row>
        ) : <P style={{ fontSize: 13, color: c.gold }}>Everything’s unlocked. Hall of Famer.</P>}

        <Button title={locked.length ? 'Save my unlocked picks' : 'Save my card'} icon="checkmark" onPress={save} loading={busy} disabled={!changed} />
        <ErrorText error={error} />
      </Card>
    </View>
  );
}

const EFFECT_ICON: Record<string, string> = { fireworks: 'sparkles', gold_pyro: 'flame', none: 'remove', shimmer: 'sunny', flashes: 'camera', sweep: 'flashlight', pyro: 'flame', confetti: 'sparkles' };

/** A row of options; locked ones show what opens them. */
function Choices({ label, items, value, onPick, preview }: { label: string; items: { key: string; name: string; locked: boolean; why: string; icon: string; event?: boolean }[]; value: string; onPick: (key: string) => void; preview?: (key: string) => React.ReactNode }) {
  return (
    <View style={{ gap: space(2) }}>
      <Label>{label}</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2) }}>
        {items.map((it) => {
          const on = value === it.key;
          return (
            <Pressable key={it.key || 'none'} onPress={() => onPick(it.key)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${it.name}${it.locked ? `, locked: tap to try it on (unlocks with ${it.why})` : ''}`}
              style={{ alignItems: 'center', gap: 4, width: 78, paddingVertical: space(2), borderRadius: radius.md, borderWidth: on ? 2 : 1, borderColor: on ? (it.locked ? c.gold : c.text) : it.event ? `${c.gold}99` : c.border, backgroundColor: it.event ? c.goldSoft : c.surfaceAlt, opacity: it.locked && !on ? 0.6 : 1 }}>
              <View>
                {preview ? preview(it.key) : <Ionicons name={it.icon as never} size={18} color={on ? c.text : c.muted} />}
                {it.locked ? <View style={{ position: 'absolute', right: preview ? -4 : -9, top: preview ? -4 : -6, backgroundColor: c.bg, borderRadius: 9, padding: 2 }}><Ionicons name="lock-closed" size={10} color={on ? c.gold : c.muted} /></View> : null}
              </View>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 10.5, color: on ? c.text : c.muted, textAlign: 'center' }} numberOfLines={2}>{it.name}</Text>
              {it.locked || it.event ? <Text style={{ fontSize: 9, color: it.event ? c.gold : on ? c.gold : c.faint, textAlign: 'center' }} numberOfLines={1}>{it.event ? '★ PLE REWARD' : it.why}</Text> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

