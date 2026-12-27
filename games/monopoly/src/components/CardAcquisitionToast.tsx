import React, { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { MonopolyRoomState } from '../types';
import TitleDeedCard from './TitleDeedCard';

interface Props {
  state: MonopolyRoomState;
}

const SOURCE_LABELS = {
  BUY: 'Escritura comprada!',
  AUCTION: 'Arrematada em Leilão!',
  TRADE: 'Recebida em Negociação!',
};

export default function CardAcquisitionToast({ state }: Props) {
  const acq = state.lastAcquisition;
  const [visibleId, setVisibleId] = useState<string | null>(null);

  useEffect(() => {
    if (!acq?.id) return undefined;
    if (Date.now() - acq.timestamp > 8000) return undefined;
    setVisibleId(acq.id);
    const t = setTimeout(() => setVisibleId(null), 3200);
    return () => clearTimeout(t);
  }, [acq?.id, acq?.timestamp]);

  if (!acq || visibleId !== acq.id) return null;

  const owner = state.players?.[acq.uid];
  const sym = state.boardConfig.currencySymbol;

  return (
    <div
      onClick={() => setVisibleId(null)}
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 w-72 max-w-[90vw] cursor-pointer animate-card-fly"
    >
      <div className="rounded-3xl p-2 bg-gradient-to-br from-[#6D28D9] via-[#7C3AED] to-[#10B981] shadow-2xl">
        <div className="rounded-2xl bg-white dark:bg-[#14141C] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase text-[#7C3AED] dark:text-[#C084FC]">
              <Sparkles className="w-3.5 h-3.5" />
              {SOURCE_LABELS[acq.source] || 'Nova Escritura!'}
            </span>
            <button
              type="button"
              onClick={() => setVisibleId(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              aria-label="Fechar"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {owner && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold flex items-center gap-1.5">
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center text-sm"
                  style={{ backgroundColor: owner.avatarColor }}
                >
                  {owner.avatarIcon}
                </span>
                {owner.name}
              </span>
              {acq.price > 0 && (
                <span className="font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {sym} {acq.price}
                </span>
              )}
            </div>
          )}

          <TitleDeedCard state={state} spaceIndex={acq.spaceIndex} size="sm" />
        </div>
      </div>
    </div>
  );
}
