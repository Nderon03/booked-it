/**
 * Keeps your place when switching light/dark. That switch rebuilds every screen (see ThemeRoot),
 * which would land a fresh page back at the top. Each page remembers how far down it was, and
 * only after a switch puts you back there, instantly (never an animated scroll). Opening a page
 * normally still starts at the top.
 */
import React, { useRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';
import { usePathname } from 'expo-router';
import { schemeVersion } from '@/theme/tokens';

const saved = new Map<string, { y: number; v: number }>();
// when the last switch happened: only pages rebuilt right then go back to their place
let lastV = schemeVersion();
let switchedAt = 0;

export function useKeepScroll(id = 'main') {
  const key = `${usePathname()}#${id}`;
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const v = schemeVersion();
  if (v !== lastV) { lastV = v; switchedAt = Date.now(); }
  const was = saved.get(key);
  // only a page rebuilt by a light/dark switch (in the last 2 seconds) goes back to where it was
  const target = useRef(was && was.v !== v && was.y > 0 && Date.now() - switchedAt < 2000 ? was.y : 0);
  const born = useRef(Date.now());
  return {
    ref,
    scrollEventThrottle: 32,
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      saved.set(key, { y: e.nativeEvent.contentOffset.y, v: schemeVersion() });
    },
    onContentSizeChange: (_w: number, h: number) => {
      const y = target.current;
      if (!y) return;
      // wait until the page is tall enough (data may still be arriving), for up to 3 seconds
      if (h >= y || Date.now() - born.current > 3000) {
        target.current = 0;
        ref.current?.scrollTo({ y, animated: false });
      }
    },
  };
}
