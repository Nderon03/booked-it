/** A player card you can turn over: the front as everyone sees it, their numbers on the back. */
import React from 'react';
import { backStats, type Stats } from '@/lib/progress';
import { PlayerCard, type PlayerCardProps } from './PlayerCard';
import { CardBack, Flip } from './CardBack';
import { tierFor } from './TierFrame';
import { radius } from '@/theme/tokens';

export function FlipCard({ stats, ...card }: PlayerCardProps & { stats: Stats }) {
  const { width, level, look } = card;
  const height = Math.round(width * 0.66);
  return (
    <Flip
      width={width}
      height={height}
      label={`${card.name}'s card`}
      front={<PlayerCard {...card} />}
      back={
        <CardBack
          width={width} height={height} radius={radius.xl} tier={tierFor(level.level)} colors={look.color.colors}
          name={card.name} username={card.username ?? ''}
          levelLine={`LVL ${level.level} · ${level.title.toUpperCase()}`}
          progress={level.progress} toNext={level.nextTitle ? `${level.toNext} XP to ${level.nextTitle}` : 'Top of the card. Hall of Famer.'}
          stats={backStats(stats)}
        />
      }
    />
  );
}
