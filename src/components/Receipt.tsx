import React, { useRef } from 'react';
import { Platform, Share, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { Button, H1, Label, P } from './ui';
import { c, font, radius, space } from '@/theme/tokens';

/** The brag card: your boldest correct call, ready for WhatsApp / Instagram. */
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
      <View ref={ref} collapsable={false} style={{ backgroundColor: c.primary, borderRadius: radius.lg, padding: space(5), gap: space(2) }}>
        <Label color="rgba(255,255,255,0.85)">Receipt · {showTitle}</Label>
        <H1 style={{ color: '#fff', fontSize: 44 }}>BOOKED IT</H1>
        <P style={{ color: '#fff' }}>{prompt}</P>
        <P style={{ color: '#fff', fontFamily: font.bodySemi, fontSize: 20 }}>{answer}</P>
        <P style={{ color: '#fff' }}>Only {pct}% called it · +{points} pts</P>
      </View>
      <Button title="Share receipt" variant="secondary" onPress={send} />
    </View>
  );
}
