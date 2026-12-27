import React from 'react';
import { X } from 'lucide-react';
import type { MonopolyRoomState } from '../types';
import TitleDeedCard from './TitleDeedCard';
import {
  buildHouseAction,
  sellHouseAction,
  toggleMortgageAction,
} from '../services/monopolyService';

interface Props {
  state: MonopolyRoomState;
  uid: string;
  spaceIndex: number;
  onClose: () => void;
  onRequestTrade?: (spaceIndex: number, ownerId: string) => void;
  onBuild?: (spaceIndex: number) => void;
  onSell?: (spaceIndex: number) => void;
  onToggleMortgage?: (spaceIndex: number) => void;
}

export default function PropertyModal({
  state,
  uid,
  spaceIndex,
  onClose,
  onRequestTrade,
  onBuild,
  onSell,
  onToggleMortgage,
}: Props) {
  const space = state.boardConfig.spaces[spaceIndex];
  if (!space) return null;
  const code = state.meta.code;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-sm animate-card-deal"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute -top-3 -right-3 z-20 w-8 h-8 rounded-full bg-white dark:bg-[#1E1E2B] border border-slate-200 dark:border-white/20 shadow-md flex items-center justify-center text-slate-600 dark:text-slate-200 hover:scale-105 transition-transform"
          aria-label="Fechar"
        >
          <X className="w-4 h-4" />
        </button>

        {space.type === 'PROPERTY' || space.type === 'STATION' || space.type === 'UTILITY' ? (
          <TitleDeedCard
            state={state}
            spaceIndex={spaceIndex}
            size="lg"
            interactiveUid={uid}
            onBuild={onBuild || ((idx) => buildHouseAction(code, uid, idx))}
            onSell={onSell || ((idx) => sellHouseAction(code, uid, idx))}
            onToggleMortgage={onToggleMortgage || ((idx) => toggleMortgageAction(code, uid, idx))}
            onRequestTrade={
              onRequestTrade
                ? (idx, owId) => {
                    onClose();
                    onRequestTrade(idx, owId);
                  }
                : undefined
            }
          />
        ) : (
          <div className="surface-card p-6 text-center space-y-2">
            <h3 className="font-display font-bold text-2xl">{space.name}</h3>
            {space.type === 'GO' && (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Receba <strong>{state.boardConfig.currencySymbol} {state.boardConfig.passGoAmount}</strong> sempre que passar por aqui
                {state.settings.doubleGoBonus ? ' (e bônus em dobro ao cair exatamente!).' : '.'}
              </p>
            )}
            {space.type === 'FREE_PARKING' && (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {state.settings.freeParkingPot
                  ? `Acumulando impostos e multas: ${state.boardConfig.currencySymbol} ${state.freeParkingPot || 0}!`
                  : 'Descanso tranquilo sem cobrar ou pagar nada.'}
              </p>
            )}
            {space.type === 'JAIL' && (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Quem cai aqui está apenas visitando. Presos podem pagar fiança de {state.boardConfig.currencySymbol} {state.boardConfig.jailBailAmount}, usar carta ou tirar duplo.
              </p>
            )}
            {space.type === 'GO_TO_JAIL' && (
              <p className="text-sm text-rose-500 font-semibold">
                Vai direto para a Prisão sem receber o salário do Início!
              </p>
            )}
            {space.type === 'TAX' && (
              <p className="text-sm text-rose-500 font-bold">
                Pague {state.boardConfig.currencySymbol} {space.taxAmount || 100}.
              </p>
            )}
            {(space.type === 'CHANCE' || space.type === 'CHEST') && (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Compre uma carta de {space.type === 'CHANCE' ? 'Sorte' : 'Cofre'} com efeito imediato!
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
