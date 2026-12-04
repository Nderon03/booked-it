/**
 * The season recap: a story-sized card (9:16) with where you finished, your numbers and your best
 * moments, to save or share as an image. The card is drawn once at full size off screen (that's
 * the one captured) and shown scaled to fit.
 */
import React, { useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Share, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { font } from '@/theme/tokens';

export const RECAP_W = 360;
export const RECAP_H = 640;

export interface Recap {
  brand: string;
  /** e.g. "2026/27 SEASON" */
  season: string;
  /** true while the season is still going: the card says "so far" */
  ongoing: boolean;
  name: string;
  /** big number and its line: "4th", "of 1,204 in the Premier League" */
  position: { big: string; line: string } | null;
  /** a second, smaller table, e.g. your group */
  also?: string | null;
  stats: { label: string; value: string }[];
  moments: { icon: string; title: string; detail: string }[];
  footer: string;
  /** [glow, deep, accent] */
  colors: [string, string, string];
}

/** "Dev's", "James'", and "Your" for the demo's You. */
export const possessive = (name: string) => (name.trim().toLowerCase() === 'you' ? 'Your' : /s$/i.test(name.trim()) ? `${name.trim()}'` : `${name.trim()}'s`);

export function RecapCard({ r, hero }: { r: Recap; hero: React.ReactNode }) {
  const [glow, deep, accent] = r.colors;
  return (
    <View style={{ width: RECAP_W, height: RECAP_H, overflow: 'hidden', backgroundColor: deep }}>
      <Svg width={RECAP_W} height={RECAP_H} style={{ position: 'absolute', left: 0, top: 0 }}>
        <Defs>
          <LinearGradient id="rcbg" x1="0" y1="0" x2="0.4" y2="1">
            <Stop offset="0" stopColor={glow} stopOpacity={0.55} />
            <Stop offset="0.55" stopColor={deep} stopOpacity={1} />
            <Stop offset="1" stopColor="#030106" stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width={RECAP_W} height={RECAP_H} fill="url(#rcbg)" />
        <Circle cx={RECAP_W * 0.85} cy={70} r={120} fill={accent} opacity={0.12} />
        <Circle cx={-20} cy={RECAP_H * 0.55} r={140} fill={glow} opacity={0.1} />
      </Svg>
      <View style={{ flex: 1, paddingHorizontal: 22, paddingTop: 24, paddingBottom: 18 }}>
        <Text style={{ fontFamily: font.displayHeavy, fontSize: 14, color: '#FFFFFF', letterSpacing: 1.2 }} numberOfLines={1}>{r.brand}</Text>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 10.5, color: accent, letterSpacing: 2, marginTop: 3 }} numberOfLines={1}>{r.season}{r.ongoing ? ' · SO FAR' : ''}</Text>
        <Text style={{ fontFamily: font.displayHeavy, fontSize: 27, color: '#FFFFFF', marginTop: 12, lineHeight: 30 }} numberOfLines={1} adjustsFontSizeToFit>{possessive(r.name)} season</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 12 }}>
          <View style={{ width: 132, height: 158, alignItems: 'center', justifyContent: 'center' }}>{hero}</View>
          <View style={{ flex: 1 }}>
            {r.position ? (
              <>
                <Text style={{ fontFamily: font.bodySemi, fontSize: 10.5, color: 'rgba(255,255,255,0.6)', letterSpacing: 1.5 }}>{r.ongoing ? 'RIGHT NOW' : 'FINISHED'}</Text>
                <Text style={{ fontFamily: font.displayHeavy, fontSize: 58, color: accent, lineHeight: 62 }}>{r.position.big}</Text>
                <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: '#FFFFFF' }}>{r.position.line}</Text>
              </>
            ) : <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: '#FFFFFF' }}>Not on the table yet</Text>}
            {r.also ? <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: 'rgba(255,255,255,0.65)', marginTop: 8 }}>{r.also}</Text> : null}
          </View>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          {r.stats.slice(0, 4).map((s) => (
            <View key={s.label} style={{ width: (RECAP_W - 44 - 8) / 2, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' }}>
              <Text style={{ fontFamily: font.displayHeavy, fontSize: 21, color: '#FFFFFF' }} numberOfLines={1} adjustsFontSizeToFit>{s.value}</Text>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 10, color: 'rgba(255,255,255,0.6)', letterSpacing: 1 }} numberOfLines={1}>{s.label.toUpperCase()}</Text>
            </View>
          ))}
        </View>

        <Text style={{ fontFamily: font.bodySemi, fontSize: 10.5, color: accent, letterSpacing: 2, marginTop: 14, marginBottom: 6 }}>BEST MOMENTS</Text>
        <View style={{ gap: 7 }}>
          {r.moments.slice(0, 3).map((m) => (
            <View key={m.title} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={m.icon as never} size={16} color={accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: '#FFFFFF' }} numberOfLines={1}>{m.title}</Text>
                <Text style={{ fontFamily: font.body, fontSize: 11.5, color: 'rgba(255,255,255,0.65)' }} numberOfLines={1}>{m.detail}</Text>
              </View>
            </View>
          ))}
          {!r.moments.length ? <Text style={{ fontFamily: font.body, fontSize: 12.5, color: 'rgba(255,255,255,0.65)' }}>Your best moments land here once results are in.</Text> : null}
        </View>

        <View style={{ flex: 1 }} />
        <Text style={{ fontFamily: font.bodySemi, fontSize: 11, color: 'rgba(255,255,255,0.55)', textAlign: 'center', letterSpacing: 1 }}>{r.footer}</Text>
      </View>
    </View>
  );
}

const fileName = (r: Recap) => `${r.brand}-${r.season}-recap`.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.png';

async function dataUrlToFile(url: string, name: string) {
  const blob = await (await fetch(url)).blob();
  return new File([blob], name, { type: 'image/png' });
}

/** The recap in a sheet: Save image and Share. */
export function SeasonRecap({ r, hero, onClose }: { r: Recap; hero: React.ReactNode; onClose: () => void }) {
  const { width: W, height: H } = useWindowDimensions();
  const shot = useRef<React.ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState<'save' | 'share' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const scale = Math.min(1, (W - 32) / RECAP_W, (H - 190) / RECAP_H);

  async function capture() {
    return captureRef(shot, { format: 'png', quality: 1, result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile', width: RECAP_W * 3, height: RECAP_H * 3 });
  }
  async function save() {
    setBusy('save'); setNote(null);
    try {
      const uri = await capture();
      if (Platform.OS === 'web') {
        const a = document.createElement('a');
        a.href = uri; a.download = fileName(r);
        document.body.appendChild(a); a.click(); a.remove();
        setNote('Saved. Post it to your story.');
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Save your season' });
      }
    } catch { setNote('Could not make the image on this device.'); }
    setBusy(null);
  }
  async function share() {
    setBusy('share'); setNote(null);
    const text = `${r.name}'s ${r.season.toLowerCase()} on ${r.brand}${r.position ? `: ${r.position.big} ${r.position.line}` : ''}`;
    try {
      const uri = await capture();
      if (Platform.OS === 'web') {
        const nav = navigator as Navigator & { canShare?: (d: object) => boolean; share?: (d: object) => Promise<void> };
        const file = await dataUrlToFile(uri, fileName(r));
        if (nav.share && nav.canShare?.({ files: [file] })) await nav.share({ files: [file], text }).catch(() => {});
        else { setBusy(null); await save(); return; }
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your season' });
      } else await Share.share({ message: text });
    } catch { setNote('Could not make the image on this device.'); }
    setBusy(null);
  }

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(3,1,6,0.92)' }} accessibilityViewIsModal>
        {/* the full-size one that gets captured, out of sight */}
        <View pointerEvents="none" style={{ position: 'absolute', left: -RECAP_W * 3, top: 0 }}>
          <View ref={shot} collapsable={false}><RecapCard r={r} hero={hero} /></View>
        </View>
        <ScrollView contentContainerStyle={{ alignItems: 'center', paddingVertical: 20, gap: 14 }}>
          <View style={{ width: RECAP_W * scale, height: RECAP_H * scale, borderRadius: 18, overflow: 'hidden' }}>
            <View style={{ width: RECAP_W, height: RECAP_H, transform: [{ translateX: -(RECAP_W * (1 - scale)) / 2 }, { translateY: -(RECAP_H * (1 - scale)) / 2 }, { scale }] }}>
              <RecapCard r={r} hero={hero} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable onPress={save} disabled={!!busy} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', opacity: pressed || busy ? 0.6 : 1 })}>
              <Ionicons name="download-outline" size={17} color="#FFFFFF" />
              <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: '#FFFFFF' }}>{busy === 'save' ? 'Saving…' : 'Save image'}</Text>
            </Pressable>
            <Pressable onPress={share} disabled={!!busy} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 999, backgroundColor: r.colors[2], opacity: pressed || busy ? 0.7 : 1 })}>
              <Ionicons name="share-social-outline" size={17} color="#0B0410" />
              <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: '#0B0410' }}>{busy === 'share' ? 'Getting it ready…' : 'Share'}</Text>
            </Pressable>
          </View>
          {note ? <Text style={{ fontFamily: font.body, fontSize: 13, color: 'rgba(255,255,255,0.7)' }}>{note}</Text> : null}
          <Pressable onPress={onClose} accessibilityRole="button" hitSlop={10}>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: 'rgba(255,255,255,0.6)' }}>Close</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}
