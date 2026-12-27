import React, { useEffect, useRef, useState } from 'react';
import {
  Dices,
  Sun,
  Moon,
  Volume2,
  VolumeX,
  Home,
  ArrowLeftRight,
  Check,
  SkipForward,
  Skull,
  KeyRound,
  Flag,
  Plus,
  LogIn,
  Loader2,
  Gavel,
  Layers,
  BookOpen,
  Smartphone,
  Clock,
  Eye,
  Sparkles,
} from 'lucide-react';
import {
  applyPreferences,
  applyTheme,
  ConnectionStatusBanner,
  ensureAnonymousAuth,
  getSavedPreferences,
  getSavedProfile,
  getSavedTheme,
  getUrlRoomParams,
  isFirebaseConfigured,
  returnToHubLobby,
  saveProfile,
  toggleSavedTheme,
  useTurnNotification,
  type PlayerProfile,
  type ThemeMode,
} from '@hub/game-sdk';
import type { MonopolyRoomState } from './types';
import {
  attachMonopolyPresence,
  buildHouseAction,
  buyPendingPropertyAction,
  checkMonopolyTimersAction,
  createOrJoinMonopolyRoom,
  declareBankruptcyAction,
  declinePendingPropertyAction,
  endTurnAction,
  finishMatchNowAction,
  maybeMigrateMonopolyHost,
  payJailBailAction,
  resetMonopolyToLobbyAction,
  rollDiceAction,
  sellHouseAction,
  settlePendingDebtAction,
  subscribeMonopolyRoom,
  toggleMortgageAction,
  useJailCardAction,
} from './services/monopolyService';
import { calculateNetWorth } from './utils/boardValidator';
import { monopolySound } from './utils/sound';
import MonopolyLobby from './components/MonopolyLobby';
import MonopolyBoard2D from './components/MonopolyBoard2D';
import PropertyModal from './components/PropertyModal';
import TitleDeedCard from './components/TitleDeedCard';
import CardAcquisitionToast from './components/CardAcquisitionToast';
import PlayerDeckDrawer from './components/PlayerDeckDrawer';
import AuctionPanel from './components/AuctionPanel';
import TradeModal from './components/TradeModal';
import PodiumModal from './components/PodiumModal';
import QuickGuideModal from './components/QuickGuideModal';
import LocalMonopolyMode from './components/LocalMonopolyMode';

function formatCountdown(targetMs: number | null | undefined): string | null {
  if (!targetMs) return null;
  const diff = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
  const m = Math.floor(diff / 60);
  const s = diff % 60;
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`;
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getSavedTheme);
  const [muted, setMuted] = useState(monopolySound.isMuted());
  const [uid, setUid] = useState<string | null>(null);
  const [profile, setProfile] = useState<PlayerProfile>(getSavedProfile);

  const [localMode, setLocalMode] = useState(false);
  const [roomCode, setRoomCode] = useState('');
  const [joinInput, setJoinInput] = useState(() => getUrlRoomParams().roomCode);
  const [state, setState] = useState<MonopolyRoomState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [selectedSpace, setSelectedSpace] = useState<number | null>(null);
  const [deckOwnerUid, setDeckOwnerUid] = useState<string | null>(null);
  const [showTrade, setShowTrade] = useState(false);
  const [tradeTarget, setTradeTarget] = useState<string | undefined>(undefined);
  const [tradeReqSpace, setTradeReqSpace] = useState<number | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  // Floating money deltas per player
  const prevMoneyRef = useRef<Record<string, number>>({});
  const [moneyDeltas, setMoneyDeltas] = useState<Record<string, { id: string; amount: number }>>({});
  const [, forceTick] = useState(0);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    applyPreferences(getSavedPreferences());
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    ensureAnonymousAuth()
      .then((u) => setUid(u.uid))
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    const { roomCode: hubCode, fromHub } = getUrlRoomParams();
    if (!fromHub || !hubCode || !uid || roomCode || localMode) return;
    const saved = getSavedProfile();
    if (!saved.name.trim()) return;
    createOrJoinMonopolyRoom(hubCode, uid, saved)
      .then((c) => setRoomCode(c))
      .catch((err) => setError(err.message));
  }, [uid, roomCode, localMode]);

  useEffect(() => {
    if (!roomCode || !uid) return undefined;
    const unsub = subscribeMonopolyRoom(roomCode, (next) => {
      setState(next);
      maybeMigrateMonopolyHost(next, uid);
    });
    const unsubPres = attachMonopolyPresence(roomCode, uid);
    return () => {
      unsub();
      unsubPres();
    };
  }, [roomCode, uid]);

  // Countdown tick & automatic timer enforcement
  useEffect(() => {
    if (!state || state.phase !== 'PLAYING' || !roomCode || !uid) return undefined;
    const id = setInterval(() => {
      forceTick((t) => t + 1);
      if (
        (state.meta.endsAt && Date.now() >= state.meta.endsAt) ||
        (state.turnEndsAt && Date.now() >= state.turnEndsAt)
      ) {
        checkMonopolyTimersAction(roomCode, uid).catch(() => {});
      }
    }, 1000);
    return () => clearInterval(id);
  }, [state?.phase, state?.meta?.endsAt, state?.turnEndsAt, roomCode, uid]);

  // Detect money changes for floating delta popups
  useEffect(() => {
    if (!state?.players) return;
    const prev = prevMoneyRef.current;
    const newDeltas: Record<string, { id: string; amount: number }> = {};

    Object.values(state.players).forEach((p) => {
      if (prev[p.id] !== undefined && prev[p.id] !== p.money) {
        newDeltas[p.id] = { id: `${Date.now()}_${p.id}`, amount: p.money - prev[p.id] };
      }
      prev[p.id] = p.money;
    });

    if (Object.keys(newDeltas).length > 0) {
      setMoneyDeltas((curr) => ({ ...curr, ...newDeltas }));
      const timer = setTimeout(() => {
        setMoneyDeltas((curr) => {
          const next = { ...curr };
          Object.entries(newDeltas).forEach(([k, v]) => {
            if (next[k]?.id === v.id) delete next[k];
          });
          return next;
        });
      }, 1700);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [state?.players]);

  const isHost = Boolean(uid && state?.meta?.hostId === uid);
  const currentTurnUid = state?.turnOrder?.[state.turnIndex];
  const isMyTurn = Boolean(uid && state?.phase === 'PLAYING' && currentTurnUid === uid);
  const me = uid && state ? state.players[uid] : null;
  const isSpectator = Boolean(state && state.phase !== 'LOBBY' && uid && !state.players[uid]);
  const sym = state?.boardConfig?.currencySymbol || 'R$';

  useTurnNotification(isMyTurn && !localMode, 'Sua vez no Empório Magnata');

  // PC keyboard shortcuts (Space = Roll/End Turn, Esc = close modals)
  useEffect(() => {
    if (localMode) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSpace(null);
        setDeckOwnerUid(null);
        setShowTrade(false);
        setShowGuide(false);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.code !== 'Space') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      const anyModalOpen = Boolean(selectedSpace !== null || deckOwnerUid || showTrade || showGuide);
      if (anyModalOpen || !state || state.phase !== 'PLAYING' || !isMyTurn || !me || me.bankrupt) {
        return;
      }
      if (state.pendingDebt || state.subPhase === 'AUCTION') return;
      if (state.subPhase === 'ROLL' && !me.inJail) {
        e.preventDefault();
        monopolySound.dice();
        rollDiceAction(roomCode, uid!);
      } else if (state.subPhase === 'END_TURN') {
        e.preventDefault();
        endTurnAction(roomCode, uid!);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [localMode, selectedSpace, deckOwnerUid, showTrade, showGuide, state, isMyTurn, me, roomCode, uid]);

  const openTradeWith = (spaceIdx?: number, ownerId?: string) => {
    setTradeTarget(ownerId);
    setTradeReqSpace(spaceIdx ?? null);
    setShowTrade(true);
  };

  const handleEnterRoom = async (codeToUse: string | null) => {
    if (!uid) return;
    if (!profile.name.trim()) {
      setError('Digite seu apelido antes de entrar.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const clean = saveProfile(profile);
      setProfile(clean);
      const c = await createOrJoinMonopolyRoom(codeToUse, uid, clean);
      setRoomCode(c);
      window.history.replaceState({}, '', `${window.location.pathname}?room=${c}`);
    } catch (err: unknown) {
      setError((err as Error).message || 'Erro ao entrar na sala.');
    } finally {
      setLoading(false);
    }
  };

  const turnCountdown = state?.phase === 'PLAYING' ? formatCountdown(state.turnEndsAt) : null;
  const matchCountdown = state?.phase === 'PLAYING' ? formatCountdown(state.meta.endsAt) : null;

  // Contextual turn coach explanation
  const getCoachHint = (): string | null => {
    if (!state || state.phase !== 'PLAYING') return null;
    if (isSpectator) return 'Você está assistindo ao vivo como Espectador.';
    if (state.pendingDebt?.debtorId === uid) {
      return `Atenção: levante ${sym} ${state.pendingDebt.amount} vendendo casas ou hipotecando suas escrituras (clique em "Minhas Cartas" ou no tabuleiro).`;
    }
    if (!isMyTurn) {
      const who = state.players[currentTurnUid]?.name || 'jogador';
      return `Aguardando ${who}. Enquanto isso, você pode inspecionar cartas clicando no tabuleiro ou propor uma negociação!`;
    }
    if (state.subPhase === 'ROLL') {
      if (me?.inJail) return 'Você está na Prisão: pague a fiança, use sua carta ou tente tirar dados duplos.';
      if (state.doublesCount > 0) return '🔥 Você tirou dados duplos! Role novamente para jogar mais uma vez.';
      return 'Sua vez! Clique em "Rolar Dados" para avançar pelo tabuleiro.';
    }
    if (state.subPhase === 'DECIDE_BUY' && state.pendingSpaceIndex !== null) {
      const sp = state.boardConfig.spaces[state.pendingSpaceIndex];
      const sameGroupTotal = sp.group
        ? state.boardConfig.spaces.filter((x) => x.group === sp.group).length
        : 0;
      const mySameGroup = sp.group
        ? state.boardConfig.spaces.filter(
            (x) => x.group === sp.group && state.ownership?.[x.index]?.ownerId === uid
          ).length
        : 0;
      if (sameGroupTotal > 0 && mySameGroup + 1 === sameGroupTotal) {
        return `✨ Dica de Ouro: comprando ${sp.name} você completa o MONOPÓLIO desta cor (aluguel 2× e pode construir casas)!`;
      }
      return `Este imóvel está livre! Compre para receber a Carta de Escritura ou envie para leilão.`;
    }
    if (state.subPhase === 'END_TURN') {
      return 'Você já concluiu sua jogada. Aproveite para construir casas, hipotecar ou clique em "Encerrar Turno".';
    }
    return null;
  };

  const myOwnedCount = uid && state
    ? Object.values(state.ownership || {}).filter((o) => o.ownerId === uid).length
    : 0;

  return (
    <div className="min-h-dvh flex flex-col">
      <ConnectionStatusBanner disabled={localMode} />
      {showGuide && <QuickGuideModal onClose={() => setShowGuide(false)} />}

      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#09090B]/85 backdrop-blur-lg">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#10B981] via-[#7C3AED] to-[#C084FC] flex items-center justify-center text-white shadow">
              <Dices className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg leading-tight bg-gradient-to-r from-[#6D28D9] to-[#10B981] dark:from-[#C084FC] dark:to-[#10B981] bg-clip-text text-transparent">
                Empório Magnata
              </h1>
              {roomCode && !localMode && (
                <p className="text-[10px] font-bold text-slate-500 leading-none">
                  Sala {roomCode} {state?.phase === 'PLAYING' && `• Rodada ${state.roundNumber}`}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {matchCountdown && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-violet-500/15 text-[#7C3AED] dark:text-[#C084FC] text-xs font-extrabold tabular-nums">
                <Clock className="w-3.5 h-3.5" /> {matchCountdown}
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="btn-ghost text-xs py-1.5 px-2.5"
              title="Como Jogar"
            >
              <BookOpen className="w-4 h-4" />
              <span className="hidden sm:inline">Regras</span>
            </button>
            <button
              type="button"
              onClick={() => returnToHubLobby(roomCode, isHost)}
              className="btn-ghost text-xs py-1.5 px-2.5"
              title="Voltar ao Heid Gameboard Hub"
            >
              <Home className="w-4 h-4" />
              <span className="hidden sm:inline">Hub</span>
            </button>
            <button
              type="button"
              onClick={() => setMuted(monopolySound.toggleMute())}
              className="p-2 rounded-xl bg-slate-100 dark:bg-white/5"
              aria-label="Som"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setTheme(toggleSavedTheme())}
              className="p-2 rounded-xl bg-slate-100 dark:bg-white/5"
              aria-label="Tema"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-[#6D28D9]" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {localMode ? (
          <LocalMonopolyMode onExit={() => setLocalMode(false)} />
        ) : !roomCode ? (
          <div className="max-w-md mx-auto px-4 py-12 space-y-5">
            <div className="text-center space-y-2">
              <h2 className="font-display font-bold text-4xl">Empório Magnata</h2>
              <p className="text-sm text-slate-500">
                Cartas de Escritura, leilões ao vivo, negociações e modo offline para 2 a 8 jogadores!
              </p>
            </div>
            {error && (
              <div className="rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-500/40 p-3 text-xs font-bold text-rose-600 dark:text-rose-300">
                {error}
              </div>
            )}
            <div className="surface-card p-5 space-y-4">
              <div>
                <label className="text-xs font-extrabold uppercase text-slate-500">Seu Apelido</label>
                <input
                  type="text"
                  maxLength={20}
                  value={profile.name}
                  onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  placeholder="Ex.: Pedro"
                  className="input-field mt-1 font-bold"
                />
              </div>
              <button
                type="button"
                disabled={loading || !uid}
                onClick={() => handleEnterRoom(null)}
                className="btn-primary w-full py-3.5"
              >
                <Plus className="w-5 h-5" /> Criar Sala Online
              </button>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
                  placeholder="CÓDIGO"
                  className="input-field text-center font-extrabold tracking-widest uppercase"
                />
                <button
                  type="button"
                  disabled={loading || !uid || joinInput.length < 4}
                  onClick={() => handleEnterRoom(joinInput)}
                  className="btn-emerald px-5"
                >
                  <LogIn className="w-5 h-5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setLocalMode(true)}
                className="btn-lilac w-full py-3 text-sm"
              >
                <Smartphone className="w-4 h-4" /> Jogar Localmente (1 Aparelho / Offline)
              </button>
            </div>
          </div>
        ) : !state ? (
          <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-[#7C3AED]" />
            <p className="text-sm font-bold">Carregando sala {roomCode}...</p>
          </div>
        ) : state.phase === 'LOBBY' ? (
          <MonopolyLobby state={state} uid={uid!} isHost={isHost} />
        ) : state.phase === 'FINISHED' ? (
          <PodiumModal
            state={state}
            isHost={isHost}
            onPlayAgain={() => resetMonopolyToLobbyAction(roomCode, uid!)}
          />
        ) : (
          /* ==================== ACTIVE GAMEPLAY ==================== */
          <div className="max-w-[1440px] mx-auto px-2.5 sm:px-5 py-2.5 sm:py-3 grid grid-cols-1 xl:grid-cols-12 gap-3 sm:gap-4 items-start pb-24 xl:pb-3">
            <CardAcquisitionToast state={state} />

            {selectedSpace !== null && uid && (
              <PropertyModal
                state={state}
                uid={uid}
                spaceIndex={selectedSpace}
                onClose={() => setSelectedSpace(null)}
                onRequestTrade={(idx, owId) => openTradeWith(idx, owId)}
              />
            )}

            {deckOwnerUid && uid && (
              <PlayerDeckDrawer
                state={state}
                viewerUid={uid}
                initialPlayerId={deckOwnerUid}
                onClose={() => setDeckOwnerUid(null)}
                onBuild={(idx) => buildHouseAction(roomCode, uid, idx)}
                onSell={(idx) => sellHouseAction(roomCode, uid, idx)}
                onToggleMortgage={(idx) => toggleMortgageAction(roomCode, uid, idx)}
                onRequestTrade={(idx, owId) => openTradeWith(idx, owId)}
              />
            )}

            {state.subPhase === 'AUCTION' && uid && <AuctionPanel state={state} uid={uid} />}
            {(showTrade || (state.activeTrade?.toUid === uid && state.activeTrade.status === 'PENDING')) && uid && (
              <TradeModal
                state={state}
                uid={uid}
                initialTargetUid={tradeTarget}
                initialRequestSpaceIndex={tradeReqSpace}
                onClose={() => {
                  setShowTrade(false);
                  setTradeTarget(undefined);
                  setTradeReqSpace(null);
                }}
              />
            )}

            {/* Left/Center: 2D Board */}
            <div className="xl:col-span-8">
              <MonopolyBoard2D state={state} onSelectSpace={setSelectedSpace} />
            </div>

            {/* Right: Turn Coach + Actions + Players (scrolls internally on desktop) */}
            <div className="xl:col-span-4 space-y-3 xl:max-h-[calc(100dvh-5rem)] xl:overflow-y-auto xl:pr-1">
              {isSpectator && (
                <div className="rounded-2xl border-2 border-[#C084FC]/50 bg-[#E9D5FF]/50 dark:bg-[#6D28D9]/20 px-4 py-2.5 flex items-center gap-2 text-xs font-bold text-[#5B21B6] dark:text-[#E9D5FF]">
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>Modo Espectador — assistindo à partida ao vivo.</span>
                </div>
              )}

              {/* Turn Action Panel */}
              <div className="surface-card p-4 space-y-3 border-2 border-[#7C3AED]/40">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase text-slate-400">Vez atual</p>
                    <p className="font-display font-bold text-lg flex items-center gap-1.5">
                      <span>{state.players[currentTurnUid]?.avatarIcon}</span>
                      <span>{state.players[currentTurnUid]?.name}</span>
                      {isMyTurn && <span className="text-emerald-500 text-sm">(Você!)</span>}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {turnCountdown && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-extrabold tabular-nums">
                        <Clock className="w-3.5 h-3.5" /> {turnCountdown}
                      </span>
                    )}
                    {me && !me.bankrupt && (
                      <button
                        type="button"
                        onClick={() => openTradeWith()}
                        className="btn-lilac text-xs py-2 px-3"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" /> Negociar
                      </button>
                    )}
                  </div>
                </div>

                {/* Contextual Explanation Banner */}
                {getCoachHint() && (
                  <div className="rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 px-3 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-start gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#C084FC] shrink-0 mt-0.5" />
                    <span>{getCoachHint()}</span>
                  </div>
                )}

                {/* My Cards Shortcut */}
                {me && (
                  <button
                    type="button"
                    onClick={() => setDeckOwnerUid(uid!)}
                    className="btn-ghost w-full justify-between text-xs py-2.5 border border-slate-200/80 dark:border-white/10"
                  >
                    <span className="inline-flex items-center gap-2 font-bold">
                      <Layers className="w-4 h-4 text-[#7C3AED] dark:text-[#C084FC]" />
                      Minhas Cartas (Escrituras)
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC] font-extrabold">
                      {myOwnedCount}
                    </span>
                  </button>
                )}

                {/* Pending Debt Alert */}
                {state.pendingDebt && state.pendingDebt.debtorId === uid && (
                  <div className="rounded-2xl bg-rose-500/15 border border-rose-500/40 p-3 space-y-2">
                    <p className="text-xs font-extrabold text-rose-600 dark:text-rose-300">
                      Dívida pendente: {sym} {state.pendingDebt.amount} ({state.pendingDebt.reason})
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={(me?.money || 0) < state.pendingDebt.amount}
                        onClick={() => settlePendingDebtAction(roomCode, uid!)}
                        className="btn-emerald flex-1 text-xs py-2"
                      >
                        Pagar Dívida
                      </button>
                      <button
                        type="button"
                        onClick={() => declareBankruptcyAction(roomCode, uid!)}
                        className="btn-ghost text-rose-500 text-xs py-2"
                      >
                        <Skull className="w-3.5 h-3.5" /> Falência
                      </button>
                    </div>
                  </div>
                )}

                {/* My Turn Controls */}
                {isMyTurn && me && !me.bankrupt && (
                  <div className="space-y-2">
                    {state.subPhase === 'ROLL' && (
                      <>
                        {me.inJail && (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={me.money < state.boardConfig.jailBailAmount}
                              onClick={() => payJailBailAction(roomCode, uid!)}
                              className="btn-lilac text-xs py-2"
                            >
                              <KeyRound className="w-3.5 h-3.5" /> Fiança ({sym} {state.boardConfig.jailBailAmount})
                            </button>
                            <button
                              type="button"
                              disabled={me.jailCards <= 0}
                              onClick={() => useJailCardAction(roomCode, uid!)}
                              className="btn-emerald text-xs py-2"
                            >
                              Usar Carta ({me.jailCards})
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            monopolySound.dice();
                            rollDiceAction(roomCode, uid!);
                          }}
                          className="btn-primary w-full py-3.5 text-base"
                        >
                          <Dices className="w-5 h-5" />
                          {me.inJail
                            ? 'Tentar Duplo para Sair'
                            : state.doublesCount > 0
                            ? 'Rolar Novamente (Duplo!)'
                            : 'Rolar Dados'}
                        </button>
                      </>
                    )}

                    {state.subPhase === 'DECIDE_BUY' && state.pendingSpaceIndex !== null && (
                      <div className="space-y-2.5 animate-card-deal">
                        <TitleDeedCard state={state} spaceIndex={state.pendingSpaceIndex} size="md" />
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={me.money < (state.boardConfig.spaces[state.pendingSpaceIndex]?.price || 0)}
                            onClick={() => {
                              monopolySound.buy();
                              buyPendingPropertyAction(roomCode, uid!);
                            }}
                            className="btn-emerald text-sm py-2.5"
                          >
                            <Check className="w-4 h-4" /> Comprar Carta
                          </button>
                          <button
                            type="button"
                            onClick={() => declinePendingPropertyAction(roomCode, uid!)}
                            className="btn-lilac text-sm py-2.5"
                          >
                            <Gavel className="w-4 h-4" />
                            {state.settings.mandatoryAuction ? 'Leiloar' : 'Recusar'}
                          </button>
                        </div>
                      </div>
                    )}

                    {state.subPhase === 'END_TURN' && (
                      <button
                        type="button"
                        onClick={() => endTurnAction(roomCode, uid!)}
                        className="btn-emerald w-full py-3.5 text-base"
                      >
                        <SkipForward className="w-5 h-5" /> Encerrar Turno
                      </button>
                    )}
                    <p className="hidden sm:block text-[11px] text-slate-400 text-center">
                      Atalhos PC: Espaço Rolar/Encerrar · Esc Fechar modais
                    </p>
                  </div>
                )}

                {isHost && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => endTurnAction(roomCode, uid!, true)}
                      className="btn-ghost text-[11px] py-1.5 px-2.5"
                    >
                      Host: Pular Turno
                    </button>
                    <button
                      type="button"
                      onClick={() => finishMatchNowAction(roomCode, uid!)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-500 px-2.5 py-1.5 rounded-xl bg-rose-500/10"
                    >
                      <Flag className="w-3.5 h-3.5" /> Encerrar Partida
                    </button>
                  </div>
                )}
              </div>

              {/* Players Standings, Floating Money Deltas & Mini Deed Chips */}
              <div className="surface-card p-4 space-y-2.5">
                <h3 className="font-display font-bold text-base">
                  Jogadores ({state.turnOrder.length})
                </h3>
                <div className="space-y-2 max-h-[52vh] overflow-y-auto pr-1">
                  {state.turnOrder.map((pid) => {
                    const p = state.players[pid];
                    if (!p) return null;
                    const nw = calculateNetWorth(state, p);
                    const ownedSpaces = Object.entries(state.ownership || {})
                      .filter(([, o]) => o.ownerId === pid)
                      .map(([idx]) => state.boardConfig.spaces[Number(idx)])
                      .filter(Boolean);
                    const isTurn = pid === currentTurnUid;
                    const delta = moneyDeltas[pid];

                    return (
                      <div
                        key={pid}
                        className={`relative p-3 rounded-2xl border-2 transition-all space-y-2 ${
                          isTurn
                            ? 'border-emerald-500 bg-emerald-500/10'
                            : 'border-slate-200/70 dark:border-white/10 bg-slate-50 dark:bg-white/5'
                        } ${p.bankrupt ? 'opacity-45' : ''}`}
                      >
                        {delta && (
                          <span
                            key={delta.id}
                            className={`animate-money-delta pointer-events-none absolute -top-2 right-3 text-xs font-black px-2 py-0.5 rounded-full shadow z-20 ${
                              delta.amount >= 0
                                ? 'bg-emerald-500 text-white'
                                : 'bg-rose-500 text-white'
                            }`}
                          >
                            {delta.amount >= 0 ? `+${sym} ${delta.amount}` : `-${sym} ${Math.abs(delta.amount)}`}
                          </span>
                        )}

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-8 h-8 rounded-xl flex items-center justify-center text-base shrink-0"
                              style={{
                                backgroundColor: `${p.avatarColor}33`,
                                border: `2px solid ${p.avatarColor}`,
                              }}
                            >
                              {p.avatarIcon}
                            </span>
                            <div className="min-w-0">
                              <p className="font-bold text-sm truncate">
                                {p.name}
                                {p.inJail && ' 🔒'}
                                {p.bankrupt && ' 💀'}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {ownedSpaces.length} cartas • Patr.: {sym} {nw}
                              </p>
                            </div>
                          </div>
                          <span className="font-display font-bold text-lg text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                            {sym} {p.money}
                          </span>
                        </div>

                        {/* Mini Property Deed Chips */}
                        {ownedSpaces.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 pt-0.5">
                            {ownedSpaces.map((sp) => {
                              const mortgaged = state.ownership?.[sp.index]?.mortgaged;
                              return (
                                <button
                                  key={sp.index}
                                  type="button"
                                  onClick={() =>
                                    pid === uid ? setDeckOwnerUid(pid) : openTradeWith(sp.index, pid)
                                  }
                                  className={`w-4 h-5 rounded-sm border border-black/15 shadow-sm hover:scale-125 transition-transform ${
                                    mortgaged ? 'opacity-45' : ''
                                  }`}
                                  style={{
                                    backgroundColor:
                                      sp.colorHex || (sp.type === 'STATION' ? '#334155' : '#059669'),
                                  }}
                                  title={`${sp.name}${pid === uid ? ' (ver minhas cartas)' : ' (clique para negociar)'}`}
                                />
                              );
                            })}
                            <button
                              type="button"
                              onClick={() => setDeckOwnerUid(pid)}
                              className="text-[10px] font-bold text-[#7C3AED] dark:text-[#C084FC] hover:underline ml-1"
                            >
                              Ver cartas
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Sticky Thumb-Reachable Turn Dock (Mobile & Tablet < xl) */}
            {me && !me.bankrupt && (
              <div className="fixed bottom-2 inset-x-2.5 z-30 xl:hidden rounded-2xl bg-white/95 dark:bg-[#14141C]/95 backdrop-blur-md border-2 border-[#7C3AED]/45 shadow-2xl px-3 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase text-slate-400 leading-none truncate">
                    {isMyTurn ? 'Sua vez!' : `Vez de ${state.players[currentTurnUid]?.name || '...'}`}
                  </p>
                  <p className="font-display font-bold text-sm text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {sym} {me.money}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setDeckOwnerUid(uid!)}
                    className="btn-ghost text-xs py-2 px-2.5"
                    aria-label="Minhas Cartas"
                  >
                    <Layers className="w-4 h-4 text-[#7C3AED]" />
                    <span className="font-extrabold">{myOwnedCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openTradeWith()}
                    className="btn-ghost text-xs py-2 px-2.5"
                    aria-label="Negociar"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                  </button>

                  {isMyTurn && state.subPhase === 'ROLL' && (
                    <button
                      type="button"
                      onClick={() => {
                        monopolySound.dice();
                        rollDiceAction(roomCode, uid!);
                      }}
                      className="btn-primary text-xs py-2 px-3.5"
                    >
                      <Dices className="w-4 h-4" /> Rolar
                    </button>
                  )}
                  {isMyTurn && state.subPhase === 'DECIDE_BUY' && state.pendingSpaceIndex !== null && (
                    <>
                      <button
                        type="button"
                        disabled={me.money < (state.boardConfig.spaces[state.pendingSpaceIndex]?.price || 0)}
                        onClick={() => {
                          monopolySound.buy();
                          buyPendingPropertyAction(roomCode, uid!);
                        }}
                        className="btn-emerald text-xs py-2 px-3"
                      >
                        <Check className="w-4 h-4" /> Comprar
                      </button>
                      <button
                        type="button"
                        onClick={() => declinePendingPropertyAction(roomCode, uid!)}
                        className="btn-lilac text-xs py-2 px-2.5"
                      >
                        <Gavel className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  {isMyTurn && state.subPhase === 'END_TURN' && (
                    <button
                      type="button"
                      onClick={() => endTurnAction(roomCode, uid!)}
                      className="btn-emerald text-xs py-2 px-3.5"
                    >
                      <SkipForward className="w-4 h-4" /> Passar
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
