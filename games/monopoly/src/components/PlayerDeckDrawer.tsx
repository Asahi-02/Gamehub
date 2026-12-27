import React, { useState, useEffect } from 'react';
import { X, Layers, Sparkles } from 'lucide-react';
import type { MonopolyRoomState } from '../types';
import TitleDeedCard from './TitleDeedCard';

interface Props {
  state: MonopolyRoomState;
  viewerUid: string;
  initialPlayerId: string;
  onClose: () => void;
  onBuild: (spaceIndex: number) => void;
  onSell: (spaceIndex: number) => void;
  onToggleMortgage: (spaceIndex: number) => void;
  onRequestTrade: (spaceIndex: number, ownerId: string) => void;
}

export default function PlayerDeckDrawer({
  state,
  viewerUid,
  initialPlayerId,
  onClose,
  onBuild,
  onSell,
  onToggleMortgage,
  onRequestTrade,
}: Props) {
  const [selectedUid, setSelectedUid] = useState(initialPlayerId);

  useEffect(() => {
    setSelectedUid(initialPlayerId);
  }, [initialPlayerId]);

  const orderedPlayers = (state.turnOrder || [])
    .map((id) => state.players?.[id])
    .filter(Boolean);
  const targetPlayer = state.players?.[selectedUid];
  const isOwnDeck = selectedUid === viewerUid;

  const ownedIndices = Object.entries(state.ownership || {})
    .filter(([, own]) => own.ownerId === selectedUid)
    .map(([idx]) => Number(idx))
    .sort((a, b) => a - b);

  // Group owned cards by color group / station / utility
  const groups = new Map<string, { label: string; color: string; totalInSet: number; indices: number[] }>();
  ownedIndices.forEach((idx) => {
    const sp = state.boardConfig.spaces[idx];
    if (!sp) return;
    const key = sp.group || sp.type;
    if (!groups.has(key)) {
      const totalInSet = state.boardConfig.spaces.filter((x) =>
        sp.group ? x.group === sp.group : x.type === sp.type
      ).length;
      groups.set(key, {
        label: sp.group
          ? state.boardConfig.groupNames?.[sp.group] || sp.group
          : sp.type === 'STATION'
          ? 'Estações'
          : 'Companhias',
        color: sp.colorHex || (sp.type === 'STATION' ? '#334155' : '#059669'),
        totalInSet,
        indices: [],
      });
    }
    groups.get(key)!.indices.push(idx);
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="surface-card w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-card-deal">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#6D28D9] to-[#10B981] flex items-center justify-center text-white">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-bold text-xl leading-tight">
                {isOwnDeck ? 'Minhas Cartas (Escrituras)' : `Cartas de ${targetPlayer?.name || ''}`}
              </h3>
              <p className="text-xs text-slate-500">
                {ownedIndices.length} escritura{ownedIndices.length === 1 ? '' : 's'}
                {targetPlayer && targetPlayer.jailCards > 0 && ` • ${targetPlayer.jailCards}× Saia Livre da Prisão`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Player Switcher Tabs */}
        <div className="px-4 py-2.5 flex gap-2 overflow-x-auto border-b border-slate-200 dark:border-white/10">
          {orderedPlayers.map((p) => {
            const count = Object.values(state.ownership || {}).filter((o) => o.ownerId === p.id).length;
            const active = p.id === selectedUid;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedUid(p.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 border-2 transition-all ${
                  active
                    ? 'border-[#7C3AED] bg-[#7C3AED]/10 text-[#6D28D9] dark:text-[#E9D5FF]'
                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                }`}
              >
                <span>{p.avatarIcon}</span>
                <span>{p.id === viewerUid ? 'Eu' : p.name}</span>
                <span className="px-1.5 py-0.5 rounded-full bg-black/10 dark:bg-white/10 text-[10px]">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Cards Grouped by Color */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {ownedIndices.length === 0 ? (
            <div className="py-12 text-center space-y-2 text-slate-500">
              <Layers className="w-10 h-10 mx-auto opacity-40" />
              <p className="font-bold text-sm">
                {isOwnDeck
                  ? 'Você ainda não possui nenhuma escritura.'
                  : `${targetPlayer?.name || 'Este jogador'} ainda não possui escrituras.`}
              </p>
              <p className="text-xs">
                Compre terrenos caindo neles, arremate em leilões ou negocie com outros jogadores!
              </p>
            </div>
          ) : (
            Array.from(groups.entries()).map(([key, grp]) => {
              const complete = grp.indices.length === grp.totalInSet && key !== 'STATION' && key !== 'UTILITY';
              return (
                <div key={key} className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3.5 h-3.5 rounded-full"
                        style={{ backgroundColor: grp.color }}
                      />
                      <h4 className="font-display font-bold text-base">{grp.label}</h4>
                      <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10">
                        {grp.indices.length}/{grp.totalInSet}
                      </span>
                    </div>
                    {complete && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-700 dark:text-amber-300 text-xs font-extrabold">
                        <Sparkles className="w-3.5 h-3.5" /> Monopólio Completo!
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {grp.indices.map((idx) => (
                      <TitleDeedCard
                        key={idx}
                        state={state}
                        spaceIndex={idx}
                        size="md"
                        interactiveUid={viewerUid}
                        onBuild={isOwnDeck ? onBuild : undefined}
                        onSell={isOwnDeck ? onSell : undefined}
                        onToggleMortgage={isOwnDeck ? onToggleMortgage : undefined}
                        onRequestTrade={
                          !isOwnDeck
                            ? (spIdx, owId) => {
                                onClose();
                                onRequestTrade(spIdx, owId);
                              }
                            : undefined
                        }
                      />
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
