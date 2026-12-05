/**
 * The results moment, the same in all three apps (keep them in step: src/components/RevealMoment.tsx):
 *   1. a full-screen "RESULTS ARE IN" with the event's name: Reveal, or Not yet (no spoilers)
 *   2. your score counting up, where it left you, and your best call
 * Each app decides when to show it and what goes in it; this is only how it looks and feels.
 */
import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Modal, ScrollView, Text, View } from 'react-native';
import { Button, P } from './ui';
import { c, font, radius, space } from '@/theme/tokens';

/** The dimmed full-screen layer both steps sit on. */
export function RevealModal({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(5,6,9,0.96)' }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space(5), gap: space(5), maxWidth: 480, width: '100%', alignSelf: 'center' }}>
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

/** Step 1: "Results are in" (always on the dark layer, so fixed light colours). */
export function RevealGate({ mark, kicker = 'RESULTS ARE IN', title, blurb, onReveal, onLater }: {
  mark?: React.ReactNode; kicker?: string; title: string; blurb: string; onReveal: () => void; onLater: () => void;
}) {
  return (
    <View style={{ alignItems: 'center', gap: space(4) }}>
      {mark}
      <View style={{ alignItems: 'center', gap: space(1) }}>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 12, letterSpacing: 1.6, color: '#F5C451' }}>{kicker}</Text>
        <Text style={{ fontFamily: font.displayHeavy, fontSize: 34, lineHeight: 37, color: '#fff', textAlign: 'center' }}>{title.toUpperCase()}</Text>
        <Text style={{ fontFamily: font.body, fontSize: 15, lineHeight: 21, color: 'rgba(255,255,255,0.78)', textAlign: 'center' }}>{blurb}</Text>
      </View>
      <View style={{ width: '100%', gap: space(2) }}>
        <Button title="Reveal my result" icon="eye" onPress={onReveal} />
        <Button title="Not yet, no spoilers" variant="ghost" onPress={onLater} />
      </View>
    </View>
  );
}

/** A number that counts up to `to` (straight there with reduced motion). */
export function useCountUp(to: number, ms = 900): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    let raf = 0;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduce) => {
      if (!live) return;
      if (reduce || to === 0) { setN(to); return; }
      const start = Date.now();
      const step = () => {
        const t = Math.min(1, (Date.now() - start) / ms);
        setN(Math.round(to * (1 - Math.pow(1 - t, 3))));
        if (t < 1 && live) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    });
    return () => { live = false; cancelAnimationFrame(raf); };
  }, [to, ms]);
  return n;
}

/** Step 2: your score, where it left you, your best call. */
export function ScoreReveal({ label, points, rank, of, line, best, tag }: {
  /** e.g. "Race · Abu Dhabi Grand Prix" */
  label: string;
  points: number;
  rank?: number;
  of?: number;
  /** e.g. "7 of 11 right" */
  line: string;
  best?: { title: string; detail: string } | null;
  /** e.g. "PROVISIONAL" */
  tag?: string | null;
}) {
  const shown = useCountUp(points);
  return (
    <View accessible accessibilityLabel={`${label}. ${points} points${rank ? `, ${rank} of ${of}` : ''}. ${line}.${best ? ` Best call: ${best.title}, ${best.detail}.` : ''}`}
      style={{ gap: space(3), padding: space(5), borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space(2) }}>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 12, letterSpacing: 1.2, color: c.muted, flexShrink: 1 }} numberOfLines={2}>{label.toUpperCase()}</Text>
        {tag ? <Text style={{ fontFamily: font.bodySemi, fontSize: 11, letterSpacing: 1, color: c.gold }}>{tag}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: font.displayHeavy, fontSize: 56, lineHeight: 58, color: c.text }}>{points > 0 ? '+' : ''}{shown}<Text style={{ fontSize: 22, color: c.muted }}> pts</Text></Text>
        {rank && of ? (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontFamily: font.displayHeavy, fontSize: 26, color: rank === 1 ? c.gold : c.text }}>#{rank}</Text>
            <Text style={{ fontFamily: font.body, fontSize: 12, color: c.faint }}>of {of}</Text>
          </View>
        ) : null}
      </View>
      <P muted style={{ fontSize: 13.5 }}>{line}</P>
      {best ? (
        <View style={{ gap: 2, paddingTop: space(3), borderTopWidth: 1, borderTopColor: c.border }}>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 11, letterSpacing: 1.2, color: c.gold }}>BEST CALL</Text>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: c.text }}>{best.title}</Text>
          <P muted style={{ fontSize: 13 }}>{best.detail}</P>
        </View>
      ) : null}
    </View>
  );
}
