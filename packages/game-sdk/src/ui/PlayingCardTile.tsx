import React from 'react';
import { SUIT_META, type PlayingCard } from '../cards/cardEngine';

export interface PlayingCardTileProps {
  card?: PlayingCard | null;
  faceDown?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  highlighted?: boolean;
  disabled?: boolean;
  badge?: string;
  onClick?: () => void;
}

const SIZE_CLASSES: Record<NonNullable<PlayingCardTileProps['size']>, string> = {
  xs: 'w-9 h-13 text-[10px] rounded-lg',
  sm: 'w-12 h-[68px] text-xs rounded-xl',
  md: 'w-14 h-20 sm:w-16 sm:h-[92px] text-sm rounded-xl',
  lg: 'w-20 h-28 sm:w-24 sm:h-[136px] text-base rounded-2xl',
};

export const PlayingCardTile: React.FC<PlayingCardTileProps> = ({
  card,
  faceDown = false,
  size = 'md',
  selected = false,
  highlighted = false,
  disabled = false,
  badge,
  onClick,
}) => {
  const sizeCls = SIZE_CLASSES[size];
  const interactive = Boolean(onClick && !disabled);

  const Wrapper = onClick ? 'button' : 'div';
  const baseCls = `relative shrink-0 select-none inline-flex flex-col items-center justify-between p-1.5 border-2 transition-all duration-150 ${sizeCls} ${
    selected
      ? '-translate-y-2 border-emerald-500 ring-2 ring-emerald-500/50 shadow-xl'
      : highlighted
      ? 'border-[#7C3AED] ring-2 ring-[#C084FC]/60 shadow-lg'
      : 'border-slate-300/90 dark:border-white/20 shadow-md'
  } ${interactive ? 'cursor-pointer hover:-translate-y-1 active:scale-95' : ''} ${
    disabled ? 'opacity-50 cursor-not-allowed' : ''
  }`;

  if (faceDown || !card) {
    return (
      <Wrapper
        {...(onClick ? { type: 'button' as const, onClick, disabled } : {})}
        className={`${baseCls} bg-gradient-to-br from-[#6D28D9] via-[#7C3AED] to-[#10B981]`}
        aria-label="Carta virada para baixo"
      >
        <div className="w-full h-full rounded-lg border border-white/35 bg-white/10 flex items-center justify-center">
          <span className="text-white/85 text-sm font-black">♦</span>
        </div>
        {badge && (
          <span className="absolute -top-2 -right-2 px-1.5 py-0.5 rounded-full bg-amber-400 text-zinc-900 text-[9px] font-black shadow">
            {badge}
          </span>
        )}
      </Wrapper>
    );
  }

  const meta = SUIT_META[card.suit] || SUIT_META.spades;
  const textColor = meta.isRed ? 'text-rose-600' : 'text-slate-900';
  const isJoker = card.suit === 'joker' || card.rank === 'JOKER';

  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick, disabled } : {})}
      className={`${baseCls} bg-white ${textColor}`}
      aria-label={isJoker ? 'Coringa' : `${card.rank} de ${meta.name}`}
    >
      <div className="w-full flex items-center justify-between leading-none font-black">
        <span>{isJoker ? '★' : card.rank}</span>
        {size !== 'xs' && <span className="text-[0.85em]">{isJoker ? '' : meta.symbol}</span>}
      </div>
      <div className={`font-black leading-none ${size === 'lg' ? 'text-4xl' : size === 'xs' ? 'text-sm' : 'text-2xl'}`}>
        {meta.symbol}
      </div>
      <div className="w-full flex items-center justify-between leading-none font-black rotate-180">
        <span>{isJoker ? '★' : card.rank}</span>
        {size !== 'xs' && <span className="text-[0.85em]">{isJoker ? '' : meta.symbol}</span>}
      </div>
      {badge && (
        <span className="absolute -top-2 -right-2 px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-black shadow">
          {badge}
        </span>
      )}
    </Wrapper>
  );
};
