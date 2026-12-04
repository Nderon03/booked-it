/** "Share my card": your card in a story-sized picture, to save or send. */
import React, { useState } from 'react';
import { Button } from './ui';
import { CardStory, ShareShot, STORY_H, STORY_W } from './ShareShot';
import { possessive } from './SeasonRecap';

export const BRAND = 'BOOKED IT';
export const SITE = 'booked-it-wwe.netlify.app';

export function ShareCardButton({ name, card, lines, colors }: {
  name: string;
  /** the card, drawn at `width` */
  card: (width: number) => React.ReactNode;
  lines: string[];
  colors: [string, string, string];
}) {
  const [open, setOpen] = useState(false);
  const file = `${name}-card`.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.png';
  return (
    <>
      <Button small variant="ghost" icon="share-social-outline" title="Share my card" onPress={() => setOpen(true)} />
      {open ? (
        <ShareShot width={STORY_W} height={STORY_H} fileName={file} accent={colors[2]} text={`${possessive(name)} card on ${BRAND}. Think you can beat me? ${SITE}`}
          onClose={() => setOpen(false)}
          render={() => <CardStory brand={BRAND} title={`${possessive(name)} card`} card={card(STORY_W - 36)} lines={lines} site={SITE} colors={colors} />} />
      ) : null}
    </>
  );
}
