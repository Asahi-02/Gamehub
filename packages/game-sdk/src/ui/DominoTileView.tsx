import React from 'react';
import type { DominoTile } from '../cards/cardEngine';

const PIP_MAP: Record<number, number[]> = {
  0: [],
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export interface DominoTileViewProps {
  tile: DominoTile;
  orientation?: 'horizontal' | 'vertical';
  size?: 'sm' | 'md';
  playable?: boolean;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}

const DominoHalf: React.FC<{ value: number; size: 'sm' | 'md' }> = ({ value, size }) => {
  const pips = PIP_MAP[Math.max(0, Math.min(6, value))] || [];
  const boxCls = size === 'sm' ? 'w-7 h-7 p-1' : 'w-9 h-9 p-1.5';
  const dotCls = size === 'sm' ? 'w-1.5 h-1.5' : 'w-2 h-2';
  return (
    <div className={`${boxCls} grid grid-cols-3 grid-rows-3 gap-px shrink-0`}>
      {Array.from({ length: 9 }).map((_, idx) => (
        <span
          key={idx}
          className={`${dotCls} rounded-full self-center justify-self-center ${
            pips.includes(idx) ? 'bg-slate-900 dark:bg-white' : 'opacity-0'
          }`}
        />
      ))}
    </div>
  );
};

export const DominoTileView: React.FC<DominoTileViewProps> = ({
  tile,
  orientation = 'horizontal',
  size = 'md',
  playable = false,
  selected = false,
  disabled = false,
  onClick,
}) => {
  const horiz = orientation === 'horizontal';
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick, disabled } : {})}
      aria-label={`Dominó ${tile.a} e ${tile.b}`}
      className={`shrink-0 inline-flex items-center justify-center rounded-xl border-2 bg-white dark:bg-[#1E1E2B] shadow-md transition-all ${
        horiz ? 'flex-row' : 'flex-col'
      } ${
        selected
          ? 'border-emerald-500 ring-2 ring-emerald-500/50 -translate-y-1'
          : playable
          ? 'border-[#7C3AED] ring-2 ring-[#C084FC]/50'
          : 'border-slate-300 dark:border-white/20'
      } ${onClick && !disabled ? 'cursor-pointer hover:-translate-y-0.5 active:scale-95' : ''} ${
        disabled ? 'opacity-45 cursor-not-allowed' : ''
      }`}
    >
      <DominoHalf value={tile.a} size={size} />
      <span
        className={
          horiz
            ? 'w-px h-6 bg-slate-300 dark:bg-white/25'
            : 'h-px w-6 bg-slate-300 dark:bg-white/25'
        }
      />
      <DominoHalf value={tile.b} size={size} />
    </Wrapper>
  );
};
