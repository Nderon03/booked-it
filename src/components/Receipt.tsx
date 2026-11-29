import React, { useRef } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { Button, Row } from './ui';
import { BeltMark } from './Logo';
import { c, font, radius, space } from '@/theme/tokens';

/** The brag card: your boldest correct call, sized for a WhatsApp / Instagram share. */
export function Receipt({ showTitle, prompt, answer, share, points }: { showTitle: string; prompt: string; answer: string; share: number; points: number }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ref = useRef<any>(null);
  const pct = Math.round(share * 100);
  const text = `BOOKED IT ✅ ${showTitle}\n"${prompt}"\nI called: ${answer} — only ${pct}% saw it coming (+${points} pts).`;

  async function send() {
    try {
      if (Platform.OS !== 'web' && ref.current && (await Sharing.isAvailableAsync())) {
        const uri = await captureRef(ref, { format: 'png', quality: 1 });
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your receipt' });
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

  return (
    <View style={{ gap: space(2) }}>
      <View ref={ref} collapsable={false} style={{ backgroundColor: c.primary, borderRadius: radius.xl, padding: space(5), gap: space(4), overflow: 'hidden' }}>
        {/* ring ropes across the top */}
        <View style={{ position: 'absolute', left: 0, right: 0, top: 18, gap: 5, opacity: 0.18 }}>
          {[0, 1, 2].map((i) => <View key={i} style={{ height: 3, backgroundColor: '#fff' }} />)}
        </View>
        <Row style={{ justifyContent: 'space-between' }}>
          <BeltMark size={26} strap={c.bg} />
          <Text style={{ fontFamily: font.bodySemi, fontSize: 11, letterSpacing: 1.2, color: 'rgba(255,255,255,0.85)', textTransform: 'uppercase' }}>{showTitle}</Text>
        </Row>
        <View style={{ gap: space(1) }}>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 46, lineHeight: 46, color: '#fff' }}>CALLED IT.</Text>
          <Text style={{ fontFamily: font.body, fontSize: 14, color: 'rgba(255,255,255,0.88)' }}>{prompt}</Text>
        </View>
        <View style={{ backgroundColor: 'rgba(16,17,22,0.22)', borderRadius: radius.md, padding: space(3.5), gap: 2 }}>
          <Text style={{ fontFamily: font.displayHeavy, fontSize: 26, color: '#fff', textTransform: 'uppercase' }}>{answer}</Text>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: c.gold }}>Only {pct}% saw it coming · +{points} pts</Text>
        </View>
        <Text style={{ fontFamily: font.displayHeavy, fontSize: 16, color: '#fff', letterSpacing: 0.6 }}>BOOKED <Text style={{ color: c.bg }}>IT</Text></Text>
      </View>
      <Button title="Share receipt" icon="share-outline" variant="secondary" onPress={send} />
    </View>
  );
}
