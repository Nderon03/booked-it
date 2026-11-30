import React, { useRef } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { Button, Row } from './ui';
import { BeltMark } from './Logo';
import { c, font, radius, space } from '@/theme/tokens';

/**
 * The night's recap, sized for WhatsApp / Instagram: score, rank, your best call, and a stamp for a
 * Perfect Card or a Blinder. One card, one share button — the same text goes out if images can't.
 */
export function Receipt({ showTitle, total, rank, of, correct, picks, best, perfect }: {
  showTitle: string; total: number; rank: number; of: number; correct: number; picks: number;
  best: { prompt: string; answer: string; share: number; points: number } | null; perfect: boolean;
}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ref = useRef<any>(null);
  const pct = best ? Math.max(1, Math.round(best.share * 100)) : 0;
  const blinder = !!best && best.share <= 0.1;
  const headline = perfect ? 'PERFECT CARD.' : blinder ? 'BLINDER.' : rank === 1 && of > 1 ? 'STOLE THE SHOW.' : 'BOOKED IT.';
  const text = [
    `BOOKED IT · ${showTitle}`,
    `${total} pts · #${rank} of ${of} · ${correct}/${picks} right${perfect ? ' · PERFECT CARD' : ''}`,
    best ? `Best call: ${best.answer} — only ${pct}% saw it coming (+${best.points})` : null,
  ].filter(Boolean).join('\n');

  async function send() {
    try {
      if (Platform.OS !== 'web' && ref.current && (await Sharing.isAvailableAsync())) {
        const uri = await captureRef(ref, { format: 'png', quality: 1 });
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your night' });
        return;
      }
    } catch {
      // fall back to text below
    }
    if (Platform.OS === 'web') {
      const nav = navigator as Navigator & { share?: (d: object) => Promise<void> };
      if (nav.share) await nav.share({ text }).catch(() => {});
      else await nav.clipboard?.writeText(text);
      return;
    }
    await Share.share({ message: text });
  }

  const medal = rank === 1 ? c.gold : rank === 2 ? c.silver : rank === 3 ? c.bronze : '#fff';
  return (
    <View style={{ gap: space(2) }}>
      <View ref={ref} collapsable={false} style={{ backgroundColor: c.primary, borderRadius: radius.xl, padding: space(5), gap: space(4), overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: 18, gap: 5, opacity: 0.18 }}>
          {[0, 1, 2].map((i) => <View key={i} style={{ height: 3, backgroundColor: '#fff' }} />)}
        </View>
        <Row style={{ justifyContent: 'space-between' }}>
          <BeltMark size={26} strap={c.bg} />
          <Text style={{ fontFamily: font.bodySemi, fontSize: 11, letterSpacing: 1.2, color: 'rgba(255,255,255,0.85)', textTransform: 'uppercase' }} numberOfLines={1}>{showTitle}</Text>
        </Row>
        <Text style={{ fontFamily: font.displayHeavy, fontSize: 44, lineHeight: 44, color: '#fff' }}>{headline}</Text>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 11, letterSpacing: 1, color: 'rgba(255,255,255,0.75)' }}>POINTS</Text>
            <Text style={{ fontFamily: font.displayHeavy, fontSize: 40, lineHeight: 42, color: '#fff' }}>{total}</Text>
          </View>
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 11, letterSpacing: 1, color: 'rgba(255,255,255,0.75)' }}>RIGHT</Text>
            <Text style={{ fontFamily: font.displayHeavy, fontSize: 28, color: '#fff' }}>{correct}/{picks}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 11, letterSpacing: 1, color: 'rgba(255,255,255,0.75)' }}>RANK</Text>
            <Text style={{ fontFamily: font.displayHeavy, fontSize: 28, color: medal }}>#{rank}<Text style={{ fontSize: 15, color: 'rgba(255,255,255,0.75)' }}> / {of}</Text></Text>
          </View>
        </Row>
        {best ? (
          <View style={{ backgroundColor: 'rgba(16,17,22,0.22)', borderRadius: radius.md, padding: space(3.5), gap: 2 }}>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 11, letterSpacing: 1, color: 'rgba(255,255,255,0.75)' }}>BEST CALL</Text>
            <Text style={{ fontFamily: font.displayHeavy, fontSize: 24, color: '#fff', textTransform: 'uppercase' }} numberOfLines={1}>{best.answer}</Text>
            <Text style={{ fontFamily: font.body, fontSize: 12.5, color: 'rgba(255,255,255,0.88)' }} numberOfLines={1}>{best.prompt}</Text>
            <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: c.gold }}>Only {pct}% saw it coming · +{best.points}</Text>
          </View>
        ) : null}
        <Text style={{ fontFamily: font.displayHeavy, fontSize: 16, color: '#fff', letterSpacing: 0.6 }}>BOOKED <Text style={{ color: c.bg }}>IT</Text></Text>
      </View>
      <Button title="Share my night" icon="share-outline" variant="secondary" onPress={send} />
    </View>
  );
}
