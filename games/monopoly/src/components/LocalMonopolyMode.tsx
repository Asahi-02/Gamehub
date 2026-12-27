import React, { useEffect, useRef, useState } from 'react';
import {
  Dices,
  Play,
  Plus,
  Trash2,
  ArrowLeftRight,
  Check,
  SkipForward,
  Skull,
  KeyRound,
  Flag,
  Gavel,
  Layers,
  Palette,
  Upload,
  Download,
  Shield,
  Zap,
  Smartphone,
  BookOpen,
  XCircle,
} from 'lucide-react';
import { HUB_AVATAR_COLORS, HUB_AVATAR_ICONS } from '@hub/game-sdk';
import classicBoard from '../boards/classic-ptbr.json';
import type { BoardConfig, MonopolyRoomState, MonopolySettings, TradeOffer } from '../types';
import {
  applyBuildHouse,
  applyBuyPending,
  applyDeclareBankruptcy,
  applyDeclinePending,
  applyEndTurn,
  applyFinalizeAuction,
  applyFinishByNetWorth,
  applyFoldAuction,
  applyPayJailBail,
  applyPlaceAuctionBid,
  applyProposeTrade,
  applyResetToLobby,
  applyRespondTrade,
  applyRollDice,
  applySellHouse,
  applySettleDebt,
  applyStartMatch,
  applyToggleMortgage,
  applyUseJailCard,
  cloneState,
  createInitialMonopolyState,
  getPresetSettings,
} from '../utils/monopolyEngine';
import { calculateNetWorth, exportBoardAsJson, validateBoardConfig } from '../utils/boardValidator';
import { monopolySound } from '../utils/sound';
import MonopolyBoard2D from './MonopolyBoard2D';
import PropertyModal from './PropertyModal';
import TitleDeedCard from './TitleDeedCard';
import CardAcquisitionToast from './CardAcquisitionToast';
import PlayerDeckDrawer from './PlayerDeckDrawer';
import TradeModal from './TradeModal';
import ThemeEditorModal from './ThemeEditorModal';
import QuickGuideModal from './QuickGuideModal';
import PodiumModal from './PodiumModal';

interface Props {
  onExit: () => void;
}

function buildDefaultLocalState(): MonopolyRoomState {
  const s = createInitialMonopolyState(
    'LOCAL',
    'local_1',
    { name: 'Jogador 1', avatarIcon: HUB_AVATAR_ICONS[0], avatarColor: HUB_AVATAR_COLORS[0] },
    classicBoard as BoardConfig
  );
  s.players['local_2'] = {
    id: 'local_2',
    name: 'Jogador 2',
    avatarIcon: HUB_AVATAR_ICONS[1],
    avatarColor: HUB_AVATAR_COLORS[1],
    money: s.settings.startingMoney,
    position: 0,
    inJail: false,
    jailTurns: 0,
    jailCards: 0,
    bankrupt: false,
    online: true,
    joinedAt: Date.now() + 1,
  };
  s.turnOrder = ['local_1', 'local_2'];
  return s;
}

export default function LocalMonopolyMode({ onExit }: Props) {
  const [state, setState] = useState<MonopolyRoomState>(buildDefaultLocalState);
  const [newName, setNewName] = useState('');
  const [showEditor, setShowEditor] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [selectedSpace, setSelectedSpace] = useState<number | null>(null);
  const [deckOwnerUid, setDeckOwnerUid] = useState<string | null>(null);
  const [showTrade, setShowTrade] = useState(false);
  const [tradeTarget, setTradeTarget] = useState<string | undefined>(undefined);
  const [tradeReqSpace, setTradeReqSpace] = useState<number | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const mutate = (fn: (draft: MonopolyRoomState) => MonopolyRoomState) => {
    setState((prev) => fn(cloneState(prev)));
  };

  const currentTurnUid = state.turnOrder[state.turnIndex];
  const activePlayer = state.players[currentTurnUid];
  const sym = state.boardConfig.currencySymbol;
  const playersArr = Object.values(state.players || {}).sort((a, b) => a.joinedAt - b.joinedAt);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSpace(null);
        setDeckOwnerUid(null);
        setShowTrade(false);
        setShowGuide(false);
        setShowEditor(false);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.code !== 'Space') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      const anyModalOpen = Boolean(
        selectedSpace !== null || deckOwnerUid || showTrade || showGuide || showEditor
      );
      if (anyModalOpen || state.phase !== 'PLAYING' || !activePlayer || activePlayer.bankrupt) {
        return;
      }
      if (state.pendingDebt || state.subPhase === 'AUCTION') return;
      if (state.subPhase === 'ROLL' && !activePlayer.inJail) {
        e.preventDefault();
        monopolySound.dice();
        mutate((d) => applyRollDice(d, currentTurnUid));
      } else if (state.subPhase === 'END_TURN') {
        e.preventDefault();
        mutate((d) => applyEndTurn(d, currentTurnUid));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedSpace, deckOwnerUid, showTrade, showGuide, showEditor, state, activePlayer, currentTurnUid]);

  const handleAddPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || playersArr.length >= 8) return;
    const idx = playersArr.length;
    const id = `local_${Date.now().toString(36)}`;
    mutate((d) => {
      d.players[id] = {
        id,
        name: trimmed,
        avatarIcon: HUB_AVATAR_ICONS[idx % HUB_AVATAR_ICONS.length],
        avatarColor: HUB_AVATAR_COLORS[idx % HUB_AVATAR_COLORS.length],
        money: d.settings.startingMoney,
        position: 0,
        inJail: false,
        jailTurns: 0,
        jailCards: 0,
        bankrupt: false,
        online: true,
        joinedAt: Date.now(),
      };
      d.turnOrder = [...d.turnOrder, id];
      return d;
    });
    setNewName('');
  };

  const handleRemovePlayer = (id: string) => {
    if (playersArr.length <= 2) return;
    mutate((d) => {
      delete d.players[id];
      d.turnOrder = d.turnOrder.filter((x) => x !== id);
      return d;
    });
  };

  const handleImportBoard = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const check = validateBoardConfig(parsed);
      if (!check.valid) {
        setImportMsg(`JSON inválido: ${check.errors.join(' | ')}`);
        return;
      }
      mutate((d) => {
        d.boardConfig = parsed as BoardConfig;
        return d;
      });
      setImportMsg(`Tabuleiro "${parsed.name}" carregado!`);
    } catch {
      setImportMsg('Arquivo JSON malformado.');
    }
  };

  const openTradeWith = (spaceIdx?: number, ownerId?: string) => {
    setTradeTarget(ownerId);
    setTradeReqSpace(spaceIdx ?? null);
    setShowTrade(true);
  };

  // ==================== LOCAL SETUP ====================
  if (state.phase === 'LOBBY') {
    return (
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
        {showEditor && (
          <ThemeEditorModal
            board={state.boardConfig}
            onSave={(next) => mutate((d) => ({ ...d, boardConfig: next }))}
            onClose={() => setShowEditor(false)}
          />
        )}
        {showGuide && <QuickGuideModal onClose={() => setShowGuide(false)} />}

        <div className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              <Smartphone className="w-3.5 h-3.5" /> Modo Local (1 Aparelho / Offline)
            </span>
            <h2 className="font-display font-bold text-2xl sm:text-3xl mt-1">
              Empório Magnata Presencial
            </h2>
            <p className="text-xs text-slate-500">
              Funciona 100% offline. Reúna de 2 a 8 pessoas no mesmo computador ou celular!
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setShowGuide(true)} className="btn-ghost text-sm">
              <BookOpen className="w-4 h-4" /> Como Jogar
            </button>
            <button type="button" onClick={onExit} className="btn-ghost text-sm">
              Voltar
            </button>
            <button
              type="button"
              disabled={playersArr.length < 2}
              onClick={() => mutate((d) => applyStartMatch(d))}
              className="btn-emerald text-sm px-6"
            >
              <Play className="w-4 h-4 fill-current" /> Iniciar Partida Local
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 surface-card p-5 space-y-4">
            <h3 className="font-display font-bold text-lg">Jogadores ({playersArr.length}/8)</h3>
            <form onSubmit={handleAddPlayer} className="flex gap-2">
              <input
                type="text"
                maxLength={20}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nome do jogador..."
                className="input-field text-sm"
                disabled={playersArr.length >= 8}
              />
              <button type="submit" disabled={!newName.trim() || playersArr.length >= 8} className="btn-primary text-sm px-4 shrink-0">
                <Plus className="w-4 h-4" /> Adicionar
              </button>
            </form>
            <div className="space-y-2">
              {playersArr.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10"
                >
                  <div className="flex items-center gap-2.5 flex-1">
                    <span
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0"
                      style={{ backgroundColor: `${p.avatarColor}33`, border: `2px solid ${p.avatarColor}` }}
                    >
                      {p.avatarIcon}
                    </span>
                    <input
                      type="text"
                      value={p.name}
                      onChange={(e) =>
                        mutate((d) => {
                          d.players[p.id].name = e.target.value;
                          return d;
                        })
                      }
                      className="bg-transparent font-bold text-sm focus:outline-none w-full"
                    />
                  </div>
                  {playersArr.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemovePlayer(p.id)}
                      className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-xl"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-5">
            <div className="surface-card p-5 space-y-3">
              <h3 className="font-display font-bold text-lg">Modo & Regras</h3>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => mutate((d) => ({ ...d, settings: getPresetSettings('CLASSIC') }))}
                  className={`p-3 rounded-2xl border-2 text-left ${
                    state.settings.preset === 'CLASSIC' ? 'border-[#7C3AED] bg-[#7C3AED]/10' : 'border-slate-200 dark:border-white/10'
                  }`}
                >
                  <Shield className="w-4 h-4 text-[#7C3AED] mb-1" />
                  <p className="font-bold text-sm">Clássico</p>
                  <p className="text-[11px] text-slate-500">32 casas / 12 hotéis</p>
                </button>
                <button
                  type="button"
                  onClick={() => mutate((d) => ({ ...d, settings: getPresetSettings('TURBO') }))}
                  className={`p-3 rounded-2xl border-2 text-left ${
                    state.settings.preset === 'TURBO' ? 'border-emerald-500 bg-emerald-500/10' : 'border-slate-200 dark:border-white/10'
                  }`}
                >
                  <Zap className="w-4 h-4 text-emerald-500 mb-1" />
                  <p className="font-bold text-sm">Turbo</p>
                  <p className="text-[11px] text-slate-500">Imóveis iniciais + ágil</p>
                </button>
              </div>
              <div className="space-y-1.5 pt-2">
                {([
                  ['freeParkingPot', 'Parada Livre acumula multas e impostos'],
                  ['doubleGoBonus', 'Bônus em dobro ao cair no Início'],
                  ['mandatoryAuction', 'Leilão ao recusar compra'],
                  ['fastBuild', 'Construção acelerada (sem monopólio)'],
                ] as [keyof MonopolySettings, string][]).map(([key, label]) => (
                  <label key={key} className="flex items-center justify-between text-xs font-semibold p-2 rounded-xl bg-slate-50 dark:bg-white/5 cursor-pointer">
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(state.settings[key])}
                      onChange={(e) =>
                        mutate((d) => ({
                          ...d,
                          settings: { ...d.settings, [key]: e.target.checked },
                        }))
                      }
                      className="w-4 h-4 accent-[#7C3AED]"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="surface-card p-5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-sm">Tabuleiro: {state.boardConfig.name}</h4>
                  <p className="text-[11px] text-slate-500">Importe, edite ou exporte JSON.</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <input ref={fileRef} type="file" accept=".json" onChange={handleImportBoard} className="hidden" />
                  <button type="button" onClick={() => fileRef.current?.click()} className="btn-ghost text-xs py-1.5 px-2.5">
                    <Upload className="w-3.5 h-3.5" /> Importar
                  </button>
                  <button type="button" onClick={() => setShowEditor(true)} className="btn-lilac text-xs py-1.5 px-2.5">
                    <Palette className="w-3.5 h-3.5" /> Editar
                  </button>
                  <button type="button" onClick={() => exportBoardAsJson(state.boardConfig)} className="btn-ghost text-xs py-1.5 px-2.5">
                    <Download className="w-3.5 h-3.5" /> JSON
                  </button>
                </div>
              </div>
              {importMsg && <p className="text-xs font-bold text-[#7C3AED]">{importMsg}</p>}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== LOCAL PODIUM ====================
  if (state.phase === 'FINISHED') {
    return (
      <PodiumModal
        state={state}
        isHost={true}
        isLocal={true}
        onPlayAgain={() => mutate((d) => applyResetToLobby(d))}
        onExitLocal={onExit}
      />
    );
  }

  // ==================== LOCAL GAMEPLAY ====================
  const myPropCount = Object.values(state.ownership || {}).filter(
    (o) => o.ownerId === currentTurnUid
  ).length;

  return (
    <div className="max-w-[1440px] mx-auto px-2.5 sm:px-5 py-2.5 sm:py-3 grid grid-cols-1 xl:grid-cols-12 gap-3 sm:gap-4 items-start pb-24 xl:pb-3">
      <CardAcquisitionToast state={state} />
      {showGuide && <QuickGuideModal onClose={() => setShowGuide(false)} />}

      {selectedSpace !== null && (
        <PropertyModal
          state={state}
          uid={currentTurnUid}
          spaceIndex={selectedSpace}
          onClose={() => setSelectedSpace(null)}
          onBuild={(idx) => mutate((d) => applyBuildHouse(d, currentTurnUid, idx))}
          onSell={(idx) => mutate((d) => applySellHouse(d, currentTurnUid, idx))}
          onToggleMortgage={(idx) => mutate((d) => applyToggleMortgage(d, currentTurnUid, idx))}
          onRequestTrade={(idx, owId) => openTradeWith(idx, owId)}
        />
      )}

      {deckOwnerUid && (
        <PlayerDeckDrawer
          state={state}
          viewerUid={currentTurnUid}
          initialPlayerId={deckOwnerUid}
          onClose={() => setDeckOwnerUid(null)}
          onBuild={(idx) => mutate((d) => applyBuildHouse(d, currentTurnUid, idx))}
          onSell={(idx) => mutate((d) => applySellHouse(d, currentTurnUid, idx))}
          onToggleMortgage={(idx) => mutate((d) => applyToggleMortgage(d, currentTurnUid, idx))}
          onRequestTrade={(idx, owId) => openTradeWith(idx, owId)}
        />
      )}

      {(showTrade || state.activeTrade?.status === 'PENDING') && (
        <TradeModal
          state={state}
          uid={state.activeTrade?.status === 'PENDING' ? state.activeTrade.toUid : currentTurnUid}
          initialTargetUid={tradeTarget}
          initialRequestSpaceIndex={tradeReqSpace}
          onClose={() => {
            setShowTrade(false);
            setTradeTarget(undefined);
            setTradeReqSpace(null);
          }}
          onProposeTrade={(offer: Omit<TradeOffer, 'id' | 'status' | 'createdAt'>) =>
            mutate((d) => applyProposeTrade(d, offer))
          }
          onRespondTrade={(actorUid, accept) =>
            mutate((d) => applyRespondTrade(d, actorUid, accept))
          }
        />
      )}

      {/* Local Hot-Seat Auction Overlay */}
      {state.subPhase === 'AUCTION' && state.auction?.active && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="surface-card w-full max-w-2xl overflow-hidden border-2 border-[#7C3AED]">
            <div className="p-4 bg-gradient-to-r from-[#6D28D9] to-[#10B981] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gavel className="w-5 h-5" />
                <h3 className="font-display font-bold text-xl">Leilão Presencial!</h3>
              </div>
              <button
                type="button"
                onClick={() => mutate((d) => applyFinalizeAuction(d))}
                className="px-3 py-1 rounded-xl bg-white text-slate-900 font-extrabold text-xs"
              >
                Encerrar & Entregar
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="text-center">
                <h4 className="font-display font-bold text-2xl">
                  {state.boardConfig.spaces[state.auction.spaceIndex]?.name}
                </h4>
                <p className="text-sm font-extrabold text-emerald-500">
                  Maior lance: {sym} {state.auction.highestBid}{' '}
                  {state.auction.highestBidderId &&
                    `(${state.players[state.auction.highestBidderId]?.name})`}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[50vh] overflow-y-auto">
                {playersArr
                  .filter((p) => !p.bankrupt)
                  .map((p) => {
                    const folded = Boolean(state.auction?.foldedIds?.[p.id]);
                    const isTop = state.auction?.highestBidderId === p.id;
                    return (
                      <div
                        key={p.id}
                        className={`p-3 rounded-2xl border space-y-2 ${
                          folded ? 'opacity-45 bg-slate-100 dark:bg-white/5' : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>{p.avatarIcon} {p.name}</span>
                          <span>{sym} {p.money}</span>
                        </div>
                        {!folded && (
                          <div className="flex flex-wrap gap-1">
                            {[10, 50, 100].map((inc) => (
                              <button
                                key={inc}
                                type="button"
                                disabled={isTop || p.money < (state.auction?.highestBid || 0) + inc}
                                onClick={() => {
                                  monopolySound.bid();
                                  mutate((d) => applyPlaceAuctionBid(d, p.id, inc));
                                }}
                                className="btn-emerald text-[11px] py-1 px-2 flex-1"
                              >
                                +{inc}
                              </button>
                            ))}
                            <button
                              type="button"
                              disabled={isTop}
                              onClick={() => mutate((d) => applyFoldAuction(d, p.id))}
                              className="btn-ghost text-[11px] py-1 px-2 text-rose-500"
                              title="Desistir"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Left: 2D Board */}
      <div className="xl:col-span-8">
        <MonopolyBoard2D state={state} onSelectSpace={setSelectedSpace} />
      </div>

      {/* Right: Turn Controls & Players (scrolls internally on desktop) */}
      <div className="xl:col-span-4 space-y-3 xl:max-h-[calc(100dvh-5rem)] xl:overflow-y-auto xl:pr-1">
        <div className="surface-card p-4 space-y-3 border-2 border-[#7C3AED]/40">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-extrabold uppercase text-emerald-500">
                Modo Local • Rodada {state.roundNumber}
              </p>
              <p className="font-display font-bold text-lg">
                {activePlayer?.avatarIcon} Vez de {activePlayer?.name}
              </p>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setDeckOwnerUid(currentTurnUid)}
                className="btn-lilac text-xs py-2 px-2.5"
                title="Minhas Cartas"
              >
                <Layers className="w-3.5 h-3.5" /> {myPropCount}
              </button>
              <button
                type="button"
                onClick={() => openTradeWith()}
                className="btn-ghost text-xs py-2 px-2.5"
                title="Negociar"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(true)}
                className="btn-ghost text-xs py-2 px-2.5"
                title="Como Jogar"
              >
                <BookOpen className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {state.pendingDebt && state.pendingDebt.debtorId === currentTurnUid && (
            <div className="rounded-2xl bg-rose-500/15 border border-rose-500/40 p-3 space-y-2">
              <p className="text-xs font-extrabold text-rose-600 dark:text-rose-300">
                Dívida pendente: {sym} {state.pendingDebt.amount}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={activePlayer.money < state.pendingDebt.amount}
                  onClick={() => mutate((d) => applySettleDebt(d, currentTurnUid))}
                  className="btn-emerald flex-1 text-xs py-2"
                >
                  Pagar Dívida
                </button>
                <button
                  type="button"
                  onClick={() => mutate((d) => applyDeclareBankruptcy(d, currentTurnUid))}
                  className="btn-ghost text-rose-500 text-xs py-2"
                >
                  <Skull className="w-3.5 h-3.5" /> Falência
                </button>
              </div>
            </div>
          )}

          {state.subPhase === 'ROLL' && activePlayer && (
            <div className="space-y-2">
              {activePlayer.inJail && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={activePlayer.money < state.boardConfig.jailBailAmount}
                    onClick={() => mutate((d) => applyPayJailBail(d, currentTurnUid))}
                    className="btn-lilac text-xs py-2"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Fiança ({sym} {state.boardConfig.jailBailAmount})
                  </button>
                  <button
                    type="button"
                    disabled={activePlayer.jailCards <= 0}
                    onClick={() => mutate((d) => applyUseJailCard(d, currentTurnUid))}
                    className="btn-emerald text-xs py-2"
                  >
                    Carta ({activePlayer.jailCards})
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  monopolySound.dice();
                  mutate((d) => applyRollDice(d, currentTurnUid));
                }}
                className="btn-primary w-full py-3.5 text-base"
              >
                <Dices className="w-5 h-5" />
                {state.doublesCount > 0 ? 'Jogar Novamente (Duplo!)' : 'Rolar Dados'}
              </button>
            </div>
          )}

          {state.subPhase === 'DECIDE_BUY' && state.pendingSpaceIndex !== null && (
            <div className="space-y-2.5 animate-card-deal">
              <TitleDeedCard state={state} spaceIndex={state.pendingSpaceIndex} size="md" />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={activePlayer.money < (state.boardConfig.spaces[state.pendingSpaceIndex]?.price || 0)}
                  onClick={() => {
                    monopolySound.buy();
                    mutate((d) => applyBuyPending(d, currentTurnUid));
                  }}
                  className="btn-emerald text-sm py-2.5"
                >
                  <Check className="w-4 h-4" /> Comprar Carta
                </button>
                <button
                  type="button"
                  onClick={() => mutate((d) => applyDeclinePending(d, currentTurnUid))}
                  className="btn-lilac text-sm py-2.5"
                >
                  <Gavel className="w-4 h-4" /> {state.settings.mandatoryAuction ? 'Leiloar' : 'Recusar'}
                </button>
              </div>
            </div>
          )}

          {state.subPhase === 'END_TURN' && (
            <button
              type="button"
              onClick={() => mutate((d) => applyEndTurn(d, currentTurnUid))}
              className="btn-emerald w-full py-3.5 text-base"
            >
              <SkipForward className="w-5 h-5" /> Passar para Próximo Jogador
            </button>
          )}
          <p className="hidden sm:block text-[11px] text-slate-400 text-center">
            Atalhos PC: Espaço Rolar/Encerrar · Esc Fechar modais
          </p>

          <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-white/10">
            <button type="button" onClick={onExit} className="btn-ghost text-[11px] py-1 px-2">
              Sair
            </button>
            <button
              type="button"
              onClick={() => mutate((d) => applyFinishByNetWorth(d, 'Partida encerrada manualmente!'))}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-500 px-2.5 py-1 rounded-xl bg-rose-500/10"
            >
              <Flag className="w-3.5 h-3.5" /> Encerrar Partida
            </button>
          </div>
        </div>

        {/* Players List with Mini Property Chips */}
        <div className="surface-card p-4 space-y-2">
          <h3 className="font-display font-bold text-base">Jogadores ({state.turnOrder.length})</h3>
          {state.turnOrder.map((pid) => {
            const p = state.players[pid];
            if (!p) return null;
            const nw = calculateNetWorth(state, p);
            const owned = Object.entries(state.ownership || {})
              .filter(([, o]) => o.ownerId === pid)
              .map(([idx]) => state.boardConfig.spaces[Number(idx)])
              .filter(Boolean);
            const isTurn = pid === currentTurnUid;

            return (
              <div
                key={pid}
                className={`p-3 rounded-2xl border-2 space-y-2 ${
                  isTurn ? 'border-emerald-500 bg-emerald-500/10' : 'border-slate-200/70 dark:border-white/10 bg-slate-50 dark:bg-white/5'
                } ${p.bankrupt ? 'opacity-45' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-lg">{p.avatarIcon}</span>
                    <div className="min-w-0">
                      <p className="font-bold text-sm truncate">
                        {p.name} {p.inJail && '🔒'} {p.bankrupt && '💀'}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {owned.length} cartas • Patr.: {sym} {nw}
                      </p>
                    </div>
                  </div>
                  <span className="font-display font-bold text-base text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {sym} {p.money}
                  </span>
                </div>
                {owned.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    {owned.map((sp) => (
                      <button
                        key={sp.index}
                        type="button"
                        onClick={() => setDeckOwnerUid(pid)}
                        className="w-4 h-5 rounded-sm border border-black/15 shadow-sm hover:scale-125 transition-transform"
                        style={{ backgroundColor: sp.colorHex || (sp.type === 'STATION' ? '#334155' : '#059669') }}
                        title={`${sp.name} (ver cartas)`}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Sticky Thumb-Reachable Turn Dock (Mobile & Tablet < xl) */}
      {activePlayer && (
        <div className="fixed bottom-2 inset-x-2.5 z-30 xl:hidden rounded-2xl bg-white/95 dark:bg-[#14141C]/95 backdrop-blur-md border-2 border-[#7C3AED]/45 shadow-2xl px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase text-slate-400 leading-none truncate">
              {activePlayer.avatarIcon} {activePlayer.name}
            </p>
            <p className="font-display font-bold text-sm text-emerald-600 dark:text-emerald-400 tabular-nums">
              {sym} {activePlayer.money}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setDeckOwnerUid(currentTurnUid)}
              className="btn-ghost text-xs py-2 px-2.5"
              aria-label="Minhas Cartas"
            >
              <Layers className="w-4 h-4 text-[#7C3AED]" />
              <span className="font-extrabold">{myPropCount}</span>
            </button>
            <button
              type="button"
              onClick={() => openTradeWith()}
              className="btn-ghost text-xs py-2 px-2.5"
              aria-label="Negociar"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>

            {state.subPhase === 'ROLL' && (
              <button
                type="button"
                onClick={() => {
                  monopolySound.dice();
                  mutate((d) => applyRollDice(d, currentTurnUid));
                }}
                className="btn-primary text-xs py-2 px-3.5"
              >
                <Dices className="w-4 h-4" /> Rolar
              </button>
            )}
            {state.subPhase === 'DECIDE_BUY' && state.pendingSpaceIndex !== null && (
              <>
                <button
                  type="button"
                  disabled={activePlayer.money < (state.boardConfig.spaces[state.pendingSpaceIndex]?.price || 0)}
                  onClick={() => {
                    monopolySound.buy();
                    mutate((d) => applyBuyPending(d, currentTurnUid));
                  }}
                  className="btn-emerald text-xs py-2 px-3"
                >
                  <Check className="w-4 h-4" /> Comprar
                </button>
                <button
                  type="button"
                  onClick={() => mutate((d) => applyDeclinePending(d, currentTurnUid))}
                  className="btn-lilac text-xs py-2 px-2.5"
                >
                  <Gavel className="w-4 h-4" />
                </button>
              </>
            )}
            {state.subPhase === 'END_TURN' && (
              <button
                type="button"
                onClick={() => mutate((d) => applyEndTurn(d, currentTurnUid))}
                className="btn-emerald text-xs py-2 px-3.5"
              >
                <SkipForward className="w-4 h-4" /> Passar
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
