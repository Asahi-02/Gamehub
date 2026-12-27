import React, { useEffect, useState } from 'react';
import { Coins, Eye, EyeOff, Spade, Sparkles } from 'lucide-react';
import {
  ActionLogFeed,
  CoachBanner,
  getDefaultHouseRules,
  LocalPlayersSetup,
  MatchPodiumCard,
  PassDeviceGate,
  PlayingCardTile,
  playSfx,
  SyncedTimer,
  useTurnNotification,
  type GameRenderProps,
  type HouseRuleField,
  type HubGamePlugin,
  type HubRoomPlayer,
  type LocalGameRenderProps,
} from '@hub/game-sdk';
import { evaluateBestPokerHand } from './pokerEvaluator';
import {
  applyNextPokerHand,
  applyPokerAction,
  createPokerMatch,
  type PokerPrivateState,
  type PokerPublicState,
  type PokerSecretState,
} from './pokerEngine';

const HOUSE_RULES_SCHEMA: HouseRuleField[] = [
  {
    key: 'startingChips',
    label: 'Fichas Iniciais',
    type: 'select',
    defaultValue: 1000,
    options: [
      { value: 500, label: '500 fichas' },
      { value: 1000, label: '1.000 fichas' },
      { value: 2000, label: '2.000 fichas' },
    ],
  },
  {
    key: 'smallBlind',
    label: 'Small Blind Inicial',
    type: 'select',
    defaultValue: 10,
    options: [
      { value: 10, label: '10 / 20' },
      { value: 25, label: '25 / 50' },
      { value: 50, label: '50 / 100' },
    ],
  },
  {
    key: 'blindEscalationHands',
    label: 'Subir Blinds a cada',
    type: 'select',
    defaultValue: 5,
    options: [
      { value: 0, label: 'Blinds fixos' },
      { value: 5, label: '5 mãos (Dobra)' },
      { value: 8, label: '8 mãos (Dobra)' },
    ],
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

const PokerOnlineView: React.FC<
  GameRenderProps<PokerPublicState, PokerPrivateState>
> = ({ room, uid, isHost, isSpectator, publicState, privateState, serverOffset, dispatchAction, returnToLobby }) => {
  const [hideHole, setHideHole] = useState(false);
  const [raiseVal, setRaiseVal] = useState(0);

  const isMyTurn = Boolean(
    publicState &&
      !isSpectator &&
      publicState.phase !== 'SHOWDOWN' &&
      publicState.phase !== 'FINISHED' &&
      publicState.activePlayerId === uid
  );
  useTurnNotification(isMyTurn, 'Sua vez no Poker');

  const myPub = publicState?.players?.[uid];
  const minTotalRaise = publicState ? publicState.currentBet + publicState.minRaise : 20;
  const maxTotal = myPub ? myPub.betThisStreet + myPub.chips : 0;

  useEffect(() => {
    setRaiseVal(Math.min(maxTotal, minTotalRaise));
  }, [minTotalRaise, maxTotal, publicState?.phase]);

  if (!publicState) return null;

  const myHole = privateState?.holeCards || [];
  const communityCards = publicState.communityCards || [];
  const toCall = myPub ? Math.max(0, publicState.currentBet - myPub.betThisStreet) : 0;
  const myEval = myHole.length === 2 ? evaluateBestPokerHand([...myHole, ...communityCards]) : null;
  const activePlayer = room.players?.[publicState.activePlayerId];

  if (publicState.phase === 'FINISHED') {
    const entries = publicState.playerOrder
      .map((id) => ({
        id,
        name: room.players?.[id]?.name || 'Jogador',
        avatarIcon: room.players?.[id]?.avatarIcon,
        avatarColor: room.players?.[id]?.avatarColor,
        score: publicState.players[id]?.chips || 0,
      }))
      .sort((a, b) => b.score - a.score);
    const winnerLabel = `${entries[0]?.name || 'Campeão'} Venceu!`;

    return (
      <MatchPodiumCard
        title={`Poker Texas Hold'em · ${publicState.handNumber} Mãos`}
        winnerLabel={winnerLabel}
        entries={entries}
        scoreSuffix="fichas"
        isHost={isHost}
        matchResultPayload={{
          matchId: publicState.matchId,
          roomCode: room.meta.code,
          gameId: 'poker',
          gameName: "Poker Texas Hold'em",
          winnerLabel,
          players: entries.map((e, i) => ({
            uid: e.id,
            name: e.name,
            avatarIcon: e.avatarIcon || '♠️',
            avatarColor: e.avatarColor || '#7C3AED',
            score: e.score,
            won: i === 0,
          })),
        }}
        onPlayAgain={() => dispatchAction('PLAY_AGAIN')}
        onReturn={returnToLobby}
      />
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-2.5 sm:space-y-3">
      <CoachBanner
        stepLabel={`Mão ${publicState.handNumber} · ${publicState.phase} · Blinds ${publicState.smallBlind}/${publicState.bigBlind}`}
        title={
          publicState.phase === 'SHOWDOWN'
            ? publicState.showdownSummary || 'Showdown!'
            : isMyTurn
            ? toCall === 0
              ? 'Sua vez! Dê Mesa (Check) ou Aposte.'
              : `Sua vez! Pagar ${toCall}, Aumentar ou Correr.`
            : `Vez de ${activePlayer?.name || 'jogador'}...`
        }
        tone={publicState.phase === 'SHOWDOWN' ? 'emerald' : 'purple'}
        icon={<Spade className="w-4 h-4" />}
        rightSlot={
          publicState.turnSeconds > 0 && publicState.phase !== 'SHOWDOWN' ? (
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

      {/* Seats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {publicState.playerOrder.map((id) => {
          const p = room.players?.[id];
          const sp = publicState.players[id];
          const isTurn = publicState.phase !== 'SHOWDOWN' && publicState.activePlayerId === id;
          return (
            <div
              key={id}
              className={`rounded-2xl border-2 px-2.5 py-2 text-xs transition-all ${
                sp.eliminated
                  ? 'opacity-35 border-slate-300 dark:border-white/10'
                  : sp.folded
                  ? 'opacity-55 border-slate-300 dark:border-white/10'
                  : isTurn
                  ? 'border-emerald-500 bg-emerald-500/10 shadow'
                  : 'border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#14141C]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold truncate">
                  {p?.avatarIcon} {p?.name}
                </span>
                {sp.roleBadge && (
                  <span className="px-1.5 py-0.2 rounded bg-amber-400 text-zinc-900 text-[9px] font-black">
                    {sp.roleBadge}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between text-[10px] font-bold mt-0.5">
                <span className="text-amber-600 dark:text-amber-400 tabular-nums">
                  {sp.chips}🪙
                </span>
                <span className="text-[#7C3AED] dark:text-[#C084FC]">
                  {sp.allIn ? 'ALL-IN' : sp.folded ? 'Fold' : sp.betThisStreet > 0 ? `Aposta ${sp.betThisStreet}` : ''}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Felt Table (Pot + Community Cards) */}
      <div className="surface-card p-3 sm:p-4 bg-gradient-to-b from-emerald-900/15 to-emerald-950/20 border-emerald-500/30 space-y-3 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-zinc-900 text-amber-400 font-display font-bold text-base shadow">
          <Coins className="w-4 h-4" /> Pote: {publicState.pot}
        </div>

        <div className="flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap">
          {[0, 1, 2, 3, 4].map((slot) => {
            const card = communityCards[slot];
            return card ? (
              <PlayingCardTile key={card.id} card={card} size="sm" />
            ) : (
              <div
                key={slot}
                className="w-12 h-[68px] rounded-xl border-2 border-dashed border-emerald-500/30 bg-emerald-500/5"
              />
            );
          })}
        </div>

        {publicState.phase === 'SHOWDOWN' && (
          <div className="space-y-2.5 pt-1">
            {publicState.showdownHands && (
              <div className="flex flex-wrap justify-center gap-2">
                {Object.entries(publicState.showdownHands).map(([id, info]) => (
                  <div
                    key={id}
                    className={`rounded-2xl border-2 p-2 flex flex-col items-center gap-1 ${
                      publicState.winnersIds.includes(id)
                        ? 'border-amber-400 bg-amber-500/15'
                        : 'border-slate-200 dark:border-white/10'
                    }`}
                  >
                    <span className="text-[11px] font-extrabold">{room.players?.[id]?.name} · {info.label}</span>
                    <div className="flex gap-1">
                      {info.cards.map((c) => <PlayingCardTile key={c.id} card={c} size="xs" />)}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {isHost && (
              <button
                type="button"
                onClick={() => dispatchAction('NEXT_HAND')}
                className="btn-primary text-xs py-2.5 px-6"
              >
                <Sparkles className="w-4 h-4" /> Próxima Mão
              </button>
            )}
          </div>
        )}
      </div>

      {/* Private Hole Cards & Betting Actions */}
      {!isSpectator && myPub && !myPub.eliminated && (
        <div className="surface-card p-3 sm:p-4 space-y-2.5 border-2 border-[#7C3AED]/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold uppercase text-[#6D28D9] dark:text-[#C084FC]">
                Sua Mão ({myPub.chips}🪙)
              </span>
              {myEval && !hideHole && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold">
                  {myEval.label}
                </span>
              )}
            </div>
            <button type="button" onClick={() => setHideHole((v) => !v)} className="btn-ghost text-xs py-1 px-2.5">
              {hideHole ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="flex justify-center gap-2.5">
            {myHole.map((c) => (
              <PlayingCardTile key={c.id} card={c} faceDown={hideHole} size="md" />
            ))}
          </div>

          {isMyTurn && (
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => dispatchAction('FOLD')}
                  className="btn-ghost text-rose-500 text-xs py-2.5 px-4"
                >
                  Correr
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playSfx('card');
                    dispatchAction('CHECK_OR_CALL');
                  }}
                  className="btn-emerald text-xs py-2.5 px-5"
                >
                  {toCall === 0 ? 'Mesa (Check)' : `Pagar ${Math.min(toCall, myPub.chips)}`}
                </button>
                {maxTotal > publicState.currentBet && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        playSfx('card');
                        dispatchAction('RAISE', { totalBet: raiseVal });
                      }}
                      className="btn-primary text-xs py-2.5 px-4"
                    >
                      Aumentar p/ {raiseVal}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playSfx('reveal');
                        dispatchAction('ALL_IN');
                      }}
                      className="px-4 py-2.5 rounded-2xl bg-amber-500 text-zinc-950 font-black text-xs"
                    >
                      ALL-IN ({maxTotal})
                    </button>
                  </>
                )}
              </div>

              {maxTotal > minTotalRaise && (
                <div className="max-w-sm mx-auto flex items-center gap-2">
                  <input
                    type="range"
                    min={minTotalRaise}
                    max={maxTotal}
                    step={publicState.smallBlind}
                    value={raiseVal}
                    onChange={(e) => setRaiseVal(Number(e.target.value))}
                    className="flex-1 accent-[#7C3AED]"
                  />
                  <button
                    type="button"
                    onClick={() => setRaiseVal(Math.min(maxTotal, Math.max(minTotalRaise, publicState.currentBet + publicState.pot)))}
                    className="text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-100 dark:bg-white/10"
                  >
                    Pote
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <ActionLogFeed entries={publicState.log || []} maxItems={6} />
    </div>
  );
};

const PokerLocalMode: React.FC<LocalGameRenderProps> = ({ onExit }) => {
  const [rules, setRules] = useState<Record<string, unknown>>(() =>
    getDefaultHouseRules(HOUSE_RULES_SCHEMA)
  );
  const [players, setPlayers] = useState<HubRoomPlayer[]>([]);
  const [pub, setPub] = useState<PokerPublicState | null>(null);
  const [secret, setSecret] = useState<PokerSecretState | null>(null);
  const [unlockedFor, setUnlockedFor] = useState<string | null>(null);

  const playersMap: Record<string, HubRoomPlayer> = {};
  players.forEach((p) => {
    playersMap[p.id] = p;
  });

  const startGame = (roster: HubRoomPlayer[]) => {
    setPlayers(roster);
    const snap = createPokerMatch(roster, rules, 0);
    setPub(snap.publicState);
    setSecret(snap.secretState || null);
    setUnlockedFor(null);
  };

  if (!pub || !secret) {
    return (
      <LocalPlayersSetup
        gameName="Poker Texas Hold'em"
        tagline="Blinds, Flop/Turn/River, avaliador automático de mãos e side pots!"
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
        score: pub.players[id]?.chips || 0,
      }))
      .sort((a, b) => b.score - a.score);
    return (
      <MatchPodiumCard
        title="Poker — Modo Local"
        winnerLabel={`${entries[0]?.name || 'Campeão'} Venceu!`}
        entries={entries}
        scoreSuffix="fichas"
        isHost
        isLocal
        onPlayAgain={() => startGame(players)}
        onReturn={onExit}
      />
    );
  }

  if (pub.phase !== 'SHOWDOWN' && unlockedFor !== pub.activePlayerId) {
    const curr = playersMap[pub.activePlayerId];
    return (
      <PassDeviceGate
        playerName={curr?.name || 'Jogador'}
        avatarIcon={curr?.avatarIcon}
        avatarColor={curr?.avatarColor}
        subtitle={`Pote: ${pub.pot} · Fase: ${pub.phase}. Os outros não olhem!`}
        actionLabel={`Sou ${curr?.name} — Ver minha mão`}
        onConfirm={() => setUnlockedFor(pub.activePlayerId)}
      />
    );
  }

  const curr = playersMap[pub.activePlayerId];
  const sp = pub.players[pub.activePlayerId];
  const myHole = secret.hands[pub.activePlayerId] || [];
  const toCall = sp ? Math.max(0, pub.currentBet - sp.betThisStreet) : 0;
  const myEval = myHole.length === 2 ? evaluateBestPokerHand([...myHole, ...pub.communityCards]) : null;

  const doAction = (t: 'FOLD' | 'CHECK_OR_CALL' | 'RAISE' | 'ALL_IN', total?: number) => {
    playSfx('card');
    const res = applyPokerAction(pub, secret, pub.activePlayerId, t, total, playersMap, 0);
    setPub(res.publicState);
    setSecret(res.secretState);
    setUnlockedFor(null);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-3">
      <CoachBanner
        stepLabel={`Mão ${pub.handNumber} · ${pub.phase} · Pote: ${pub.pot}`}
        title={pub.phase === 'SHOWDOWN' ? pub.showdownSummary || 'Showdown!' : `Vez de ${curr?.name} (${sp?.chips}🪙)`}
        tone={pub.phase === 'SHOWDOWN' ? 'emerald' : 'purple'}
        icon={<Spade className="w-4 h-4" />}
      />

      <div className="surface-card p-3.5 bg-emerald-900/15 border-emerald-500/30 text-center space-y-3">
        <div className="flex justify-center gap-1.5 flex-wrap">
          {[0, 1, 2, 3, 4].map((slot) =>
            pub.communityCards[slot] ? (
              <PlayingCardTile key={pub.communityCards[slot].id} card={pub.communityCards[slot]} size="sm" />
            ) : (
              <div key={slot} className="w-12 h-[68px] rounded-xl border-2 border-dashed border-emerald-500/30" />
            )
          )}
        </div>

        {pub.phase === 'SHOWDOWN' && (
          <button
            type="button"
            onClick={() => {
              const snap = applyNextPokerHand(pub, 0);
              setPub(snap.publicState);
              if (snap.secretState) setSecret(snap.secretState);
              setUnlockedFor(null);
            }}
            className="btn-primary text-xs py-2.5 px-6"
          >
            Próxima Mão
          </button>
        )}
      </div>

      {pub.phase !== 'SHOWDOWN' && (
        <div className="surface-card p-3.5 space-y-2.5 border-2 border-[#7C3AED]/30 text-center">
          {myEval && (
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold">
              {myEval.label}
            </span>
          )}
          <div className="flex justify-center gap-2.5">
            {myHole.map((c) => <PlayingCardTile key={c.id} card={c} size="md" />)}
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => doAction('FOLD')} className="btn-ghost text-rose-500 text-xs py-2.5 px-4">
              Correr
            </button>
            <button type="button" onClick={() => doAction('CHECK_OR_CALL')} className="btn-emerald text-xs py-2.5 px-5">
              {toCall === 0 ? 'Mesa (Check)' : `Pagar ${Math.min(toCall, sp.chips)}`}
            </button>
            <button type="button" onClick={() => doAction('RAISE', pub.currentBet + pub.minRaise)} className="btn-primary text-xs py-2.5 px-4">
              Aumentar ({pub.currentBet + pub.minRaise})
            </button>
            <button type="button" onClick={() => doAction('ALL_IN')} className="px-4 py-2.5 rounded-2xl bg-amber-500 text-zinc-950 font-black text-xs">
              ALL-IN
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const pokerPlugin: HubGamePlugin<PokerPublicState, PokerPrivateState, PokerSecretState> = {
  id: 'poker',
  manifest: {
    id: 'poker',
    name: "Poker Texas Hold'em",
    tagline: 'Blinds, apostas, side pots e avaliador automático',
    description:
      'Jogue Texas Hold’em com 2 a 8 amigos: blinds progressivos, Pré-Flop, Flop, Turn, River, divisão automática de potes laterais e mãos privadas.',
    minPlayers: 2,
    maxPlayers: 8,
    avgDuration: '20–45 min',
    accentGradient: 'from-[#18181B] via-[#10B981] to-[#7C3AED]',
    badgeText: 'Estratégia',
    path: '/games/poker/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'cards',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Cada jogador recebe 2 cartas ocultas e combina com até 5 cartas comunitárias na mesa.',
      'As rodadas seguem Pré-Flop, Flop (3 cartas), Turn (4ª) e River (5ª).',
      'Blinds sobem automaticamente conforme a configuração da sala.',
      'O avaliador escolhe automaticamente a melhor mão de 5 cartas e divide side pots em All-In.',
    ],
  },
  houseRulesSchema: HOUSE_RULES_SCHEMA,
  async init({ players, houseRules, serverOffset, setState }) {
    await setState(createPokerMatch(players, houseRules, serverOffset));
  },
  async onAction(ctx, action) {
    const { room, publicState, secretState, serverOffset } = ctx;
    if (!secretState) return;
    const isHost = room.meta.hostId === action.senderId;
    const playersMap = room.players || {};

    const commit = async (res: ReturnType<typeof applyPokerAction>) => {
      await ctx.updateAllPrivate(res.privateByPlayer);
      await ctx.updateSecret(res.secretState);
      await ctx.updatePublic(res.publicState);
    };

    switch (action.type) {
      case 'FOLD':
      case 'CHECK_OR_CALL':
      case 'RAISE':
      case 'ALL_IN':
        await commit(
          applyPokerAction(
            publicState,
            secretState,
            action.senderId,
            action.type,
            action.payload?.totalBet ? Number(action.payload.totalBet) : undefined,
            playersMap,
            serverOffset
          )
        );
        break;
      case 'NEXT_HAND':
        if (!isHost) return;
        {
          const snap = applyNextPokerHand(publicState, serverOffset);
          if (snap.privateByPlayer) await ctx.updateAllPrivate(snap.privateByPlayer);
          if (snap.secretState) await ctx.updateSecret(snap.secretState);
          await ctx.updatePublic(snap.publicState);
        }
        break;
      case 'PLAY_AGAIN':
        if (!isHost) return;
        {
          const roster = Object.values(playersMap).filter((p) => p.role !== 'spectator');
          const snap = createPokerMatch(roster, room.houseRules?.poker || {}, serverOffset);
          if (snap.privateByPlayer) await ctx.updateAllPrivate(snap.privateByPlayer);
          if (snap.secretState) await ctx.updateSecret(snap.secretState);
          await ctx.updatePublic(snap.publicState);
        }
        break;
    }
  },
  render: PokerOnlineView,
  renderLocal: PokerLocalMode,
};

export default pokerPlugin;
