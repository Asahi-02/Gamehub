import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  Play,
  Check,
  SkipForward,
  AlertOctagon,
  Pause,
  FastForward,
  Flag,
  Layers,
  ShieldAlert,
  Sparkles,
  WifiOff,
  X,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  ArrowRight,
  Eye,
  UserPlus,
  CheckCircle2,
} from 'lucide-react';
import AvatarBadge from './AvatarBadge';
import CardDisplay from './CardDisplay';
import TimerRing from './TimerRing';
import {
  CATEGORIES,
  GAME_MODES,
  PHASES,
  REACTION_EMOJIS,
  ROUND_RULES,
} from '../utils/constants';
import {
  computeFfaTotals,
  computeTeamTotals,
  getActivePlayersList,
  getNextPlayerInOrder,
} from '../utils/gameHelpers';
import {
  confirmTurnReview,
  forceEndMatch,
  getEffectiveTurnDuration,
  handleCardCorrect,
  handleCardPass,
  handleTurnTimeUp,
  requestSpectatorJoinNextRound,
  sendReaction,
  skipAbsentPlayer,
  startActiveTurn,
  togglePauseTurn,
  undoLastCardAction,
  updateTurnReviewItem,
} from '../services/roomService';
import { sound } from '../utils/sound';

const LARGE_CARD_KEY = 'guesswho_large_card';

export default function GameScreen({
  room,
  user,
  isHost,
  isActivePlayer,
  secretState,
  serverOffset,
}) {
  const [busy, setBusy] = useState(false);
  const [pickingFfaGuesser, setPickingFfaGuesser] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [actionError, setActionError] = useState('');
  const [largeCard, setLargeCard] = useState(
    () => localStorage.getItem(LARGE_CARD_KEY) === 'true'
  );
  const [floatingReactions, setFloatingReactions] = useState([]);
  const lastReactionIdRef = useRef(null);

  const { meta, settings, players, teams, game, turn, scores, latestReaction } = room;
  const code = meta.code;
  const isTeams = settings?.mode !== GAME_MODES.FFA;
  const phase = game?.phase || PHASES.RODADA_1;
  const rule = ROUND_RULES[phase] || ROUND_RULES[PHASES.RODADA_1];

  const myPlayer = players?.[user?.uid];
  const isSpectatorRole = myPlayer?.role === 'spectator';

  const activeCategoryId = isTeams
    ? settings?.category || 'PERSONALIDADES'
    : rule.category || 'PERSONALIDADES';
  const activeCategory = CATEGORIES[activeCategoryId] || CATEGORIES.PERSONALIDADES;

  const activePlayer = players?.[turn?.activePlayerId];
  const activeTeam = isTeams && activePlayer?.teamId ? teams?.[activePlayer.teamId] : null;
  const currentCard = isActivePlayer ? secretState?.currentCard : null;
  const turnHistory = isActivePlayer ? secretState?.turnHistory || [] : [];

  const effectiveDurationSec =
    turn?.effectiveDurationSec ||
    getEffectiveTurnDuration(settings, teams, players, turn?.activePlayerId);
  const baseDurationSec = settings?.turnDuration || 30;
  const hasBonusTime = effectiveDurationSec > baseDurationSec;

  const maxPasses = settings?.maxPassesPerTurn || 0;
  const passesUsed = turn?.turnPassedCount || 0;
  const passesLeft = maxPasses > 0 ? Math.max(0, maxPasses - passesUsed) : null;
  const canPassNow = rule.canPass && (passesLeft === null || passesLeft > 0);

  const standings = isTeams
    ? computeTeamTotals(teams, scores)
    : computeFfaTotals(players, scores);

  const otherActivePlayers = getActivePlayersList(players).filter(
    (p) => p.id !== turn?.activePlayerId
  );

  const nextPlayer = getNextPlayerInOrder(game, players, isTeams);
  const nextPlayerTeam = isTeams && nextPlayer?.teamId ? teams?.[nextPlayer.teamId] : null;

  // Floating emoji reactions listener
  useEffect(() => {
    if (!latestReaction?.id || latestReaction.id === lastReactionIdRef.current) return;
    if (Date.now() - (latestReaction.timestamp || 0) > 5000) return;
    lastReactionIdRef.current = latestReaction.id;

    const item = {
      ...latestReaction,
      rightOffset: 10 + Math.floor(Math.random() * 24),
    };
    setFloatingReactions((prev) => [...prev.slice(-6), item]);

    const timer = setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== item.id));
    }, 2500);
    return () => clearTimeout(timer);
  }, [latestReaction]);

  const toggleLargeCard = () => {
    setLargeCard((prev) => {
      const next = !prev;
      localStorage.setItem(LARGE_CARD_KEY, String(next));
      return next;
    });
  };

  const onStartTurn = async () => {
    if (busy) return;
    setActionError('');
    setBusy(true);
    try {
      sound.playTick(false);
      await startActiveTurn(code, room, serverOffset);
    } catch (err) {
      setActionError(err.message || 'Erro ao iniciar turno.');
    } finally {
      setBusy(false);
    }
  };

  const onCorrectTeams = async () => {
    if (busy || turn?.status !== 'ACTIVE') return;
    setActionError('');
    setBusy(true);
    try {
      sound.playCorrect();
      await handleCardCorrect(code, room, secretState, null);
    } catch (err) {
      setActionError(err.message || 'Erro ao registrar acerto.');
    } finally {
      setBusy(false);
    }
  };

  const onCorrectFfa = async (guesserUid) => {
    if (busy || turn?.status !== 'ACTIVE') return;
    setActionError('');
    setBusy(true);
    setPickingFfaGuesser(false);
    try {
      sound.playCorrect();
      await handleCardCorrect(code, room, secretState, guesserUid);
    } catch (err) {
      setActionError(err.message || 'Erro ao registrar acerto.');
    } finally {
      setBusy(false);
    }
  };

  const onPass = async () => {
    if (busy || !canPassNow || turn?.status !== 'ACTIVE') return;
    setActionError('');
    setBusy(true);
    setPickingFfaGuesser(false);
    try {
      sound.playPass();
      await handleCardPass(code, room, secretState, false);
    } catch (err) {
      setActionError(err.message || 'Erro ao passar carta.');
    } finally {
      setBusy(false);
    }
  };

  const onFoul = async () => {
    if (busy || turn?.status !== 'ACTIVE') return;
    setActionError('');
    setBusy(true);
    setPickingFfaGuesser(false);
    try {
      sound.playFoul();
      await handleCardPass(code, room, secretState, true);
    } catch (err) {
      setActionError(err.message || 'Erro ao registrar falta.');
    } finally {
      setBusy(false);
    }
  };

  const onUndo = async () => {
    if (busy || turn?.status !== 'ACTIVE' || turnHistory.length === 0) return;
    setActionError('');
    setBusy(true);
    setPickingFfaGuesser(false);
    try {
      sound.playTick(false);
      await undoLastCardAction(code, room, secretState);
    } catch (err) {
      setActionError(err.message || 'Erro ao desfazer ação.');
    } finally {
      setBusy(false);
    }
  };

  const onTimeUp = useCallback(async () => {
    setPickingFfaGuesser(false);
    try {
      await handleTurnTimeUp(code, room, secretState);
    } catch (err) {
      setActionError(err.message || 'Erro ao encerrar turno.');
    }
  }, [code, room, secretState]);

  const onConfirmReview = async () => {
    if (busy) return;
    setActionError('');
    setBusy(true);
    try {
      await confirmTurnReview(code, room, secretState);
    } catch (err) {
      setActionError(err.message || 'Erro ao finalizar revisão.');
    } finally {
      setBusy(false);
    }
  };

  // PC keyboard shortcuts during active turn
  useEffect(() => {
    if (!isActivePlayer || turn?.status !== 'ACTIVE' || pickingFfaGuesser || confirmEnd) {
      return undefined;
    }
    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (busy) return;
        if (isTeams) {
          onCorrectTeams();
        } else {
          setPickingFfaGuesser(true);
        }
      } else if (e.key === 'ArrowRight' && canPassNow) {
        e.preventDefault();
        if (!busy) onPass();
      } else if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        togglePauseTurn(code, room, serverOffset).catch(() => {});
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const isWaiting = !turn || turn.status === 'WAITING';
  const isPaused = turn?.status === 'PAUSED';
  const isReview = turn?.status === 'REVIEW';
  const canPause =
    (isActivePlayer || isHost) && (turn?.status === 'ACTIVE' || turn?.status === 'PAUSED');

  return (
    <div className="max-w-5xl mx-auto px-4 py-4 sm:py-6 space-y-4 relative">
      {/* Floating Emoji Reactions Overlay */}
      <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
        {floatingReactions.map((r) => (
          <div
            key={r.id}
            className="animate-float-reaction absolute bottom-20 flex flex-col items-center"
            style={{ right: `${r.rightOffset}%` }}
          >
            <span className="text-4xl drop-shadow-md">{r.emoji}</span>
            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-black/60 text-white backdrop-blur-sm">
              {r.senderName}
            </span>
          </div>
        ))}
      </div>

      {/* Late Spectator Banner */}
      {isSpectatorRole && (
        <div className="rounded-2xl border-2 border-[#C084FC]/50 bg-[#E9D5FF]/50 dark:bg-[#6D28D9]/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#5B21B6] dark:text-[#E9D5FF]">
            <Eye className="w-4 h-4 shrink-0" />
            <span>
              Você entrou como <strong>Espectador</strong>. Assista e envie reações!
            </span>
          </div>
          {myPlayer?.pendingJoin ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 px-3 py-1.5 rounded-xl">
              <CheckCircle2 className="w-4 h-4" />
              Confirmado para a próxima rodada!
            </span>
          ) : (
            <button
              type="button"
              onClick={async () => {
                try {
                  await requestSpectatorJoinNextRound(code, user.uid, teams, players);
                } catch (err) {
                  setActionError(err.message);
                }
              }}
              className="btn-emerald text-xs py-2 px-3.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Entrar na próxima rodada
            </button>
          )}
        </div>
      )}

      {/* Round Header Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-[#6D28D9] text-white shadow-sm">
            <Sparkles className="w-3.5 h-3.5" />
            {rule.badge}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold ${activeCategory.badgeClass}`}
          >
            {activeCategory.shortLabel}
          </span>
          {!isTeams && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-extrabold bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200">
              Turno {(game?.ffaTurnsCompletedInRound || 0) + 1} de {(game?.turnOrder || []).length}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canPause && (
            <button
              type="button"
              onClick={() => togglePauseTurn(code, turn, serverOffset)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold transition-all shadow-sm ${
                isPaused
                  ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                  : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/40'
              }`}
            >
              {isPaused ? (
                <Play className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Pause className="w-3.5 h-3.5" />
              )}
              {isPaused ? 'Retomar' : 'Pausar'}
            </button>
          )}

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-[#14141C] border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-600 dark:text-slate-300">
            <Layers className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#C084FC]" />
            <span>
              Mão: <strong>{game?.activeHandCount ?? game?.remainingCount ?? 0}</strong>
              {isTeams && (
                <>
                  {' '}• Rodada: <strong>{game?.remainingCount ?? 0}</strong>
                </>
              )}
            </span>
          </div>
        </div>
      </div>

      {actionError && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 px-4 py-2.5 text-xs sm:text-sm font-bold text-rose-700 dark:text-rose-300 text-center">
          {actionError}
        </div>
      )}

      {game?.lastEvent?.message && (
        <div className="rounded-2xl bg-[#E9D5FF]/60 dark:bg-[#6D28D9]/20 border border-[#C084FC]/40 px-4 py-2.5 text-xs sm:text-sm font-bold text-[#5B21B6] dark:text-[#E9D5FF] text-center">
          {game.lastEvent.message}
        </div>
      )}

      {/* ==================== TURN REVIEW SCREEN ==================== */}
      {isReview ? (
        <div className="max-w-2xl mx-auto surface-card p-5 sm:p-7 space-y-5 animate-card-enter">
          <div className="text-center space-y-1">
            <span className="inline-block text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              Revisão do Turno
            </span>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
              {isActivePlayer
                ? 'Revise suas cartas deste turno'
                : `${activePlayer?.name || 'Jogador'} está revisando o turno`}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {isActivePlayer
                ? 'Clicou em algo sem querer? Ajuste qualquer carta abaixo antes de passar a vez!'
                : 'Cartas passadas ficam ocultas para evitar spoilers.'}
            </p>
          </div>

          {isActivePlayer ? (
            <div className="space-y-2.5">
              {turnHistory.map((item, idx) => {
                const title = item.card?.[activeCategory.field] || 'Carta';
                return (
                  <div
                    key={`${item.card?.id || idx}-${idx}`}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10"
                  >
                    <div className="min-w-0">
                      <p className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                        {title}
                      </p>
                      {item.guesserUid && players?.[item.guesserUid] && (
                        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                          Acertado por: {players[item.guesserUid].name}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {[
                        { key: 'guessed', label: 'Acertou (+1)', activeCls: 'bg-emerald-500 text-white border-emerald-500' },
                        { key: 'passed', label: 'Passou (0)', activeCls: 'bg-[#7C3AED] text-white border-[#7C3AED]' },
                        { key: 'foul', label: 'Falta (-1)', activeCls: 'bg-rose-500 text-white border-rose-500' },
                      ].map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() =>
                            updateTurnReviewItem(code, room, secretState, idx, opt.key)
                          }
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold border transition-all ${
                            item.outcome === opt.key
                              ? opt.activeCls
                              : 'bg-white dark:bg-[#14141C] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                disabled={busy}
                onClick={onConfirmReview}
                className="btn-emerald w-full py-4 text-base mt-2"
              >
                <Check className="w-5 h-5" />
                {busy ? 'Avançando...' : 'Confirmar e Passar a Vez'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-2">
                {(turn?.publicHistory || []).map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 text-sm"
                  >
                    <span className="font-bold text-slate-900 dark:text-white">
                      {item.label}
                    </span>
                    <span
                      className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full ${
                        item.outcome === 'guessed'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : item.outcome === 'foul'
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          : 'bg-purple-500/15 text-purple-700 dark:text-[#E9D5FF]'
                      }`}
                    >
                      {item.outcome === 'guessed'
                        ? 'Acertou (+1)'
                        : item.outcome === 'foul'
                        ? 'Falta (-1)'
                        : 'Passou'}
                    </span>
                  </div>
                ))}
              </div>

              {nextPlayer && (
                <div className="rounded-2xl bg-[#E9D5FF]/40 dark:bg-[#6D28D9]/20 p-3 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-[#5B21B6] dark:text-[#E9D5FF]">
                  <ArrowRight className="w-4 h-4" />
                  <span>Próximo a jogar:</span>
                  <AvatarBadge icon={nextPlayer.avatarIcon} color={nextPlayer.avatarColor} size="xs" />
                  <span>{nextPlayer.name}</span>
                </div>
              )}

              {isHost && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onConfirmReview}
                  className="btn-ghost w-full text-xs"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  Host: Avançar sem aguardar revisão
                </button>
              )}
            </div>
          )}
        </div>
      ) : isActivePlayer ? (
        /* ==================== ACTIVE PLAYER VIEW ==================== */
        <div className="space-y-4">
          {isWaiting ? (
            <div className="surface-card p-6 sm:p-10 text-center space-y-6 max-w-xl mx-auto">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold uppercase tracking-wider">
                Sua vez de dar dicas!
              </div>

              <div className="space-y-2">
                <h2 className="font-display font-bold text-3xl sm:text-4xl text-slate-900 dark:text-white">
                  {rule.title}
                </h2>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
                  {rule.summary}
                </p>
                {hasBonusTime && (
                  <p className="inline-block text-xs font-extrabold px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    ⚖️ Bônus de equilíbrio: +{effectiveDurationSec - baseDurationSec}s extras neste turno!
                  </p>
                )}
              </div>

              <ul className="text-left text-xs sm:text-sm space-y-2 bg-slate-50 dark:bg-white/5 rounded-2xl p-4 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300">
                {rule.bullets.map((b, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-emerald-500 font-bold">•</span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={onStartTurn}
                disabled={busy}
                className="btn-emerald w-full py-5 text-lg sm:text-xl rounded-3xl shadow-xl shadow-emerald-600/30"
              >
                <Play className="w-6 h-6 fill-current" />
                {busy ? 'Abrindo carta...' : `Estou pronto! Começar ${effectiveDurationSec}s`}
              </button>
            </div>
          ) : (
            <div className="max-w-lg mx-auto space-y-3.5">
              {/* Top Timer + Accessibility Zoom + Undo */}
              <div className="surface-card p-3.5 flex items-center justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 truncate">
                    Seu Turno • {rule.shortTitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={toggleLargeCard}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                        largeCard
                          ? 'bg-[#7C3AED] text-white'
                          : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                      }`}
                      title="Aumentar tamanho do texto da carta"
                    >
                      {largeCard ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                      {largeCard ? 'Fonte Normal' : 'Fonte Grande'}
                    </button>

                    {turnHistory.length > 0 && (
                      <button
                        type="button"
                        disabled={busy || isPaused}
                        onClick={onUndo}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 transition-colors disabled:opacity-40"
                        title="Desfazer último clique"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Desfazer
                      </button>
                    )}
                  </div>
                </div>

                <TimerRing
                  turnEndTime={turn?.turnEndTime}
                  durationSec={effectiveDurationSec}
                  status={turn?.status}
                  pausedRemainingMs={turn?.pausedRemainingMs}
                  serverOffset={serverOffset}
                  onTimeUp={onTimeUp}
                  isController={true}
                  size="sm"
                />
              </div>

              {isPaused && (
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-400/50 p-3 text-center text-sm font-bold text-amber-800 dark:text-amber-200">
                  Turno pausado. Clique em &ldquo;Retomar&rdquo; no topo quando estiver pronto.
                </div>
              )}

              {/* The Card */}
              <CardDisplay
                card={currentCard}
                activeCategoryId={activeCategoryId}
                largeText={largeCard}
              />

              {/* FFA Guesser Picker Overlay */}
              {!isTeams && pickingFfaGuesser ? (
                <div className="surface-card p-4 space-y-3 border-2 border-emerald-500 animate-card-enter">
                  <div className="flex items-center justify-between">
                    <h4 className="font-display font-bold text-base text-slate-900 dark:text-white">
                      Quem acertou? (+1 pt para vocês dois!)
                    </h4>
                    <button
                      type="button"
                      onClick={() => setPickingFfaGuesser(false)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {otherActivePlayers.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        disabled={busy}
                        onClick={() => onCorrectFfa(p.id)}
                        className="flex items-center gap-2 p-3 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/20 border-2 border-emerald-500/40 text-left transition-all active:scale-95"
                      >
                        <AvatarBadge icon={p.avatarIcon} color={p.avatarColor} size="xs" />
                        <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                          {p.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    disabled={busy || isPaused}
                    onClick={isTeams ? onCorrectTeams : () => setPickingFfaGuesser(true)}
                    className="btn-emerald w-full py-5 text-xl rounded-3xl shadow-xl shadow-emerald-600/30"
                  >
                    <Check className="w-7 h-7 stroke-[3]" />
                    Acertou!
                  </button>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={busy || isPaused || !canPassNow}
                      onClick={onPass}
                      className="btn-lilac py-4 text-sm sm:text-base rounded-2xl flex-col gap-0.5"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <SkipForward className="w-5 h-5" />
                        Passar / Erro
                      </span>
                      {passesLeft !== null && (
                        <span className="text-[10px] font-semibold opacity-80">
                          {passesLeft > 0 ? `Restam ${passesLeft}` : 'Limite atingido'}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={busy || isPaused}
                      onClick={onFoul}
                      className="inline-flex flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#6D28D9]/15 hover:bg-[#6D28D9]/25 dark:bg-[#6D28D9]/30 dark:hover:bg-[#6D28D9]/45 text-[#5B21B6] dark:text-[#E9D5FF] border border-[#7C3AED]/40 font-bold py-4 text-sm sm:text-base transition-all active:scale-[0.98] disabled:opacity-50"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <AlertOctagon className="w-5 h-5 text-rose-500" />
                        Falta
                      </span>
                      <span className="text-[10px] font-semibold opacity-80">
                        -1 pt • Passa a carta
                      </span>
                    </button>
                  </div>
                  <p className="hidden sm:block text-[11px] text-slate-400 text-center">
                    Atalhos PC: Espaço Acertou · → Passar · P Pausar
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* ==================== SPECTATOR VIEW (NO CARD SPOILERS) ==================== */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 surface-card p-6 sm:p-8 flex flex-col items-center text-center justify-between gap-5">
            <div className="space-y-3">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                Dando as pistas agora
              </span>

              {activePlayer && (
                <div className="flex flex-col items-center gap-2">
                  <AvatarBadge
                    icon={activePlayer.avatarIcon}
                    color={activePlayer.avatarColor}
                    size="xl"
                    online={activePlayer.online}
                    ring={turn?.status === 'ACTIVE'}
                  />
                  <div>
                    <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
                      {activePlayer.name}
                    </h2>
                    {activeTeam && (
                      <span
                        className="inline-flex items-center gap-1.5 mt-1 px-3 py-0.5 rounded-full text-xs font-extrabold text-white"
                        style={{ backgroundColor: activeTeam.color }}
                      >
                        {activeTeam.name}
                      </span>
                    )}
                  </div>
                  {activePlayer.online === false && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-500 bg-rose-500/10 px-3 py-1 rounded-full">
                      <WifiOff className="w-3.5 h-3.5" />
                      Jogador desconectado (aguardando ou Host pode pular)
                    </span>
                  )}
                </div>
              )}
            </div>

            <TimerRing
              turnEndTime={turn?.turnEndTime}
              durationSec={effectiveDurationSec}
              status={turn?.status}
              pausedRemainingMs={turn?.pausedRemainingMs}
              serverOffset={serverOffset}
              size="lg"
            />

            {/* Quick Emoji Reactions Bar */}
            <div className="flex items-center justify-center gap-2">
              {REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => sendReaction(code, emoji, myPlayer?.name || 'Jogador')}
                  className="w-11 h-11 rounded-2xl bg-slate-100 hover:bg-[#E9D5FF]/70 dark:bg-white/5 dark:hover:bg-[#7C3AED]/30 text-2xl flex items-center justify-center transition-transform active:scale-90 hover:scale-110"
                  title={`Enviar reação ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>

            <div className="w-full max-w-md space-y-2">
              {isWaiting ? (
                <p className="text-sm font-bold text-[#7C3AED] dark:text-[#C084FC]">
                  Aguardando {activePlayer?.name || 'o jogador'} clicar em &ldquo;Estou pronto!&rdquo;...
                </p>
              ) : isPaused ? (
                <p className="text-sm font-bold text-amber-600 dark:text-amber-400">
                  Turno pausado.
                </p>
              ) : (
                <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                  Valendo! Acertos neste turno: {turn?.turnGuessedCount || 0}
                </p>
              )}

              {/* Next-up Indicator */}
              {nextPlayer && (
                <div className="rounded-2xl bg-[#E9D5FF]/40 dark:bg-[#6D28D9]/20 border border-[#C084FC]/30 px-3.5 py-2 flex items-center justify-center gap-2 text-xs font-bold text-[#5B21B6] dark:text-[#E9D5FF]">
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  <span>Próximo na fila:</span>
                  <AvatarBadge icon={nextPlayer.avatarIcon} color={nextPlayer.avatarColor} size="xs" />
                  <span>{nextPlayer.name}</span>
                  {nextPlayerTeam && (
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] text-white"
                      style={{ backgroundColor: nextPlayerTeam.color }}
                    >
                      {nextPlayerTeam.name}
                    </span>
                  )}
                </div>
              )}

              {/* Visual Round Rule Summary */}
              <div className="rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 p-3.5 text-left space-y-1">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#7C3AED] dark:text-[#C084FC] flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  {rule.title}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">{rule.summary}</p>
              </div>
            </div>
          </div>

          {/* Right Column: Live Scoreboard */}
          <div className="lg:col-span-5 surface-card p-5 space-y-4">
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Placar ao Vivo
            </h3>
            <div className="space-y-2.5">
              {standings.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC] text-xs font-extrabold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    {isTeams ? (
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                    ) : (
                      <AvatarBadge
                        icon={item.avatarIcon}
                        color={item.avatarColor}
                        size="xs"
                        online={item.online}
                      />
                    )}
                    <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                      {item.name}
                    </span>
                  </div>
                  <span className="font-display font-bold text-xl text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                    {item.total}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== DISCRETE HOST CONTROLS ==================== */}
      {isHost && (
        <div className="surface-card p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-extrabold uppercase tracking-wider text-slate-400 px-2">
            Controles do Host
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => skipAbsentPlayer(code, room)}
              className="btn-ghost text-xs py-1.5 px-3"
            >
              <FastForward className="w-3.5 h-3.5" />
              Pular Jogador
            </button>

            {!confirmEnd ? (
              <button
                type="button"
                onClick={() => setConfirmEnd(true)}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-bold bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-100"
              >
                <Flag className="w-3.5 h-3.5" />
                Encerrar Partida
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmEnd(false);
                    forceEndMatch(code, room);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-bold"
                >
                  Confirmar Fim
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmEnd(false)}
                  className="px-2 py-1.5 rounded-xl bg-slate-200 dark:bg-white/10 font-bold"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
