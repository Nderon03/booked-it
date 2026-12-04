/**
 * Share a picture of something: draws `render()` once at full size off screen (that's the one
 * captured), shows it scaled to fit, with Save image and Share. Used for sharing your card.
 */
import React, { useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Share, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { font } from '@/theme/tokens';

export const STORY_W = 360;
export const STORY_H = 640;

async function dataUrlToFile(url: string, name: string) {
  const blob = await (await fetch(url)).blob();
  return new File([blob], name, { type: 'image/png' });
}

export function ShareShot({ width, height, fileName, text, accent, render, onClose }: {
  width: number; height: number; fileName: string; text: string; accent: string;
  render: () => React.ReactNode; onClose: () => void;
}) {
  const { width: W, height: H } = useWindowDimensions();
  const shot = useRef<React.ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState<'save' | 'share' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const scale = Math.min(1, (W - 32) / width, (H - 190) / height);

  const capture = () => captureRef(shot, { format: 'png', quality: 1, result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile', width: width * 3, height: height * 3 });
  async function save() {
    setBusy('save'); setNote(null);
    try {
      const uri = await capture();
      if (Platform.OS === 'web') {
        const a = document.createElement('a');
        a.href = uri; a.download = fileName;
        document.body.appendChild(a); a.click(); a.remove();
        setNote('Saved. Post it to your story or group chat.');
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Save your card' });
      }
    } catch { setNote('Could not make the image on this device.'); }
    setBusy(null);
  }
  async function share() {
    setBusy('share'); setNote(null);
    try {
      const uri = await capture();
      if (Platform.OS === 'web') {
        const nav = navigator as Navigator & { canShare?: (d: object) => boolean; share?: (d: object) => Promise<void> };
        const file = await dataUrlToFile(uri, fileName);
        if (nav.share && nav.canShare?.({ files: [file] })) await nav.share({ files: [file], text }).catch(() => {});
        else { setBusy(null); await save(); return; }
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your card' });
      } else await Share.share({ message: text });
    } catch { setNote('Could not make the image on this device.'); }
    setBusy(null);
  }

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(3,3,6,0.92)' }} accessibilityViewIsModal>
        <View pointerEvents="none" style={{ position: 'absolute', left: -width * 3, top: 0 }}>
          <View ref={shot} collapsable={false}>{render()}</View>
        </View>
        <ScrollView contentContainerStyle={{ alignItems: 'center', paddingVertical: 20, gap: 14 }}>
          <View style={{ width: width * scale, height: height * scale, borderRadius: 18, overflow: 'hidden' }}>
            <View style={{ width, height, transform: [{ translateX: -(width * (1 - scale)) / 2 }, { translateY: -(height * (1 - scale)) / 2 }, { scale }] }}>
              {render()}
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable onPress={save} disabled={!!busy} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', opacity: pressed || busy ? 0.6 : 1 })}>
              <Ionicons name="download-outline" size={17} color="#FFFFFF" />
              <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: '#FFFFFF' }}>{busy === 'save' ? 'Saving…' : 'Save image'}</Text>
            </Pressable>
            <Pressable onPress={share} disabled={!!busy} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 999, backgroundColor: accent, opacity: pressed || busy ? 0.7 : 1 })}>
              <Ionicons name="share-social-outline" size={17} color="#0B0B0E" />
              <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: '#0B0B0E' }}>{busy === 'share' ? 'Getting it ready…' : 'Share'}</Text>
            </Pressable>
          </View>
          {note ? <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: '#FFFFFF', opacity: 0.8 }}>{note}</Text> : null}
          <Pressable onPress={onClose} accessibilityRole="button" style={{ padding: 10 }}>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: '#FFFFFF', opacity: 0.7 }}>Close</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

/**
 * A story-sized frame (9:16) for a card: the brand, whose card it is, the card itself, a line or
 * two about you, and where to play.
 */
export function CardStory({ brand, title, card, lines, site, colors }: {
  brand: string; title: string; card: React.ReactNode; lines: string[]; site: string;
  /** [glow, deep, accent] */
  colors: [string, string, string];
}) {
  const [glow, deep, accent] = colors;
  return (
    <View style={{ width: STORY_W, height: STORY_H, overflow: 'hidden', backgroundColor: deep }}>
      <Svg width={STORY_W} height={STORY_H} style={{ position: 'absolute', left: 0, top: 0 }}>
        <Defs>
          <LinearGradient id="csbg" x1="0" y1="0" x2="0.4" y2="1">
            <Stop offset="0" stopColor={glow} stopOpacity={0.6} />
            <Stop offset="0.55" stopColor={deep} stopOpacity={1} />
            <Stop offset="1" stopColor="#030106" stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width={STORY_W} height={STORY_H} fill="url(#csbg)" />
        <Circle cx={STORY_W * 0.85} cy={80} r={130} fill={accent} opacity={0.13} />
        <Circle cx={-10} cy={STORY_H * 0.72} r={150} fill={glow} opacity={0.12} />
      </Svg>
      <View style={{ flex: 1, paddingHorizontal: 22, paddingTop: 28, paddingBottom: 22, justifyContent: 'space-between' }}>
        <View>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 14, color: '#FFFFFF', letterSpacing: 1.2 }} numberOfLines={1}>{brand}</Text>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 28, color: '#FFFFFF', marginTop: 10, lineHeight: 31 }} numberOfLines={1} adjustsFontSizeToFit>{title}</Text>
        </View>
        <View style={{ alignItems: 'center' }}>{card}</View>
        <View style={{ gap: 4 }}>
          {lines.map((l, i) => (
            <Text key={i} style={{ fontFamily: i ? font.bodySemi : font.displayHeavy, fontSize: i ? 13 : 18, color: i ? 'rgba(255,255,255,0.8)' : '#FFFFFF' }} numberOfLines={1}>{l}</Text>
          ))}
        </View>
        <View style={{ borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.18)', paddingTop: 12 }}>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 12, color: accent, letterSpacing: 1.6 }}>THINK YOU CAN BEAT ME?</Text>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: '#FFFFFF', marginTop: 2 }}>Play free at {site}</Text>
        </View>
      </View>
    </View>
  );
}
