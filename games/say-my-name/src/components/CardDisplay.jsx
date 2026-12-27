import React from 'react';
import { Lock, Zap, Sparkles } from 'lucide-react';
import { CATEGORIES } from '../utils/constants';

export default function CardDisplay({
  card,
  activeCategoryId = null,
  lightningMode = false,
  hideKeyword = false,
  compact = false,
  largeText = false,
}) {
  if (!card) return null;

  const rows = [
    {
      cat: CATEGORIES.PERSONALIDADES,
      value: card.personalidade,
      subtype: card.subtipo_personalidade,
    },
    {
      cat: CATEGORIES.FILMES_TV_MUSICA,
      value: card.filmes_tv_musica,
      subtype: card.subtipo_filmes_tv_musica,
    },
    {
      cat: CATEGORIES.VALE_TUDO,
      value: card.vale_tudo,
      subtype: card.subtipo_vale_tudo,
    },
  ];

  // In normal rounds, highlight the active category strongly and keep other 2 subtle
  return (
    <div
      key={card.id || card.personalidade}
      className="animate-card-enter w-full max-w-md mx-auto rounded-[28px] overflow-hidden border-2 border-slate-200/90 dark:border-white/15 bg-white dark:bg-[#14141C] shadow-xl shadow-violet-900/10 dark:shadow-black/50"
    >
      {/* Top decorative accent bar */}
      <div className="h-2 w-full bg-gradient-to-r from-[#10B981] via-[#C084FC] to-[#6D28D9]" />

      {/* Category rows */}
      <div className={`${compact ? 'p-3 space-y-2' : 'p-4 sm:p-5 space-y-3'}`}>
        {rows.map(({ cat, value, subtype }) => {
          const isFocused = lightningMode || !activeCategoryId || activeCategoryId === cat.id;
          const isPrimary = !lightningMode && activeCategoryId === cat.id;

          return (
            <div
              key={cat.id}
              className={`rounded-2xl transition-all border-2 ${
                isPrimary
                  ? `bg-gradient-to-br ${cat.gradient} text-white border-transparent shadow-lg p-4 sm:p-5 scale-[1.01]`
                  : isFocused
                  ? `${cat.bgSoftClass} ${cat.borderClass}/40 ${compact ? 'p-2.5' : 'p-3.5'}`
                  : 'bg-slate-50/70 dark:bg-white/[0.03] border-slate-200/60 dark:border-white/5 opacity-45 p-2.5'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span
                  className={`text-[11px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                    isPrimary
                      ? 'bg-white/20 text-white'
                      : `${cat.badgeClass}`
                  }`}
                >
                  {cat.shortLabel}
                </span>
                {subtype && (
                  <span
                    className={`text-xs font-semibold ${
                      isPrimary
                        ? 'text-white/90 bg-black/15 px-2 py-0.5 rounded-full'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {subtype}
                  </span>
                )}
              </div>
              <p
                className={`font-display font-bold leading-snug ${
                  isPrimary
                    ? largeText
                      ? 'text-4xl sm:text-5xl text-white mt-2'
                      : 'text-2xl sm:text-3xl text-white mt-1.5'
                    : compact
                    ? 'text-sm text-slate-900 dark:text-white'
                    : largeText
                    ? 'text-xl sm:text-2xl text-slate-900 dark:text-white'
                    : 'text-lg text-slate-900 dark:text-white'
                }`}
              >
                {value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Palavra-Chave Footer */}
      {!hideKeyword && (
        <div
          className={`px-4 sm:px-5 py-3.5 border-t-2 ${
            lightningMode
              ? 'bg-gradient-to-r from-[#10B981] to-[#6D28D9] text-white border-transparent'
              : 'bg-white dark:bg-[#09090B] border-slate-200 dark:border-white/10'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {lightningMode ? (
                <span className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider bg-white/20 text-white px-2.5 py-1 rounded-full">
                  <Zap className="w-3.5 h-3.5" />
                  Palavra-Chave (Alvo!)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 px-2.5 py-1 rounded-full">
                  <Lock className="w-3.5 h-3.5" />
                  PROIBIDA
                </span>
              )}
            </div>
            <span
              className={`font-display font-bold ${
                lightningMode
                  ? largeText
                    ? 'text-2xl sm:text-3xl text-white flex items-center gap-1'
                    : 'text-xl sm:text-2xl text-white flex items-center gap-1'
                  : largeText
                  ? 'text-2xl sm:text-3xl text-slate-900 dark:text-white'
                  : 'text-lg sm:text-xl text-slate-900 dark:text-white'
              }`}
            >
              {lightningMode && <Sparkles className="w-4 h-4 text-amber-200" />}
              {card.palavra_chave}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
