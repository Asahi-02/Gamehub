import React from 'react';

const PIP_MAP: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export interface DiceRollerProps {
  values: number[];
  size?: 'sm' | 'md' | 'lg';
  rolling?: boolean;
  label?: string;
}

export const DiceRoller: React.FC<DiceRollerProps> = ({
  values,
  size = 'md',
  rolling = false,
  label,
}) => {
  const boxCls =
    size === 'sm'
      ? 'w-9 h-9 p-1.5 rounded-xl'
      : size === 'lg'
      ? 'w-16 h-16 p-2.5 rounded-2xl'
      : 'w-12 h-12 p-2 rounded-2xl';
  const pipCls = size === 'sm' ? 'w-1.5 h-1.5' : size === 'lg' ? 'w-3 h-3' : 'w-2 h-2';

  return (
    <div className="inline-flex flex-col items-center gap-2">
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {values.slice(0, 6).map((v, i) => {
          const pips = PIP_MAP[Math.min(6, Math.max(1, v))] || [4];
          return (
            <div
              key={`${i}_${v}`}
              className={`${boxCls} bg-white dark:bg-[#1E1E2B] border-2 border-[#7C3AED]/60 shadow-lg grid grid-cols-3 grid-rows-3 gap-0.5 transition-transform ${
                rolling ? 'animate-bounce' : ''
              }`}
              aria-label={`Dado ${v}`}
            >
              {Array.from({ length: 9 }).map((_, idx) => (
                <span
                  key={idx}
                  className={`${pipCls} rounded-full self-center justify-self-center ${
                    pips.includes(idx)
                      ? 'bg-gradient-to-br from-[#6D28D9] to-[#10B981] dark:from-[#C084FC] dark:to-[#10B981]'
                      : 'opacity-0'
                  }`}
                />
              ))}
            </div>
          );
        })}
      </div>
      {label && <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{label}</span>}
    </div>
  );
};
