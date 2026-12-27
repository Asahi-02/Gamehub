import React, { useEffect, useRef } from 'react';
import { ArrowLeft, Medal, RotateCcw, Trophy } from 'lucide-react';
import { playSfx } from '../audio/sfx';
import { reportGameResult } from '../hubBridge';
import type { GameResultPayload } from '../types';

export interface PodiumEntry {
  id: string;
  name: string;
  avatarIcon?: string;
  avatarColor?: string;
  score: number;
  subtitle?: string;
}

export interface MatchPodiumCardProps {
  title?: string;
  winnerLabel: string;
  subtitle?: string;
  entries: PodiumEntry[];
  scoreSuffix?: string;
  isHost: boolean;
  isLocal?: boolean;
  matchResultPayload?: GameResultPayload;
  onPlayAgain?: () => void;
  onReturn?: () => void;
  returnLabel?: string;
}

const CONFETTI_PIECES = [
  { left: '8%', color: '#7C3AED', delay: '0s', rot: '18deg' },
  { left: '18%', color: '#10B981', delay: '0.15s', rot: '-24deg' },
  { left: '30%', color: '#C084FC', delay: '0.05s', rot: '42deg' },
  { left: '42%', color: '#F59E0B', delay: '0.25s', rot: '-15deg' },
  { left: '54%', color: '#10B981', delay: '0.1s', rot: '28deg' },
  { left: '66%', color: '#7C3AED', delay: '0.22s', rot: '-35deg' },
  { left: '78%', color: '#C084FC', delay: '0.08s', rot: '12deg' },
  { left: '90%', color: '#F59E0B', delay: '0.18s', rot: '-20deg' },
];

export const MatchPodiumCard: React.FC<MatchPodiumCardProps> = ({
  title = 'Fim de Partida!',
  winnerLabel,
  subtitle,
  entries,
  scoreSuffix = 'pts',
  isHost,
  isLocal = false,
  matchResultPayload,
  onPlayAgain,
  onReturn,
  returnLabel,
}) => {
  const reportedRef = useRef<string | null>(null);

  useEffect(() => {
    playSfx('win');
  }, []);

  useEffect(() => {
    if (!isHost || isLocal || !matchResultPayload?.matchId) return;
    if (reportedRef.current === matchResultPayload.matchId) return;
    reportedRef.current = matchResultPayload.matchId;
    reportGameResult(matchResultPayload).catch(() => {});
  }, [isHost, isLocal, matchResultPayload]);

  const sorted = [...entries].sort((a, b) => b.score - a.score);

  return (
    <div className="relative overflow-hidden max-w-2xl mx-auto rounded-3xl bg-white/95 dark:bg-[#14141C]/95 border border-slate-200/80 dark:border-white/10 shadow-2xl p-6 sm:p-8 space-y-6 text-center">
      {/* Pure CSS celebration dots (reduced-motion safe) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-20 overflow-hidden">
        {CONFETTI_PIECES.map((p, i) => (
          <span
            key={i}
            className="absolute top-2 w-2.5 h-4 rounded-sm opacity-75 animate-bounce"
            style={{
              left: p.left,
              backgroundColor: p.color,
              transform: `rotate(${p.rot})`,
              animationDelay: p.delay,
              animationDuration: '1.8s',
            }}
          />
        ))}
      </div>

      <div className="relative space-y-2 pt-2">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 flex items-center justify-center shadow-lg shadow-amber-500/30">
          <Trophy className="w-9 h-9 text-white" />
        </div>
        <p className="text-xs font-extrabold uppercase tracking-wider text-[#7C3AED] dark:text-[#C084FC]">
          {title}
        </p>
        <h2 className="font-display font-bold text-3xl sm:text-4xl text-slate-900 dark:text-white">
          {winnerLabel}
        </h2>
        {subtitle && (
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            {subtitle}
          </p>
        )}
      </div>

      <div className="space-y-2.5 text-left">
        {sorted.map((entry, idx) => (
          <div
            key={entry.id}
            className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border ${
              idx === 0
                ? 'bg-amber-50/80 dark:bg-amber-500/10 border-amber-400/50'
                : 'bg-slate-50 dark:bg-white/[0.04] border-slate-200/70 dark:border-white/10'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-7 text-center font-extrabold text-sm shrink-0">
                {idx < 3 ? (
                  <Medal
                    className={`w-5 h-5 mx-auto ${
                      idx === 0
                        ? 'text-amber-500'
                        : idx === 1
                        ? 'text-slate-400'
                        : 'text-amber-700'
                    }`}
                  />
                ) : (
                  `${idx + 1}º`
                )}
              </span>
              {entry.avatarIcon && (
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0"
                  style={{
                    backgroundColor: `${entry.avatarColor || '#7C3AED'}28`,
                    border: `2px solid ${entry.avatarColor || '#7C3AED'}`,
                  }}
                >
                  {entry.avatarIcon}
                </div>
              )}
              <div className="min-w-0">
                <p className="font-bold text-sm text-slate-900 dark:text-white truncate">
                  {entry.name}
                </p>
                {entry.subtitle && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {entry.subtitle}
                  </p>
                )}
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold text-sm tabular-nums shrink-0">
              {entry.score} {scoreSuffix}
            </span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap justify-center gap-3 pt-2">
        {onPlayAgain && (isHost || isLocal) && (
          <button
            type="button"
            onClick={onPlayAgain}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#059669] hover:from-[#059669] hover:to-[#047857] active:scale-[0.98] text-white font-bold px-6 py-3 shadow-lg shadow-emerald-600/25 transition-all"
          >
            <RotateCcw className="w-4 h-4" />
            {isLocal ? 'Jogar Novamente (Mesmo Grupo)' : 'Jogar Novamente'}
          </button>
        )}
        {onReturn && (isHost || isLocal) && (
          <button
            type="button"
            onClick={onReturn}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#E9D5FF] hover:bg-[#DDD6FE] dark:bg-[#C084FC]/20 dark:hover:bg-[#C084FC]/30 text-[#5B21B6] dark:text-[#E9D5FF] font-bold px-5 py-3 active:scale-[0.98] transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
            {returnLabel || (isLocal ? 'Voltar ao Hub' : 'Voltar ao Lobby')}
          </button>
        )}
      </div>
    </div>
  );
};
