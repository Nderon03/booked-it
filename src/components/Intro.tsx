import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Button } from './ui';
import { BeltMark } from './Logo';
import { Walkthrough, type Slide } from './Walkthrough';
import { c, font, space } from '@/theme/tokens';

// v2: updated walkthrough, shown once more to everyone
const KEY = 'seen-intro-v2';

const SLIDES: Slide[] = [
  {
    icon: 'flash', color: c.primary, title: 'Call the card before the bell.',
    body: 'Here is how it works, in twenty seconds.',
    hero: (
      <View style={{ alignItems: 'center', gap: space(4) }}>
        <BeltMark size={110} />
        <Text style={{ fontFamily: font.displayHeavy, fontSize: 40, color: c.text }}>BOOKED <Text style={{ color: c.primary }}>IT</Text></Text>
      </View>
    ),
  },
  { icon: 'hand-left-outline', color: c.primary, title: 'Call the card', body: 'Before every Raw, SmackDown and PLE, pick who wins, how it ends and more. Picks stay secret until the bell.' },
  { icon: 'lock-closed', color: c.gold, title: 'Lock your surest pick', body: 'One per card: ×2 if you’re right, up to ×3 if hardly anyone else saw it. Nothing lost if you’re wrong (only “safe bets” cost).' },
  { icon: 'diamond-outline', color: c.futures, title: 'DEEP CUT', body: 'The daily trivia. Seven “name one…” questions: the fewer players who give the same right answer, the more it’s worth.' },
  { icon: 'briefcase', color: c.gold, title: 'Climb the ladder', body: 'Every show you play earns XP, with more for bold calls and a Lock that lands. Go from Rookie to Hall of Famer and unlock masks, belts and effects for your card.' },
  { icon: 'bulb-outline', color: c.gold, title: 'Sports Brain', body: 'Booked It, Grand Pix and League of My Own share one sign-in. Play all three for one rating across wrestling, F1 and football; they’re linked on your Me tab.' },
  { icon: 'people-outline', color: c.good, title: 'Bring your mates', body: 'Start a group in Groups and send the link. Take on a friend in a weekly battle: most points from Monday to Sunday wins.' },
];

/** Shown once, a moment after the first visit (after the splash). */
export function Intro() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      AsyncStorage.getItem(KEY).then((v) => live && setShow(!v)).catch(() => {});
    }, 2600);
    return () => { live = false; clearTimeout(t); };
  }, []);
  if (!show) return null;
  return <Walkthrough slides={SLIDES} done="Got it, let’s go" onClose={() => { setShow(false); AsyncStorage.setItem(KEY, '1').catch(() => {}); }} />;
}

/** The same walkthrough, any time, from Me. */
export function HowItWorksButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button small variant="ghost" icon="help-circle-outline" title="How it works" onPress={() => setOpen(true)} />
      {open ? <Walkthrough slides={SLIDES} done="Got it" onClose={() => setOpen(false)} /> : null}
    </>
  );
}
