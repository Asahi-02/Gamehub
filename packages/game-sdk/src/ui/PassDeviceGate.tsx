import React from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';

export interface PassDeviceGateProps {
  playerName: string;
  avatarIcon?: string;
  avatarColor?: string;
  roleLabel?: string;
  instruction?: string;
  ctaLabel?: string;
  onConfirm: () => void;
}

export const PassDeviceGate: React.FC<PassDeviceGateProps> = ({
  playerName,
  avatarIcon = '🎮',
  avatarColor = '#7C3AED',
  roleLabel,
  instruction = 'Os outros jogadores devem desviar o olhar antes de revelar a tela.',
  ctaLabel,
  onConfirm,
}) => {
  return (
    <div className="max-w-lg mx-auto my-4 sm:my-8 rounded-3xl bg-white/95 dark:bg-[#14141C]/95 border-2 border-[#7C3AED]/30 dark:border-[#C084FC]/30 shadow-xl p-6 sm:p-8 text-center space-y-5">
      <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E9D5FF]/80 dark:bg-[#6D28D9]/30 text-[#6D28D9] dark:text-[#E9D5FF] text-xs font-extrabold uppercase tracking-wider">
        <Lock className="w-3.5 h-3.5" />
        Tela Protegida · Sem Spoilers
      </div>

      <div className="flex flex-col items-center gap-3">
        <div
          className="w-20 h-20 rounded-3xl flex items-center justify-center text-4xl shadow-lg"
          style={{
            backgroundColor: `${avatarColor}28`,
            border: `3px solid ${avatarColor}`,
          }}
        >
          {avatarIcon}
        </div>
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Passe o aparelho para
          </p>
          <h3 className="font-display font-bold text-3xl text-slate-900 dark:text-white">
            {playerName}
          </h3>
          {roleLabel && (
            <span className="inline-block mt-1 px-3 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
              {roleLabel}
            </span>
          )}
        </div>
      </div>

      <div className="rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-3.5 flex items-center justify-center gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
        <EyeOff className="w-4 h-4 text-rose-500 shrink-0" />
        <span>{instruction}</span>
      </div>

      <button
        type="button"
        onClick={onConfirm}
        className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] hover:from-[#5B21B6] hover:to-[#6D28D9] active:scale-[0.98] text-white font-extrabold text-sm sm:text-base px-6 py-3.5 shadow-lg shadow-violet-600/25 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] focus-visible:ring-offset-2"
      >
        <Eye className="w-5 h-5" />
        {ctaLabel || `Sou ${playerName} — Ver minha tela`}
      </button>
    </div>
  );
};
