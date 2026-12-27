import React, { useState, useEffect, useRef } from 'react';
import { Check, Sparkles, Clock, Play } from 'lucide-react';
import AvatarBadge from './AvatarBadge';
import { CATEGORIES, GAME_MODES } from '../utils/constants';
import {
  finalizeDraftAndStartRound1,
  submitDraftSelection,
} from '../services/roomService';
import { sound } from '../utils/sound';

export default function DraftScreen({ room, user, isHost, privateData }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const autoStartedRef = useRef(false);

  const { meta, settings, players, game, draftStatus } = room;
  const code = meta.code;
  const isTeams = settings?.mode !== GAME_MODES.FFA;
  const hand = privateData?.draftHand || [];
  const requiredKeepCount = isTeams ? 5 : Math.max(1, hand.length - 2);
  const alreadySubmitted = Boolean(draftStatus?.[user?.uid]);

  const turnOrder = game?.turnOrder || [];
  const allReady =
    turnOrder.length > 0 && turnOrder.every((uid) => draftStatus?.[uid] === true);

  // Host automatically finalizes draft once everyone clicks Ready
  useEffect(() => {
    if (isHost && allReady && !autoStartedRef.current) {
      autoStartedRef.current = true;
      finalizeDraftAndStartRound1(code, room).catch(() => {
        autoStartedRef.current = false;
      });
    }
  }, [isHost, allReady, code, room]);

  const toggleCard = (cardUid) => {
    if (alreadySubmitted) return;
    setSelectedIds((prev) => {
      if (prev.includes(cardUid)) {
        return prev.filter((id) => id !== cardUid);
      }
      if (prev.length >= requiredKeepCount) return prev;
      return [...prev, cardUid];
    });
  };

  const handleConfirm = async () => {
    if (selectedIds.length !== requiredKeepCount || alreadySubmitted) return;
    setSubmitting(true);
    try {
      const chosen = hand.filter((c) => selectedIds.includes(c._uid || c.id));
      await submitDraftSelection(code, user.uid, chosen);
      sound.playCorrect();
    } finally {
      setSubmitting(false);
    }
  };

  const activeCategory = isTeams
    ? CATEGORIES[settings?.category] || CATEGORIES.PERSONALIDADES
    : null;

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
      {/* Header */}
      <div className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#E9D5FF] dark:bg-[#6D28D9]/30 text-[#6D28D9] dark:text-[#E9D5FF]">
            <Sparkles className="w-3.5 h-3.5" />
            Fase de Draft Privado
          </div>
          <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
            {isTeams
              ? `Escolha exatamente 5 de suas ${hand.length} cartas`
              : `Descarte 2 cartas (selecione ${requiredKeepCount} para manter)`}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {isTeams ? (
              <>
                Categoria ativa: <strong className={activeCategory.textClass}>{activeCategory.label}</strong>. As 3 cartas não selecionadas serão descartadas.
              </>
            ) : (
              'Você jogará com essas cartas nas 3 categorias (Personalidades, Filmes/TV/Música e Vale Tudo).'
            )}
          </p>
        </div>

        <div className="flex flex-col items-stretch sm:items-end gap-2 shrink-0">
          {!alreadySubmitted ? (
            <button
              type="button"
              onClick={handleConfirm}
              disabled={selectedIds.length !== requiredKeepCount || submitting}
              className="btn-emerald px-6 py-3.5 text-sm sm:text-base"
            >
              <Check className="w-5 h-5" />
              Pronto! ({selectedIds.length}/{requiredKeepCount})
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-sm">
              <Check className="w-4 h-4" />
              Cartas enviadas! Aguardando os outros...
            </div>
          )}

          {isHost && allReady && (
            <button
              type="button"
              onClick={() => finalizeDraftAndStartRound1(code, room)}
              className="btn-primary text-xs py-2"
            >
              <Play className="w-3.5 h-3.5" />
              Iniciar Rodada 1
            </button>
          )}
        </div>
      </div>

      {/* Players Ready Status */}
      <div className="surface-card p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          {turnOrder.map((uid) => {
            const p = players[uid];
            const ready = Boolean(draftStatus?.[uid]);
            if (!p) return null;
            return (
              <div
                key={uid}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl border text-xs font-bold transition-all ${
                  ready
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                }`}
              >
                <AvatarBadge icon={p.avatarIcon} color={p.avatarColor} size="xs" online={p.online} />
                <span>{p.name}</span>
                {ready ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Clock className="w-3.5 h-3.5 opacity-60" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Selectable Private Cards Grid */}
      {!alreadySubmitted && (
        <div className="space-y-3 pb-20 sm:pb-0">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3.5">
            {hand.map((card) => {
              const key = card._uid || card.id;
              const isSelected = selectedIds.includes(key);
              const disabled = !isSelected && selectedIds.length >= requiredKeepCount;

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleCard(key)}
                  disabled={disabled}
                  className={`text-left rounded-2xl sm:rounded-3xl p-2.5 sm:p-4 border-2 transition-all relative flex flex-col justify-between gap-2 sm:gap-3 ${
                    isSelected
                      ? 'border-[#10B981] bg-emerald-50/70 dark:bg-emerald-500/10 shadow-lg shadow-emerald-500/15 scale-[1.01]'
                      : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#14141C] hover:border-[#7C3AED]/60'
                  } ${disabled ? 'opacity-45 cursor-not-allowed' : ''}`}
                >
                  {/* Selection Indicator */}
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      {card.id}
                    </span>
                    <div
                      className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center border-2 transition-colors shrink-0 ${
                        isSelected
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'border-slate-300 dark:border-white/20'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
                    </div>
                  </div>

                  {isTeams ? (
                    <div className="space-y-1 sm:space-y-2">
                      <span className={`inline-block text-[9px] sm:text-[10px] font-extrabold uppercase px-1.5 sm:px-2 py-0.5 rounded-full ${activeCategory.badgeClass}`}>
                        {card[activeCategory.subtypeField]}
                      </span>
                      <p className="font-display font-bold text-sm sm:text-lg text-slate-900 dark:text-white leading-tight sm:leading-snug">
                        {card[activeCategory.field]}
                      </p>
                      <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 leading-tight">
                        Proibida: <strong className="text-rose-600 dark:text-rose-400">{card.palavra_chave}</strong>
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1 text-[10px] sm:text-xs">
                      <p className="font-bold text-emerald-700 dark:text-emerald-300 leading-tight">
                        👤 {card.personalidade}
                      </p>
                      <p className="font-bold text-purple-700 dark:text-[#E9D5FF] leading-tight">
                        🎬 {card.filmes_tv_musica}
                      </p>
                      <p className="font-bold text-violet-800 dark:text-violet-300 leading-tight">
                        ✨ {card.vale_tudo}
                      </p>
                      <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                        Proibida: <strong className="text-rose-500">{card.palavra_chave}</strong>
                      </p>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Sticky bottom confirmation bar (mobile thumb-friendly) */}
          <div className="sticky bottom-2 z-30 sm:hidden rounded-2xl bg-white/95 dark:bg-[#14141C]/95 backdrop-blur-md border border-slate-200 dark:border-white/15 px-3.5 py-2.5 shadow-2xl flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
              Selecionadas: <strong>{selectedIds.length}/{requiredKeepCount}</strong>
            </span>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={selectedIds.length !== requiredKeepCount || submitting}
              className="btn-emerald px-4 py-2 text-xs"
            >
              <Check className="w-4 h-4" />
              Pronto! ({selectedIds.length}/{requiredKeepCount})
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
