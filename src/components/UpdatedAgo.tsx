/**
 * "Updated 2 min ago" under live data, ticking on its own. The same in all three apps (keep them
 * in step: src/components/UpdatedAgo.tsx).
 */
import React, { useEffect, useState } from 'react';
import { Text, type TextStyle } from 'react-native';
import { updatedAgo } from '@/lib/ago';
import { c, font } from '@/theme/tokens';

export function UpdatedAgo({ at, style }: { at: number; style?: TextStyle }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(t);
  }, [at]);
  const text = updatedAgo(at, now);
  if (!text) return null;
  return <Text accessibilityLiveRegion="none" style={[{ fontFamily: font.body, fontSize: 12, color: c.muted }, style]}>{text}</Text>;
}
