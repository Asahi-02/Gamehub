import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Dices,
  Eye,
  EyeOff,
  Minus,
  Plus,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  ActionLogFeed,
  CoachBanner,
  DiceRoller,
  getDefaultHouseRules,
  LocalPlayersSetup,
  MatchPodiumCard,
  PassDeviceGate,
  playSfx,
  SyncedTimer,
  useTurnNotification,
  type GameRenderProps,
  type HouseRuleField,
  type HubGamePlugin,
  type HubRoomPlayer,
  type LocalGameRenderProps,
} from '@hub/game-sdk';
import {
  applyCallDoubtOrExact,
  applyNextPerudoRound,
  applyPlaceBid,
  createPerudoMatch,
  getMinimumValidBid,
  isValidPerudoBid,
  type PerudoPrivateState,
  type PerudoPublicState,
  type PerudoSecretState,
} from './perudoEngine';

const DIE_LABEL: Record<number, string> = {
  1: '⚀',
  2: '⚁',
  3: '⚂',
  4: '⚃',
  5: '⚄',
  6: '⚅',
};

const HOUSE_RULES_SCHEMA: HouseRuleField[] = [
  {
    key: 'startingDice',
    label: 'Dados Iniciais por Jogador',
    type: 'select',
    defaultValue: 5,
    options: [
      { value: 3, label: '3 dados (Rápido)' },
      { value: 4, label: '4 dados (Médio)' },
      { value: 5, label: '5 dados (Clássico)' },
    ],
  },
  {
    key: 'acesWild',
    label: 'Ás (1) como curinga',
    description: 'Na regra clássica, dados de face 1 contam como qualquer número.',
    type: 'boolean',
    defaultValue: true,
  },
  {
    key: 'palaficoEnabled',
    label: 'Rodada Palafico',
    description: 'Quando alguém fica com 1 dado pela 1ª vez, a próxima rodada trava a face.',
    type: 'boolean',
    defaultValue: true,
  },
  {
    key: 'exactCallEnabled',
    label: 'Permitir gritar "Exato!" (Calza)',
    description: 'Acertar o número exato recupera +1 dado; errar perde 1 dado.',
    type: 'boolean',
    defaultValue: false,
  },
  {
    key: 'turnSeconds',
    label: 'Tempo por Jogada',
    type: 'select',
    defaultValue: 0,
    options: [
      { value: 0, label: 'Sem limite' },
      { value: 30, label: '30s' },
      { value: 45, label: '45s' },
      { value: 60, label: '60s' },
    ],
  },
];

const PerudoOnlineView: React.FC<
  GameRenderProps<PerudoPublicState, PerudoPrivateState>
> = ({ room, uid, isHost, isSpectator, publicState, privateState, serverOffset, dispatchAction, returnToLobby }) => {
  const [bidQty, setBidQty] = useState(1);
  const [bidFace, setBidFace] = useState(2);
  const [hideCup, setHideCup] = useState(false);
  const prevPhaseRef = useRef<string | null>(null);

  const isMyTurn = Boolean(
    publicState && !isSpectator && publicState.phase === 'BIDDING' && publicState.activePlayerId === uid
  );
  useTurnNotification(isMyTurn, 'Sua vez no Perudo');

  useEffect(() => {
    if (!publicState) return;
    if (prevPhaseRef.current !== publicState.phase) {
      if (publicState.phase === 'REVEAL') playSfx('reveal');
      if (publicState.phase === 'BIDDING') playSfx('card');
      prevPhaseRef.current = publicState.phase;
    }
    if (publicState.phase === 'BIDDING') {
      const minBid = getMinimumValidBid(publicState.currentBid, {
        totalDice: publicState.totalDiceOnTable,
        acesWild: publicState.acesWild,
        isPalafico: publicState.isPalaficoRound,
        bidderDiceCount: publicState.diceCounts[uid] || 0,
      });
      setBidQty(minBid.quantity);
      setBidFace(minBid.face);
    }
  }, [publicState?.phase, publicState?.currentBid?.quantity, publicState?.currentBid?.face, publicState?.round, uid]);

  const bidCheck = publicState
    ? isValidPerudoBid(publicState.currentBid, bidQty, bidFace, {
        totalDice: publicState.totalDiceOnTable,
        acesWild: publicState.acesWild,
        isPalafico: publicState.isPalaficoRound,
        bidderDiceCount: publicState.diceCounts[uid] || 0,
      })
    : { valid: false };

  // Enter submits valid bid on PC
  useEffect(() => {
    if (!isMyTurn) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key !== 'Enter') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (bidCheck.valid) {
        e.preventDefault();
        playSfx('card');
        dispatchAction('PLACE_BID', { quantity: bidQty, face: bidFace });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMyTurn, bidCheck.valid, bidQty, bidFace, dispatchAction]);

  if (!publicState) return null;

  const activePlayer = room.players?.[publicState.activePlayerId];
  const bidder = publicState.currentBid ? room.players?.[publicState.currentBid.bidderId] : null;
  const myDice = privateState?.dice || [];

  if (publicState.phase === 'FINISHED') {
    const entries = publicState.playerOrder.map((id) => {
      const p = room.players?.[id];
      const remaining = publicState.diceCounts[id] || 0;
      const elimIdx = publicState.eliminationOrder.indexOf(id);
      const rankScore = remaining > 0 ? 100 + remaining : elimIdx + 1;
      return {
        id,
        name: p?.name || 'Jogador',
        avatarIcon: p?.avatarIcon,
        avatarColor: p?.avatarColor,
        score: remaining > 0 ? remaining : 0,
        subtitle: remaining > 0 ? 'Sobrevivente' : 'Eliminado',
        _rank: rankScore,
      };
    });
    const sorted = [...entries].sort((a, b) => b._rank - a._rank);
    const winnerLabel = `${sorted[0]?.name || 'Vencedor'} Venceu!`;

    return (
      <MatchPodiumCard
        title={`Perudo · ${publicState.round} Rodadas`}
        winnerLabel={winnerLabel}
        entries={sorted}
        scoreSuffix="dados"
        isHost={isHost}
        matchResultPayload={{
          matchId: publicState.matchId,
          roomCode: room.meta.code,
          gameId: 'perudo',
          gameName: 'Perudo',
          winnerLabel,
          players: sorted.map((e) => ({
            uid: e.id,
            name: e.name,
            avatarIcon: e.avatarIcon || '🎲',
            avatarColor: e.avatarColor || '#7C3AED',
            score: e.score,
            won: e.id === sorted[0]?.id,
          })),
        }}
        onPlayAgain={() => dispatchAction('PLAY_AGAIN')}
        onReturn={returnToLobby}
      />
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-2.5 sm:space-y-3">
      <CoachBanner
        stepLabel={`Rodada ${publicState.round} · ${publicState.totalDiceOnTable} dados na mesa${publicState.isPalaficoRound ? ' · PALAFICO!' : publicState.acesWild ? ' · Ás Curinga' : ''}`}
        title={
          publicState.phase === 'BIDDING'
            ? isMyTurn
              ? 'Sua vez! Aumente a aposta ou duvide!'
              : `Aguardando aposta de ${activePlayer?.name || 'jogador'}...`
            : publicState.revealData?.summary || 'Revelação dos dados!'
        }
        tone={publicState.isPalaficoRound ? 'amber' : publicState.phase === 'REVEAL' ? 'emerald' : 'purple'}
        icon={<Dices className="w-4 h-4" />}
        rightSlot={
          publicState.turnSeconds > 0 && publicState.phase === 'BIDDING' ? (
            <SyncedTimer
              endsAt={publicState.turnEndsAt}
              pausedRemainingMs={publicState.pausedRemainingMs}
              durationSec={publicState.turnSeconds}
              serverOffset={serverOffset}
              compact
            />
          ) : undefined
        }
      />

      {/* Player Dice Strip */}
      <div className="flex flex-wrap gap-1.5 justify-center">
        {publicState.playerOrder.map((id) => {
          const p = room.players?.[id];
          const count = publicState.diceCounts[id] || 0;
          const isTurn = publicState.phase === 'BIDDING' && publicState.activePlayerId === id;
          return (
            <span
              key={id}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border-2 ${
                count === 0
                  ? 'opacity-40 line-through border-slate-300 dark:border-white/10'
                  : isTurn
                  ? 'border-emerald-500 bg-emerald-500/10 shadow-sm'
                  : 'border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/5'
              }`}
            >
              <span>{p?.avatarIcon} {p?.name || 'Jogador'}</span>
              <span className="px-1.5 py-0.5 rounded-full bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC] text-[10px] font-extrabold tabular-nums">
                {count}🎲
              </span>
            </span>
          );
        })}
      </div>

      {/* Main Table Card */}
      <div className="surface-card p-3.5 sm:p-5 space-y-4">
        {/* Current Bid */}
        <div className="rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-3.5 text-center space-y-1">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            Aposta Atual na Mesa
          </p>
          {publicState.currentBid ? (
            <div className="flex items-center justify-center gap-3">
              <span className="font-display font-bold text-3xl sm:text-4xl text-[#6D28D9] dark:text-[#C084FC] tabular-nums">
                {publicState.currentBid.quantity}×
              </span>
              <DiceRoller values={[publicState.currentBid.face]} size="md" />
              <span className="text-xs font-bold text-slate-500">
                por <strong>{bidder?.name || '—'}</strong>
              </span>
            </div>
          ) : (
            <p className="font-display font-bold text-lg text-slate-500">
              Nenhuma aposta ainda — faça a abertura!
            </p>
          )}
        </div>

        {publicState.phase === 'BIDDING' && (
          <>
            {/* My Private Dice Cup */}
            {!isSpectator && (publicState.diceCounts[uid] || 0) > 0 && (
              <div className="rounded-2xl border-2 border-[#7C3AED]/35 bg-[#E9D5FF]/25 dark:bg-[#6D28D9]/15 p-3 flex flex-col items-center gap-2">
                <div className="w-full flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase text-[#6D28D9] dark:text-[#E9D5FF]">
                    Seu Copo Privado ({myDice.length} dado{myDice.length === 1 ? '' : 's'})
                  </span>
                  <button
                    type="button"
                    onClick={() => setHideCup((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl bg-white/70 dark:bg-white/10"
                  >
                    {hideCup ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    {hideCup ? 'Ver Dados' : 'Esconder'}
                  </button>
                </div>
                {hideCup ? (
                  <p className="py-3 text-xs font-bold text-slate-500">Dados ocultos</p>
                ) : (
                  <DiceRoller values={myDice} size="md" />
                )}
              </div>
            )}

            {/* Bidding Controls */}
            {isMyTurn && (
              <div className="space-y-3 pt-1">
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                  <div className="inline-flex items-center gap-2 rounded-2xl bg-slate-100 dark:bg-white/5 p-1.5 border border-slate-200 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setBidQty((q) => Math.max(1, q - 1))}
                      className="w-9 h-9 rounded-xl bg-white dark:bg-[#1E1E2B] flex items-center justify-center shadow-sm font-bold"
                      aria-label="Diminuir quantidade"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-12 text-center font-display font-bold text-2xl tabular-nums">
                      {bidQty}×
                    </span>
                    <button
                      type="button"
                      onClick={() => setBidQty((q) => Math.min(publicState.totalDiceOnTable, q + 1))}
                      className="w-9 h-9 rounded-xl bg-white dark:bg-[#1E1E2B] flex items-center justify-center shadow-sm font-bold"
                      aria-label="Aumentar quantidade"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 5, 6].map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setBidFace(f)}
                        className={`w-10 h-10 rounded-xl text-2xl flex items-center justify-center border-2 transition-all ${
                          bidFace === f
                            ? 'border-emerald-500 bg-emerald-500/15 scale-110 shadow'
                            : 'border-slate-200 dark:border-white/10 bg-white dark:bg-white/5'
                        }`}
                        aria-label={`Face ${f}`}
                      >
                        {DIE_LABEL[f]}
                      </button>
                    ))}
                  </div>
                </div>

                {!bidCheck.valid && bidCheck.reason && (
                  <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400 text-center">
                    {bidCheck.reason}
                  </p>
                )}

                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    disabled={!bidCheck.valid}
                    onClick={() => {
                      playSfx('card');
                      dispatchAction('PLACE_BID', { quantity: bidQty, face: bidFace });
                    }}
                    className="btn-primary px-6 py-3 text-sm"
                  >
                    Apostar {bidQty}× {DIE_LABEL[bidFace]}
                  </button>
                  {publicState.currentBid && (
                    <button
                      type="button"
                      onClick={() => dispatchAction('CALL_DOUBT')}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-rose-600 hover:from-rose-600 hover:to-rose-700 text-white font-extrabold px-6 py-3 text-sm shadow-lg"
                    >
                      <AlertTriangle className="w-4 h-4" /> Duvidar!
                    </button>
                  )}
                  {publicState.currentBid && publicState.exactCallEnabled && (
                    <button
                      type="button"
                      onClick={() => dispatchAction('CALL_EXACT')}
                      className="btn-emerald px-5 py-3 text-sm"
                    >
                      <Target className="w-4 h-4" /> Exato!
                    </button>
                  )}
                </div>
                <p className="hidden sm:block text-[11px] text-slate-400 text-center">
                  Atalho PC: Enter envia a aposta selecionada
                </p>
              </div>
            )}
          </>
        )}

        {/* Reveal All Dice */}
        {publicState.phase === 'REVEAL' && publicState.revealData && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {Object.entries(publicState.revealData.allDice || {}).map(([pid, dice]) => {
                const p = room.players?.[pid];
                const bidFaceRev = publicState.revealData!.bid.face;
                const wildOn = publicState.acesWild && !publicState.isPalaficoRound && bidFaceRev !== 1;
                return (
                  <div
                    key={pid}
                    className={`rounded-2xl border-2 p-3 flex flex-col gap-2 ${
                      publicState.revealData!.loserId === pid
                        ? 'border-rose-500/60 bg-rose-500/10'
                        : publicState.revealData!.gainedDiePlayerId === pid
                        ? 'border-emerald-500/60 bg-emerald-500/10'
                        : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03]'
                    }`}
                  >
                    <p className="text-xs font-extrabold flex items-center justify-between">
                      <span>{p?.avatarIcon} {p?.name || 'Jogador'}</span>
                      {publicState.revealData!.loserId === pid && (
                        <span className="text-rose-500">-1 dado</span>
                      )}
                      {publicState.revealData!.gainedDiePlayerId === pid && (
                        <span className="text-emerald-600 dark:text-emerald-400">+1 dado</span>
                      )}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {dice.map((d, i) => {
                        const isExactMatch = d === bidFaceRev;
                        const isWildMatch = wildOn && d === 1;
                        return (
                          <span
                            key={i}
                            className={`w-9 h-9 rounded-xl text-2xl flex items-center justify-center border-2 ${
                              isExactMatch
                                ? 'bg-emerald-500/20 border-emerald-500 scale-105'
                                : isWildMatch
                                ? 'bg-amber-500/20 border-amber-500'
                                : 'bg-white dark:bg-[#1E1E2B] border-slate-200 dark:border-white/10 opacity-50'
                            }`}
                          >
                            {DIE_LABEL[d]}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col items-center gap-2 text-center">
              <p className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                Total contado: {publicState.revealData.matchingCount}× face{' '}
                {publicState.revealData.bid.face} (aposta era {publicState.revealData.bid.quantity}×)
              </p>
              {isHost && (
                <button
                  type="button"
                  onClick={() => dispatchAction('NEXT_ROUND')}
                  className="btn-primary px-7 py-3 text-sm"
                >
                  <Sparkles className="w-4 h-4" />
                  {publicState.aliveOrder.length <= 1 ? 'Ver Pódio Final' : 'Próxima Rodada'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <ActionLogFeed entries={publicState.log || []} maxItems={8} />
    </div>
  );
};

// ==================== OFFLINE LOCAL MODE (PASS-AND-PLAY) ====================

const PerudoLocalMode: React.FC<LocalGameRenderProps> = ({ onExit }) => {
  const [rules, setRules] = useState<Record<string, unknown>>(() =>
    getDefaultHouseRules(HOUSE_RULES_SCHEMA)
  );
  const [players, setPlayers] = useState<HubRoomPlayer[]>([]);
  const [pub, setPub] = useState<PerudoPublicState | null>(null);
  const [secret, setSecret] = useState<PerudoSecretState | null>(null);
  const [unlockedFor, setUnlockedFor] = useState<string | null>(null);
  const [bidQty, setBidQty] = useState(1);
  const [bidFace, setBidFace] = useState(2);

  const playersMap: Record<string, HubRoomPlayer> = {};
  players.forEach((p) => {
    playersMap[p.id] = p;
  });

  const syncMinBid = (nextPub: PerudoPublicState) => {
    const min = getMinimumValidBid(nextPub.currentBid, {
      totalDice: nextPub.totalDiceOnTable,
      acesWild: nextPub.acesWild,
      isPalafico: nextPub.isPalaficoRound,
      bidderDiceCount: nextPub.diceCounts[nextPub.activePlayerId] || 0,
    });
    setBidQty(min.quantity);
    setBidFace(min.face);
  };

  const startGame = (roster: HubRoomPlayer[]) => {
    setPlayers(roster);
    const snap = createPerudoMatch(roster, rules, 0);
    setPub(snap.publicState);
    setSecret(snap.secretState || null);
    setUnlockedFor(null);
    syncMinBid(snap.publicState);
  };

  if (!pub || !secret) {
    return (
      <LocalPlayersSetup
        gameName="Perudo (Liar's Dice)"
        tagline="Passe o aparelho com segurança: cada jogador espia apenas o próprio copo de dados!"
        minPlayers={2}
        maxPlayers={8}
        houseRulesSchema={HOUSE_RULES_SCHEMA}
        houseRules={rules}
        onChangeHouseRules={setRules}
        onStart={startGame}
        onCancel={onExit}
      />
    );
  }

  if (pub.phase === 'FINISHED') {
    const entries = pub.playerOrder
      .map((id) => ({
        id,
        name: playersMap[id]?.name || 'Jogador',
        avatarIcon: playersMap[id]?.avatarIcon,
        avatarColor: playersMap[id]?.avatarColor,
        score: pub.diceCounts[id] || 0,
        subtitle: (pub.diceCounts[id] || 0) > 0 ? 'Sobrevivente' : 'Eliminado',
      }))
      .sort((a, b) => b.score - a.score);
    return (
      <MatchPodiumCard
        title="Perudo — Modo Local"
        winnerLabel={`${entries[0]?.name || 'Vencedor'} Venceu!`}
        entries={entries}
        scoreSuffix="dados"
        isHost
        isLocal
        onPlayAgain={() => startGame(players)}
        onReturn={onExit}
      />
    );
  }

  if (pub.phase === 'BIDDING' && unlockedFor !== pub.activePlayerId) {
    const curr = playersMap[pub.activePlayerId];
    return (
      <PassDeviceGate
        playerName={curr?.name || 'Jogador'}
        avatarIcon={curr?.avatarIcon}
        avatarColor={curr?.avatarColor}
        subtitle={
          pub.currentBid
            ? `Aposta atual: ${pub.currentBid.quantity}× face ${pub.currentBid.face}. Só você vê seus dados!`
            : `Rodada ${pub.round} (${pub.totalDiceOnTable} dados na mesa). Só você vê seus dados!`
        }
        actionLabel={`Sou ${curr?.name || 'Jogador'} — Ver meus dados`}
        onConfirm={() => {
          playSfx('card');
          setUnlockedFor(pub.activePlayerId);
        }}
      />
    );
  }

  const activePlayer = playersMap[pub.activePlayerId];
  const myDice = secret.hands[pub.activePlayerId] || [];
  const bidCheck = isValidPerudoBid(pub.currentBid, bidQty, bidFace, {
    totalDice: pub.totalDiceOnTable,
    acesWild: pub.acesWild,
    isPalafico: pub.isPalaficoRound,
    bidderDiceCount: pub.diceCounts[pub.activePlayerId] || 0,
  });

  return (
    <div className="max-w-3xl mx-auto space-y-3">
      <CoachBanner
        stepLabel={`Rodada ${pub.round} · ${pub.totalDiceOnTable} dados${pub.isPalaficoRound ? ' · PALAFICO!' : ''}`}
        title={
          pub.phase === 'BIDDING'
            ? `Vez de ${activePlayer?.name}: aumente ou duvide!`
            : pub.revealData?.summary || 'Revelação!'
        }
        tone={pub.phase === 'REVEAL' ? 'emerald' : 'purple'}
        icon={<Dices className="w-4 h-4" />}
      />

      <div className="surface-card p-4 space-y-4">
        <div className="text-center rounded-2xl bg-slate-50 dark:bg-white/[0.04] p-3">
          <p className="text-[10px] font-extrabold uppercase text-slate-400">Aposta Atual</p>
          {pub.currentBid ? (
            <p className="font-display font-bold text-3xl text-[#6D28D9] dark:text-[#C084FC]">
              {pub.currentBid.quantity}× {DIE_LABEL[pub.currentBid.face]}{' '}
              <span className="text-xs text-slate-500">({playersMap[pub.currentBid.bidderId]?.name})</span>
            </p>
          ) : (
            <p className="text-sm font-bold text-slate-500">Abertura da rodada</p>
          )}
        </div>

        {pub.phase === 'BIDDING' && (
          <>
            <div className="rounded-2xl border-2 border-[#7C3AED]/35 bg-[#E9D5FF]/25 dark:bg-[#6D28D9]/15 p-3 text-center space-y-2">
              <p className="text-[11px] font-extrabold uppercase text-[#6D28D9] dark:text-[#E9D5FF]">
                Seus Dados ({myDice.length})
              </p>
              <DiceRoller values={myDice} size="md" />
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <div className="inline-flex items-center gap-2 rounded-2xl bg-slate-100 dark:bg-white/5 p-1.5">
                <button
                  type="button"
                  onClick={() => setBidQty((q) => Math.max(1, q - 1))}
                  className="w-9 h-9 rounded-xl bg-white dark:bg-[#1E1E2B] flex items-center justify-center font-bold"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-12 text-center font-display font-bold text-2xl">{bidQty}×</span>
                <button
                  type="button"
                  onClick={() => setBidQty((q) => Math.min(pub.totalDiceOnTable, q + 1))}
                  className="w-9 h-9 rounded-xl bg-white dark:bg-[#1E1E2B] flex items-center justify-center font-bold"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5, 6].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setBidFace(f)}
                    className={`w-10 h-10 rounded-xl text-2xl border-2 ${
                      bidFace === f
                        ? 'border-emerald-500 bg-emerald-500/15 scale-110'
                        : 'border-slate-200 dark:border-white/10'
                    }`}
                  >
                    {DIE_LABEL[f]}
                  </button>
                ))}
              </div>
            </div>

            {!bidCheck.valid && bidCheck.reason && (
              <p className="text-[11px] font-bold text-amber-600 text-center">{bidCheck.reason}</p>
            )}

            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                disabled={!bidCheck.valid}
                onClick={() => {
                  playSfx('card');
                  const next = applyPlaceBid(
                    pub,
                    pub.activePlayerId,
                    bidQty,
                    bidFace,
                    activePlayer?.name || 'Jogador',
                    0
                  );
                  setPub(next);
                  setUnlockedFor(null);
                  syncMinBid(next);
                }}
                className="btn-primary px-6 py-3 text-sm"
              >
                Apostar e Passar
              </button>
              {pub.currentBid && (
                <button
                  type="button"
                  onClick={() => {
                    playSfx('reveal');
                    setPub(applyCallDoubtOrExact(pub, secret, pub.activePlayerId, 'DOUBT', playersMap));
                  }}
                  className="inline-flex items-center gap-2 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white font-extrabold px-6 py-3 text-sm"
                >
                  <AlertTriangle className="w-4 h-4" /> Duvidar!
                </button>
              )}
              {pub.currentBid && pub.exactCallEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    playSfx('reveal');
                    setPub(applyCallDoubtOrExact(pub, secret, pub.activePlayerId, 'EXACT', playersMap));
                  }}
                  className="btn-emerald px-5 py-3 text-sm"
                >
                  <Target className="w-4 h-4" /> Exato!
                </button>
              )}
            </div>
          </>
        )}

        {pub.phase === 'REVEAL' && pub.revealData && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {Object.entries(pub.revealData.allDice).map(([pid, dice]) => {
                const bidFaceRev = pub.revealData!.bid.face;
                const wildOn = pub.acesWild && !pub.isPalaficoRound && bidFaceRev !== 1;
                return (
                  <div key={pid} className="rounded-2xl border p-3 space-y-1.5 border-slate-200 dark:border-white/10">
                    <p className="text-xs font-extrabold">
                      {playersMap[pid]?.avatarIcon} {playersMap[pid]?.name}
                      {pub.revealData!.loserId === pid && <span className="ml-2 text-rose-500">-1 dado</span>}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {dice.map((d, i) => (
                        <span
                          key={i}
                          className={`w-8 h-8 rounded-lg text-xl flex items-center justify-center border ${
                            d === bidFaceRev
                              ? 'bg-emerald-500/20 border-emerald-500'
                              : wildOn && d === 1
                              ? 'bg-amber-500/20 border-amber-500'
                              : 'opacity-45 border-slate-200 dark:border-white/10'
                          }`}
                        >
                          {DIE_LABEL[d]}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  const snap = applyNextPerudoRound(pub, 0);
                  setPub(snap.publicState);
                  if (snap.secretState) setSecret(snap.secretState);
                  setUnlockedFor(null);
                  syncMinBid(snap.publicState);
                }}
                className="btn-primary px-7 py-3 text-sm"
              >
                <Sparkles className="w-4 h-4" /> Próxima Rodada
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const perudoPlugin: HubGamePlugin<
  PerudoPublicState,
  PerudoPrivateState,
  PerudoSecretState
> = {
  id: 'perudo',
  manifest: {
    id: 'perudo',
    name: 'Perudo',
    tagline: 'Blefe clássico com dados ocultos (Liar’s Dice)',
    description:
      'Cada jogador tem um copo privado de dados. Aumente as apostas sobre o total da mesa ou grite "Duvidar!" para revelar tudo e eliminar um dado.',
    minPlayers: 2,
    maxPlayers: 8,
    avgDuration: '15–25 min',
    accentGradient: 'from-[#F59E0B] via-[#7C3AED] to-[#10B981]',
    badgeText: 'Dados & Blefe',
    path: '/games/perudo/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'dice',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Cada jogador vê apenas os próprios dados dentro do copo privado.',
      'Na sua vez, aumente a aposta (quantidade ou face) ou grite "Duvidar!".',
      'Com Ás Curinga ligado, faces 1 contam como qualquer número apostado.',
      'Na rodada Palafico (quando alguém fica com 1 dado pela 1ª vez), Ás não é curinga e só quem tem 1 dado troca a face.',
    ],
  },
  houseRulesSchema: HOUSE_RULES_SCHEMA,
  async init({ players, houseRules, serverOffset, setState }) {
    const snap = createPerudoMatch(players, houseRules, serverOffset);
    await setState(snap);
  },
  async onAction(ctx, action) {
    const { room, publicState, secretState, serverOffset } = ctx;
    if (!secretState) return;
    const isHost = room.meta.hostId === action.senderId;
    const senderName = room.players?.[action.senderId]?.name || 'Jogador';
    const rules = room.houseRules?.perudo || {};

    switch (action.type) {
      case 'PLACE_BID': {
        const qty = Number(action.payload?.quantity || 1);
        const face = Number(action.payload?.face || 2);
        const nextPub = applyPlaceBid(publicState, action.senderId, qty, face, senderName, serverOffset);
        await ctx.updatePublic(nextPub);
        break;
      }
      case 'CALL_DOUBT': {
        const nextPub = applyCallDoubtOrExact(
          publicState,
          secretState,
          action.senderId,
          'DOUBT',
          room.players || {}
        );
        await ctx.updatePublic(nextPub);
        break;
      }
      case 'CALL_EXACT': {
        const nextPub = applyCallDoubtOrExact(
          publicState,
          secretState,
          action.senderId,
          'EXACT',
          room.players || {}
        );
        await ctx.updatePublic(nextPub);
        break;
      }
      case 'NEXT_ROUND': {
        if (!isHost) return;
        const snap = applyNextPerudoRound(publicState, serverOffset);
        if (snap.privateByPlayer) await ctx.updateAllPrivate(snap.privateByPlayer);
        if (snap.secretState) await ctx.updateSecret(snap.secretState);
        await ctx.updatePublic(snap.publicState);
        break;
      }
      case 'PLAY_AGAIN': {
        if (!isHost) return;
        const roster = Object.values(room.players || {}).filter((p) => p.role !== 'spectator');
        const snap = createPerudoMatch(roster, rules, serverOffset);
        if (snap.privateByPlayer) await ctx.updateAllPrivate(snap.privateByPlayer);
        if (snap.secretState) await ctx.updateSecret(snap.secretState);
        await ctx.updatePublic(snap.publicState);
        break;
      }
    }
  },
  render: PerudoOnlineView,
  renderLocal: PerudoLocalMode,
};

export default perudoPlugin;
