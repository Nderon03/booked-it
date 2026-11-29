import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { c, font } from '@/theme/tokens';

/** The belt mark (no background) — same drawing as the app icon. */
export function BeltMark({ size = 40, strap = c.primary }: { size?: number; strap?: string }) {
  return (
    <Svg width={size * 1.9} height={size} viewBox="14 250 996 524">
      <Rect x="20" y="430" width="984" height="164" rx="40" fill={strap} />
      <Path d="M70 470 H160 L186 512 L160 554 H70 L44 512 Z" fill={c.gold} />
      <Path d="M864 470 H954 L980 512 L954 554 H864 L838 512 Z" fill={c.gold} />
      <Path d="M318 268 H706 L846 512 L706 756 H318 L178 512 Z" fill={c.gold} stroke={c.bg} strokeWidth="20" strokeLinejoin="round" />
      <Path d="M344 312 H680 L796 512 L680 712 H344 L228 512 Z" fill="none" stroke={c.bg} strokeOpacity="0.28" strokeWidth="10" strokeLinejoin="round" />
      <Path d="M400 520 L478 598 L632 432" fill="none" stroke={c.bg} strokeWidth="66" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Mark + wordmark. "IT" in belt red. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.4 }}>
      <BeltMark size={size} />
      <Text style={{ fontFamily: font.displayHeavy, fontSize: size * 1.05, color: c.text, letterSpacing: 0.5 }}>
        BOOKED <Text style={{ color: c.primary }}>IT</Text>
      </Text>
    </View>
  );
}
