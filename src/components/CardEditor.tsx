/**
 * Edit your player card, in tabs: Art (medallion / mask / belt and the emblem on it), Colours, Scene
 * (arena + moving effect), Title and Details, every option a real preview. Anything locked can still be tried on (the preview says what opens it);
 * saving keeps only what you've unlocked.
 */
import React, { useState } from 'react';
import { occasion } from '@/lib/occasions';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ARTS, BELTS, MASKS, MATERIALS, NOT_SHOWABLE, SHOWCASE_MAX, materialFor, shownBadges, toggleShowcase, CATCHPHRASE_MAX, EFFECTS, EMBLEMS, FAV_MAX, GEAR_COLORS, PATTERNS, TIER_NAMES, TITLES, EVENT_WHY, isOpen, keepUnlocked, lockedChoices, nextUnlock, titleEarned, tryOnLook, type CardChoices, type Look } from '@/lib/cosmetics';
import type { Badge, LevelInfo } from '@/lib/progress';
import { PlayerCard } from './PlayerCard';
import { CardEffect, CardPattern } from './CardFx';
import { Belt, Mask, Medallion } from './Art';
import { Button, Card, ErrorText, Input, Label, P, Row } from './ui';
import { c, font, radius, space } from '@/theme/tokens';

export function CardEditor({ name, username, level, streak, allBadges = [], showcase = [], eventTier = 0, occasions = [], saved, onSave }: {
  name: string; username?: string | null; level: LevelInfo; streak: number; allBadges?: Badge[]; eventTier?: number;
  /** the badges you show on your card (keys, up to SHOWCASE_MAX) */
  showcase?: string[];
  /** the real shows you've played that open limited items (lib/occasions) */
  occasions?: { key: string; tier: number }[];
  saved: CardChoices; onSave: (choices: CardChoices, showcase: string[]) => Promise<void>;
}) {
  const [draft, setDraft] = useState<CardChoices>(saved);
  const [width, setWidth] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [tab, setTab] = useState<Tab>('art');
  const showable = (b: Badge) => b.earned && !NOT_SHOWABLE.has(b.key);
  const start = shownBadges(showcase, allBadges).map((b) => b.key);
  const [shown, setShown] = useState<string[]>(start);
  const badges = shownBadges(shown, allBadges);
  // a level you're previewing from the cabinet (your mask, belt or medallion at that level), or null for yours
  const [peek, setPeek] = useState<number | null>(null);
  const set = (patch: CardChoices) => setDraft((d) => ({ ...d, ...patch }));
  // the preview shows exactly what you picked, locked or not
  // tried-on picks show as chosen; the metal and finish are your real level's
  const look = { ...tryOnLook(draft), eventTier: Math.max(1, eventTier), level: peek ?? level.level };
  const mine = { ...look, level: level.level };
  const cabinet = look.art.key === 'mask' ? MASKS : look.art.key === 'belt' ? BELTS : MATERIALS.map((x) => ({ from: x.from, name: x.m.name }));
  const peeking = peek ? cabinet.find((x) => materialFor(x.from).key === materialFor(peek).key) : null;
  const earned = [...allBadges, ...occasions];
  const locked = lockedChoices(draft, level.level, earned, eventTier);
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
  const toSave = clean(keepUnlocked(draft, saved, level.level, earned, eventTier));
  const changed = JSON.stringify(toSave) !== JSON.stringify(clean(saved)) || shown.join() !== start.join();
  const next = nextUnlock(level.level);

  async function save() {
    setError(null);
    setBusy(true);
    try {
      await onSave(toSave, shown);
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
      {locked.length || peeking ? (
        <View style={{ gap: space(2), backgroundColor: c.goldSoft, borderColor: c.gold, borderWidth: 1, borderRadius: radius.md, padding: space(3) }}>
          <Row gap={2}>
            <Ionicons name="eye-outline" size={16} color={c.gold} />
            <Text style={{ fontFamily: font.bodySemi, fontSize: 12, letterSpacing: 1, color: c.gold }}>TRYING IT ON</Text>
          </Row>
          {peeking ? <P style={{ fontSize: 13 }}>{look.art.key === 'medallion' ? `The ${peeking.name.toLowerCase()} medallion` : `The ${peeking.name} ${look.art.key === 'mask' ? 'mask' : 'belt'}`} <Text style={{ color: c.muted }}>· {peeking.from > level.level ? `unlocks at level ${peeking.from}` : `from level ${peeking.from}`}</Text></P> : null}
          {locked.map((l) => <P key={l.field} style={{ fontSize: 13 }}>{l.name} <Text style={{ color: c.muted }}>· {l.why.startsWith('level') ? 'unlocks at' : l.why.endsWith('badge') ? 'earned with a' : 'earned by'} {l.why}</Text></P>)}
          <Row gap={2} style={{ flexWrap: 'wrap' }}>
            <Button small variant="secondary" icon="arrow-undo" title="Back to my look" onPress={() => { setPeek(null); setDraft(keepUnlocked(draft, saved, level.level, earned, eventTier)); }} />
          </Row>
          <P faint style={{ fontSize: 12 }}>Everyone else sees your card without these until you unlock them. Saving keeps your unlocked picks.</P>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: space(1.5) }} accessibilityRole="tablist">
        {TABS.map((t) => {
          const on = tab === t.key;
          return (
            <Pressable key={t.key} onPress={() => setTab(t.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t.label}
              style={{ flex: 1, alignItems: 'center', gap: 3, paddingVertical: space(2.5), borderRadius: radius.md, borderWidth: on ? 2 : 1, borderColor: on ? c.primary : c.border, backgroundColor: on ? c.primarySoft : c.surface }}>
              <Ionicons name={t.icon as never} size={18} color={on ? c.text : c.muted} />
              <Text style={{ fontFamily: font.bodySemi, fontSize: 11, color: on ? c.text : c.muted }}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Card style={{ gap: space(4) }}>
        {tab === 'art' ? (
          <>
            <Section title="Show on your card">
              <Grid cols={3}>
                {ARTS.map((x) => (
                  <Tile key={x.key} name={x.name} on={look.art.key === x.key} locked={x.unlock > level.level} why={`LVL ${x.unlock}`} onPress={() => set({ card_art: x.key })} height={84}>
                    <ArtPreview look={{ ...look, art: x }} name={name} big />
                  </Tile>
                ))}
              </Grid>
            </Section>
            <Section title={look.art.key === 'mask' ? 'Mask cabinet' : look.art.key === 'belt' ? 'Belt cabinet' : 'Medallion cabinet'} hint={`${look.art.key === 'mask' ? 'Your mask changes character every couple of levels, and comes alive at the top.' : look.art.key === 'belt' ? 'Your belt is in your colours. Its plate gets grander every couple of levels, and comes alive from silver up.' : 'Your medallion takes a finer metal every couple of levels, with gems and shine at the top.'} Tap one to see it on your card.`}>
              <Grid cols={3}>
                {cabinet.map((x) => {
                  const got = level.level >= x.from;
                  const now = materialFor(level.level).key === materialFor(x.from).key;
                  const viewing = peeking ? peeking.from === x.from : now;
                  const lk = { ...mine, level: now ? level.level : x.from };
                  return (
                    <Pressable key={x.from} onPress={() => setPeek(now ? null : x.from)} accessibilityRole="button" accessibilityLabel={`Preview ${x.name}`} style={{ alignItems: 'center', gap: 2, padding: space(1.5), borderRadius: radius.md, borderWidth: viewing ? 2 : 1, borderColor: viewing ? c.gold : c.border, backgroundColor: c.surfaceAlt, opacity: got || viewing ? 1 : 0.6 }}>
                      <View style={{ height: 58, justifyContent: 'center' }}>{look.art.key === 'mask' ? <Mask look={lk} size={56} /> : look.art.key === 'belt' ? <Belt look={lk} label={initialsOf(name)} width={84} /> : <Medallion look={lk} label={initialsOf(name)} size={56} />}</View>
                      <Text style={{ fontFamily: font.bodySemi, fontSize: 11.5, color: c.text, textAlign: 'center' }} numberOfLines={1}>{x.name}</Text>
                      <Text style={{ fontFamily: font.bodySemi, fontSize: 11, letterSpacing: 0.5, color: now || viewing ? c.gold : c.faint }}>{now ? 'YOURS NOW' : viewing ? 'PREVIEWING' : got ? 'EARNED' : `LVL ${x.from}`}</Text>
                    </Pressable>
                  );
                })}
              </Grid>
            </Section>
            <Section title="Emblem" hint={`Your emblem is on your ${look.art.key === 'belt' ? 'title belt' : look.art.key === 'mask' ? 'mask' : 'medallion'}, and next to your name in every list.`}>
              <Grid cols={4}>
                {EMBLEMS.map((em) => (
                  <Tile key={em.key} name={em.name} on={look.emblem.key === em.key} locked={em.unlock > level.level} why={`LVL ${em.unlock}`} onPress={() => set({ card_emblem: em.key })} height={58}>
                    {look.art.key === 'belt'
                      ? <Medallion look={{ ...look, emblem: em }} label="" size={Math.min(54, 60)} ribbon={false} />
                      : <ArtPreview look={{ ...look, emblem: em }} name={name} />}
                  </Tile>
                ))}
              </Grid>
            </Section>
          </>
        ) : null}

        {tab === 'colours' ? (
          <Section title="Ring gear colours" hint="Your colours, everywhere: the card, your art and your badge in every list.">
            <Grid cols={4}>
              {GEAR_COLORS.map((g) => (
                <Tile key={g.key} name={g.name} on={look.color.key === g.key} locked={!isOpen(g, level.level, eventTier, earned)} why={g.occasion ? '★ LIMITED' : `LVL ${g.unlock}`} event={!!g.occasion} onPress={() => set({ card_color: g.key })} height={58}>
                  <View>
                    <MiniCard look={{ ...look, color: g, effect: EFFECTS[0] }} />
                    <View style={{ position: 'absolute', left: -4, bottom: -6 }}>
                      {look.art.key === 'mask' ? <Mask look={{ ...look, color: g }} size={34} /> : <Medallion look={{ ...look, color: g }} label="" size={32} ribbon={false} />}
                    </View>
                  </View>
                </Tile>
              ))}
            </Grid>
          </Section>
        ) : null}

        {tab === 'scene' ? (
          <>
            <Section title="Arena">
              <Grid cols={4}>
                {PATTERNS.map((x) => (
                  <Tile key={x.key} name={x.name} on={look.pattern.key === x.key} locked={!isOpen(x, level.level, eventTier, earned)} why={x.occasion ? '★ LIMITED' : x.event !== undefined ? '★ PLE' : `LVL ${x.unlock}`} event={x.event !== undefined || !!x.occasion} onPress={() => set({ card_pattern: x.key })} height={48}>
                    <MiniCard look={{ ...look, pattern: x, effect: EFFECTS[0] }} />
                  </Tile>
                ))}
              </Grid>
            </Section>
            <Section title="Effect" hint="These move on your card (they stay still if your phone asks for less motion).">
              <Grid cols={4}>
                {EFFECTS.map((x) => (
                  <Tile key={x.key} name={x.name} on={look.effect.key === x.key} locked={!isOpen(x, level.level, eventTier, earned)} why={x.occasion ? '★ LIMITED' : x.event !== undefined ? '★ PLE' : `LVL ${x.unlock}`} event={x.event !== undefined || !!x.occasion} onPress={() => set({ card_effect: x.key })} height={48}>
                    <MiniCard look={{ ...look, effect: x }} />
                  </Tile>
                ))}
              </Grid>
            </Section>
            <PleInfo eventTier={eventTier} />
          </>
        ) : null}

        {tab === 'title' ? (
          <Section title="Title" hint="Shown under your name. Earned with badges, levels and PLEs.">
            <View style={{ gap: space(2) }}>
              {[null, ...TITLES].map((t) => {
                const on = (look.title?.key ?? null) === (t?.key ?? null);
                const lockedT = t ? !titleEarned(t, level.level, earned, eventTier) : false;
                const why = !t ? '' : t.occasion ? occasion(t.occasion)?.how ?? '' : t.event !== undefined ? EVENT_WHY[t.event] : t.level ? `reaching level ${t.level}` : `a ${TIER_NAMES[t.tier ?? 1]} ${allBadges.find((b) => b.key === t.badge)?.name ?? (t.badge ?? '').replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase())} badge`;
                return (
                  <Pressable key={t?.key ?? 'none'} onPress={() => set({ card_title: t?.key ?? null })} accessibilityRole="button" accessibilityState={{ selected: on }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(3), borderRadius: radius.md, borderWidth: on ? 2 : 1, borderColor: on ? (lockedT ? c.gold : c.text) : t && t.event !== undefined ? `${c.gold}99` : c.border, backgroundColor: c.surfaceAlt, opacity: lockedT && !on ? 0.6 : 1 }}>
                    <View style={{ flex: 1, gap: 4, alignItems: 'flex-start' }}>
                      {t ? (
                        <View style={{ borderWidth: 1, borderColor: c.gold, backgroundColor: 'rgba(12,12,16,0.6)', paddingHorizontal: 7, paddingVertical: 2, transform: [{ skewX: '-12deg' }] }}>
                          <Text style={{ fontFamily: font.bodySemi, fontSize: 11, letterSpacing: 1, color: c.gold }}>★ {t.name.toUpperCase()}</Text>
                        </View>
                      ) : <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: c.muted }}>No title</Text>}
                      {lockedT ? <Row gap={1}><Ionicons name="lock-closed" size={10} color={on ? c.gold : c.faint} /><Text style={{ fontFamily: font.body, fontSize: 11.5, color: on ? c.gold : c.faint }}>Earned by {why}</Text></Row> : null}
                    </View>
                    {!lockedT && t ? <Ionicons name="checkmark-circle" size={16} color={on ? c.good : c.faint} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </Section>
        ) : null}

        {tab === 'badges' ? (
          <Section title="Badges on your card" hint={`Tap up to ${SHOWCASE_MAX} earned badges to show them on your card, your profile and your card peek. A fourth replaces the oldest.`}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
              {[...allBadges].sort((a, b) => Number(showable(b)) - Number(showable(a))).map((b) => {
                const on = shown.includes(b.key);
                const ok = showable(b);
                const col = [c.faint, c.bronze, c.silver, c.gold, '#A88BFA'][b.tier];
                return (
                  <Pressable key={b.key} disabled={!ok} onPress={() => setShown((s) => toggleShowcase(s, b.key))} accessibilityRole="button" accessibilityState={{ selected: on, disabled: !ok }}
                    accessibilityLabel={`${b.name}${b.earned ? `, ${b.tierName}` : ', not earned yet'}${on ? ', on your card' : ''}`}
                    style={{ flexBasis: '47%', flexGrow: 1, backgroundColor: on ? c.surface : c.surfaceAlt, borderRadius: radius.md, borderWidth: on ? 2 : 1, borderColor: on ? col : b.earned ? `${col}66` : c.border, padding: space(2.5), gap: 3, opacity: ok ? 1 : 0.5 }}>
                    <Row gap={2}>
                      <Ionicons name={b.icon as never} size={16} color={b.earned ? col : c.faint} />
                      <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: c.text, flex: 1 }} numberOfLines={1}>{b.name}</Text>
                      {ok ? <Ionicons name={on ? 'checkmark-circle' : 'add-circle-outline'} size={16} color={on ? c.good : c.faint} /> : <Ionicons name="lock-closed" size={12} color={c.faint} />}
                    </Row>
                    <Text style={{ fontFamily: font.body, fontSize: 11.5, color: c.muted }} numberOfLines={1}>{b.earned && !ok ? 'Private, can’t be shown' : `${b.tierName ? `${b.tierName} · ` : ''}${b.count}${b.next !== null ? `/${b.next}` : ''}`}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 11, letterSpacing: 0.6, color: c.faint }}>{shown.length}/{SHOWCASE_MAX} ON YOUR CARD</Text>
          </Section>
        ) : null}

        {tab === 'details' ? (
          <>
            <Input label="Catchphrase" value={draft.catchphrase ?? ''} onChangeText={(t) => set({ catchphrase: t.slice(0, CATCHPHRASE_MAX) })} placeholder="Called it before the bell" maxLength={CATCHPHRASE_MAX} />
            <Input label="Favourite wrestler" value={draft.fav_wrestler ?? ''} onChangeText={(t) => set({ fav_wrestler: t.slice(0, FAV_MAX) })} placeholder="Who you’re a fan of" maxLength={FAV_MAX} />
          </>
        ) : null}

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

type Tab = 'art' | 'colours' | 'scene' | 'title' | 'badges' | 'details';
const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'art', label: 'Art', icon: 'brush' },
  { key: 'colours', label: 'Colours', icon: 'color-palette' },
  { key: 'scene', label: 'Scene', icon: 'image' },
  { key: 'title', label: 'Title', icon: 'ribbon' },
  { key: 'badges', label: 'Badges', icon: 'medal' },
  { key: 'details', label: 'Details', icon: 'create' },
];

const initialsOf = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space(2) }}>
      <Label>{title}</Label>
      {hint ? <P faint style={{ fontSize: 12, marginTop: -space(1) }}>{hint}</P> : null}
      {children}
    </View>
  );
}

/** how wide each tile is, so previews can size themselves to fit */
const TileWidth = React.createContext(80);

/** Tiles in columns; on narrow phones it drops columns so nothing is cramped (tiles stay ≥ 76px). */
function Grid({ cols, children }: { cols: number; children: React.ReactNode }) {
  const [w, setW] = useState(0);
  const gap = space(2);
  const fit = w ? Math.max(2, Math.min(cols, Math.floor((w + gap) / (76 + gap)))) : cols;
  const tileW = w ? Math.floor((w - gap * (fit - 1)) / fit) : 0;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
      <TileWidth.Provider value={tileW}>
        {tileW ? React.Children.map(children, (ch) => <View style={{ width: tileW }}>{ch}</View>) : null}
      </TileWidth.Provider>
    </View>
  );
}

/** One option: a real preview, its name, and (if locked) what opens it. Locked ones can still be tried on. */
function Tile({ name, on, locked, why, event, onPress, height, children }: { name: string; on: boolean; locked: boolean; why: string; event?: boolean; onPress: () => void; height: number; children: React.ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${name}${locked ? `, locked: tap to try it on (${why})` : ''}`}
      style={({ pressed }) => ({ borderRadius: radius.md, borderWidth: on ? 2 : 1, borderColor: on ? (locked ? c.gold : c.text) : event ? `${c.gold}99` : c.border, backgroundColor: event ? c.goldSoft : c.surfaceAlt, padding: space(1.5), gap: 4, alignItems: 'center', opacity: locked && !on ? 0.62 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <View style={{ height, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' }}>{children}</View>
      <Text style={{ fontFamily: font.bodySemi, fontSize: 11, color: on ? c.text : c.muted, textAlign: 'center' }} numberOfLines={1}>{name}</Text>
      {locked || event ? (
        <Row gap={1}>
          {locked ? <Ionicons name="lock-closed" size={9} color={on ? c.gold : c.faint} /> : null}
          <Text style={{ fontSize: 11, color: event ? c.gold : on ? c.gold : c.faint }} numberOfLines={1}>{why}</Text>
        </Row>
      ) : null}
      {on ? <View style={{ position: 'absolute', top: 4, right: 4 }}><Ionicons name="checkmark-circle" size={15} color={locked ? c.gold : c.good} /></View> : null}
    </Pressable>
  );
}

/** Your chosen art (medallion / mask / belt) in a given look, sized for a tile. */
function ArtPreview({ look, name, big }: { look: Look; name: string; big?: boolean }) {
  const room = React.useContext(TileWidth) - space(3);
  const k = look.art.key;
  if (k === 'belt') return <Belt look={look} label={initialsOf(name)} width={Math.min(big ? 100 : 76, room)} />;
  if (k === 'mask') return <Mask look={look} size={Math.min(big ? 76 : 54, room)} />;
  return <Medallion look={look} label={initialsOf(name)} size={Math.min(big ? 76 : 54, room)} />;
}

/** A tiny card: your colours with an arena and (moving) effect. */
function MiniCard({ look }: { look: Look }) {
  const w = Math.min(74, React.useContext(TileWidth) - space(3));
  const h = Math.round(w * 0.62);
  return (
    <View style={{ width: w, height: h, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: look.color.colors[1] }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: h * 0.55, backgroundColor: look.color.colors[0], opacity: 0.85 }} />
      <CardPattern look={look} width={w} height={h} />
      <CardEffect look={look} width={w} height={h} />
    </View>
  );
}

/** How PLE rewards work, and what's next for you. */
function PleInfo({ eventTier }: { eventTier: number }) {
  return (
    <Row gap={2} style={{ backgroundColor: c.goldSoft, padding: space(3), borderRadius: radius.md, alignItems: 'flex-start' }}>
      <Ionicons name="trophy" size={16} color={c.gold} style={{ marginTop: 2 }} />
      <P style={{ flex: 1, fontSize: 13 }}>
        <Text style={{ fontFamily: font.bodySemi }}>PLE rewards</Text>, the bigger the show, the better the gear.{' '}
        {eventTier ? `Your best so far: ${['', 'played one', 'top half', 'top 3', 'a win'][eventTier]}. ` : ''}
        {eventTier < 4 ? `Next: ${['play a PLE', 'finish in the top half of one', 'finish top 3 at one', 'win one'][eventTier]} for ${['the Premium Live Event arena', 'Fireworks and silver lights', 'the Big Match Player title and gold lights', 'Golden pyro, the PLE Champion title and platinum lights'][eventTier]}.` : 'You’ve won one. Everything’s yours.'}
      </P>
    </Row>
  );
}
