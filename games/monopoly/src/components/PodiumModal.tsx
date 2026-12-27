import React, { useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, Medal, Home, Sparkles, RotateCcw } from 'lucide-react';
import { reportGameResult, returnToHubLobby } from '@hub/game-sdk';
import type { MonopolyRoomState } from '../types';
import { calculateNetWorth } from '../utils/boardValidator';

interface Props {
  state: MonopolyRoomState;
  isHost: boolean;
  onPlayAgain?: () => void;
  isLocal?: boolean;
  onExitLocal?: () => void;
}

export default function PodiumModal({
  state,
  isHost,
  onPlayAgain,
  isLocal = false,
  onExitLocal,
}: Props) {
  const reportedRef = useRef(false);
  const sym = state.boardConfig.currencySymbol;

  const ranked = Object.values(state.players || {})
    .map((p) => {
      const propCount = Object.values(state.ownership || {}).filter(
        (o) => o.ownerId === p.id
      ).length;
      return {
        player: p,
        netWorth: calculateNetWorth(state, p),
        propCount,
      };
    })
    .sort(
      (a, b) => Number(a.player.bankrupt) - Number(b.player.bankrupt) || b.netWorth - a.netWorth
    );

  const champion = ranked[0];

  useEffect(() => {
    confetti({
      particleCount: 100,
      spread: 80,
      origin: { y: 0.6 },
      colors: ['#6D28D9', '#C084FC', '#10B981', '#FBBF24'],
    });

    if (!isLocal && isHost && !reportedRef.current && champion) {
      reportedRef.current = true;
      const matchId = state.meta.matchId || `monopoly_${state.meta.code}_${Date.now()}`;
      reportGameResult({
        matchId,
        roomCode: state.meta.code,
        gameId: 'monopoly',
        gameName: 'Empório Magnata',
        winnerLabel: champion.player.name,
        players: ranked.map((r, idx) => ({
          uid: r.player.id,
          name: r.player.name,
          avatarIcon: r.player.avatarIcon,
          avatarColor: r.player.avatarColor,
          score: r.netWorth,
          won: idx === 0,
        })),
      }).catch(() => {});
    }
  }, [isHost, isLocal]);

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      <div className="surface-card p-6 sm:p-8 text-center space-y-4">
        <div className="w-20 h-20 mx-auto rounded-3xl bg-gradient-to-br from-amber-400 via-yellow-500 to-emerald-500 flex items-center justify-center shadow-xl">
          <Trophy className="w-10 h-10 text-white" />
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E9D5FF] dark:bg-[#6D28D9]/30 text-[#6D28D9] dark:text-[#E9D5FF] text-xs font-extrabold uppercase">
          <Sparkles className="w-3.5 h-3.5" /> Fim de Jogo • Empório Magnata
        </span>
        {champion && (
          <>
            <h2 className="font-display font-bold text-3xl sm:text-4xl">
              {champion.player.avatarIcon} {champion.player.name} venceu!
            </h2>
            <p className="text-base font-bold text-emerald-500">
              Patrimônio líquido: {sym} {champion.netWorth}
            </p>
          </>
        )}
      </div>

      {/* Ranking by Net Worth */}
      <div className="surface-card p-5 space-y-3">
        <h3 className="font-display font-bold text-lg">Ranking por Patrimônio Líquido</h3>
        <div className="space-y-2">
          {ranked.map((r, idx) => (
            <div
              key={r.player.id}
              className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-6 text-center font-extrabold">
                  {idx < 3 ? <Medal className="w-4 h-4 text-amber-500 mx-auto" /> : `${idx + 1}º`}
                </span>
                <span className="text-xl">{r.player.avatarIcon}</span>
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate">
                    {r.player.name}{' '}
                    {r.player.bankrupt && <span className="text-rose-500">(Falido)</span>}
                  </p>
                  <p className="text-xs text-slate-500">
                    Caixa: {sym} {r.player.money} • {r.propCount} imóveis
                  </p>
                </div>
              </div>
              <span className="font-display font-bold text-lg text-emerald-500 tabular-nums">
                {sym} {r.netWorth}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Match Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="surface-card p-4 text-center">
          <p className="text-[11px] font-extrabold uppercase text-slate-400">Maior Aluguel</p>
          <p className="font-display font-bold text-2xl text-[#7C3AED] dark:text-[#C084FC] mt-1">
            {sym} {state.stats?.highestRent || 0}
          </p>
          {state.stats?.highestRentReceiver && (
            <p className="text-[11px] text-slate-500">
              {state.stats.highestRentPayer} → {state.stats.highestRentReceiver}
            </p>
          )}
        </div>
        <div className="surface-card p-4 text-center">
          <p className="text-[11px] font-extrabold uppercase text-slate-400">Negociações Fechadas</p>
          <p className="font-display font-bold text-2xl text-emerald-500 mt-1">
            {state.stats?.totalTrades || 0}
          </p>
        </div>
        <div className="surface-card p-4 text-center">
          <p className="text-[11px] font-extrabold uppercase text-slate-400">Leilões Realizados</p>
          <p className="font-display font-bold text-2xl text-amber-500 mt-1">
            {state.stats?.totalAuctions || 0}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        {(isHost || isLocal) && onPlayAgain && (
          <button
            type="button"
            onClick={onPlayAgain}
            className="btn-emerald px-7 py-4 text-base"
          >
            <RotateCcw className="w-5 h-5" />
            {isLocal ? 'Jogar Novamente (Mesmo Grupo)' : 'Jogar Novamente nesta Sala'}
          </button>
        )}
        {isLocal && onExitLocal ? (
          <button type="button" onClick={onExitLocal} className="btn-primary px-7 py-4 text-base">
            <Home className="w-5 h-5" /> Voltar ao Início
          </button>
        ) : (
          <button
            type="button"
            onClick={() => returnToHubLobby(state.meta.code, isHost)}
            className="btn-primary px-7 py-4 text-base"
          >
            <Home className="w-5 h-5" /> Voltar ao Lobby do Hub
          </button>
        )}
      </div>
    </div>
  );
}
