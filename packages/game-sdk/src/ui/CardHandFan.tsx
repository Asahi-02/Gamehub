import React from 'react';
import type { PlayingCard } from '../cards/cardEngine';
import { PlayingCardTile } from './PlayingCardTile';

export interface CardHandFanProps {
  cards: PlayingCard[];
  selectedIds?: string[];
  playableIds?: string[] | null;
  faceDown?: boolean;
  size?: 'sm' | 'md';
  emptyLabel?: string;
  onCardClick?: (card: PlayingCard, index: number) => void;
}

export const CardHandFan: React.FC<CardHandFanProps> = ({
  cards,
  selectedIds = [],
  playableIds = null,
  faceDown = false,
  size = 'md',
  emptyLabel = 'Sem cartas na mão',
  onCardClick,
}) => {
  if (!cards || cards.length === 0) {
    return (
      <div className="py-5 text-center text-xs font-semibold text-slate-400 italic">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="w-full overflow-x-auto pb-2 pt-3 px-1">
      <div className="flex items-end justify-start sm:justify-center gap-1.5 min-w-max mx-auto">
        {cards.map((card, idx) => {
          const isSelected = selectedIds.includes(card.id);
          const isAllowed = playableIds === null || playableIds.includes(card.id);
          return (
            <PlayingCardTile
              key={card.id}
              card={card}
              faceDown={faceDown}
              size={size}
              selected={isSelected}
              highlighted={playableIds !== null && isAllowed && !isSelected}
              disabled={playableIds !== null && !isAllowed}
              onClick={onCardClick ? () => onCardClick(card, idx) : undefined}
            />
          );
        })}
      </div>
    </div>
  );
};
