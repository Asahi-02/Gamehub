import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Coins,
  Eye,
  EyeOff,
  HelpCircle,
  Shield,
  Skull,
  Swords,
} from 'lucide-react';
import {
  ActionLogFeed,
  CoachBanner,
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
  applyChallenge,
  applyChooseLoseInfluence,
  applyDeclareAction,
  applyDeclareBlock,
  applyFinishExchange,
  applyPassResponse,
  COUP_ACTIONS,
  COUP_ROLES,
  createCoupMatch,
  type CoupActionType,
  type CoupPrivateState,
  type CoupPublicState,
  type CoupRole,
  type CoupSecretState,
} from './coupEngine';

const HOUSE_RULES_SCHEMA: HouseRuleField[] = [
  {
    key: 'challengeWindowSec',
    label: 'Janela de Contestação / Bloqueio',
    type: 'select',
    defaultValue: 12,
    options: [
      { value: 8, label: '8s (Rápido)' },
      { value: 12, label: '12s (Padrão)' },
      { value: 15, label: '15s' },
      { value: 20, label: '20s (Calmo)' },
    ],
  },
  {
    key: 'startingCoins',
    label: 'Moedas Iniciais',
    type: 'select',
    defaultValue: 2,
    options: [
      { value: 2, label: '2 moedas (Clássico)' },
      { value: 3, label: '3 moedas (Acelerado)' },
    ],
  },
];

const CheatSheet: React.FC = () => {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full px-3.5 py-2 flex items-center justify-between text-xs font-extrabold text-slate-600 dark:text-slate-300"
      >
        <span className="inline-flex items-center gap-1.5">
          <HelpCircle className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#C084FC]" />
          Cola de Papéis (5 influências)
        </span>
        <span>{open ? 'Ocultar' : 'Mostrar'}</span>
      </button>
      {open && (
        <div className="px-3 pb-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-1.5">
          {(Object.keys(COUP_ROLES) as CoupRole[]).map((r) => {
            const meta = COUP_ROLES[r];
            return (
              <div key={r} className={`rounded-xl border p-2 text-[11px] ${meta.badgeBg}`}>
                <p className="font-extrabold">{meta.name}</p>
                <p className="opacity-90">{meta.actionLabel}</p>
                <p className="opacity-75 text-[10px]">{meta.blockLabel}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const CoupOnlineView: React.FC<GameRenderProps<CoupPublicState, CoupPrivateState>> = ({
  room,
  uid,
  isHost,
  isSpectator,
  publicState,
  privateState,
  serverOffset,
  dispatchAction,
  returnToLobby,
}) => {
  const [hideHand, setHideHand] = useState(false);
  const [pendingTargetAction, setPendingTargetAction] = useState<CoupActionType | null>(null);
  const [keepIdx, setKeepIdx] = useState<number[]>([]);
  const prevPhaseRef = useRef<string | null>(null);

  const myPub = publicState?.players?.[uid];
  const isMyActionTurn = Boolean(
    publicState && !isSpectator && publicState.phase === 'CHOOSE_ACTION' && publicState.activePlayerId === uid
  );
  const mustLoseInfluence = Boolean(
    publicState && publicState.phase === 'CHOOSE_LOSE_INFLUENCE' && publicState.loseInfluenceTask?.playerId === uid
  );
  const mustExchange = Boolean(
    publicState && publicState.phase === 'EXCHANGE_CARDS' && publicState.exchangePlayerId === uid
  );
  const mustRespond = Boolean(
    publicState &&
      !isSpectator &&
      myPub &&
      !myPub.eliminated &&
      (publicState.phase === 'RESPONSE_WINDOW' || publicState.phase === 'BLOCK_WINDOW') &&
      !publicState.passedPlayerIds.includes(uid)
  );
  useTurnNotification(
    isMyActionTurn || mustLoseInfluence || mustExchange || mustRespond,
    'Sua vez no Coup'
  );

  useEffect(() => {
    if (!publicState) return;
    if (prevPhaseRef.current !== publicState.phase) {
      if (publicState.phase === 'RESPONSE_WINDOW' || publicState.phase === 'BLOCK_WINDOW') {
        playSfx('card');
      } else if (publicState.phase === 'CHOOSE_LOSE_INFLUENCE') {
        playSfx('wrong');
      } else if (publicState.phase === 'CHOOSE_ACTION') {
        setPendingTargetAction(null);
        setKeepIdx([]);
      }
      prevPhaseRef.current = publicState.phase;
    }
  }, [publicState?.phase]);

  if (!publicState) return null;

  const activePlayer = room.players?.[publicState.activePlayerId];
  const myCards = privateState?.cards || [];
  const exchangePool = privateState?.exchangePool || [];
  const mustCoup = Boolean(myPub && myPub.coins >= 10);

  if (publicState.phase === 'FINISHED') {
    const entries = publicState.playerOrder.map((id) => {
      const p = room.players?.[id];
      const cp = publicState.players[id];
      return {
        id,
        name: p?.name || 'Jogador',
        avatarIcon: p?.avatarIcon,
        avatarColor: p?.avatarColor,
        score: cp?.eliminated ? 0 : cp?.aliveCount || 0,
        subtitle: cp?.eliminated ? 'Eliminado' : `${cp?.coins || 0} moedas restantes`,
      };
    });
    const sorted = [...entries].sort((a, b) => b.score - a.score);
    const winnerLabel = `${sorted[0]?.name || 'Vencedor'} Sobreviveu!`;

    return (
      <MatchPodiumCard
        title={`Coup · ${publicState.round} Ações`}
        winnerLabel={winnerLabel}
        entries={sorted}
        scoreSuffix="cartas"
        isHost={isHost}
        matchResultPayload={{
          matchId: publicState.matchId,
          roomCode: room.meta.code,
          gameId: 'coup',
          gameName: 'Coup',
          winnerLabel,
          players: sorted.map((e) => ({
            uid: e.id,
            name: e.name,
            avatarIcon: e.avatarIcon || '🎭',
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

  const aliveTargets = publicState.playerOrder.filter(
    (id) => id !== uid && !publicState.players[id]?.eliminated
  );
  const pendingMeta = publicState.pendingAction
    ? COUP_ACTIONS[publicState.pendingAction.type]
    : null;
  const canBlockThis = Boolean(
    publicState.phase === 'RESPONSE_WINDOW' &&
      publicState.pendingAction &&
      pendingMeta &&
      myPub &&
      !myPub.eliminated &&
      publicState.pendingAction.actorId !== uid &&
      pendingMeta.blockRoles.length > 0 &&
      (publicState.pendingAction.type === 'foreign_aid' ||
        publicState.pendingAction.targetId === uid)
  );
  const canChallengeThis = Boolean(
    myPub &&
      !myPub.eliminated &&
      ((publicState.phase === 'RESPONSE_WINDOW' &&
        publicState.pendingAction?.claimedRole &&
        publicState.pendingAction.actorId !== uid) ||
        (publicState.phase === 'BLOCK_WINDOW' &&
          publicState.pendingBlock &&
          publicState.pendingBlock.blockerId !== uid))
  );

  return (
    <div className="max-w-5xl mx-auto space-y-2.5 sm:space-y-3">
      <CoachBanner
        stepLabel={`Turno ${publicState.round} · Baralho: ${publicState.deckCount} cartas`}
        title={
          publicState.phase === 'CHOOSE_ACTION'
            ? isMyActionTurn
              ? mustCoup
                ? 'Você tem 10+ moedas: Golpe de Estado OBRIGATÓRIO!'
                : 'Sua vez! Escolha uma ação (pode blefar!).'
              : `Vez de ${activePlayer?.name || 'jogador'}...`
            : publicState.phase === 'RESPONSE_WINDOW'
            ? publicState.lastEventBanner || 'Janela de Contestação'
            : publicState.phase === 'BLOCK_WINDOW'
            ? publicState.lastEventBanner || 'Bloqueio declarado!'
            : publicState.phase === 'CHOOSE_LOSE_INFLUENCE'
            ? mustLoseInfluence
              ? 'Escolha 1 influência sua para revelar/perder!'
              : publicState.loseInfluenceTask?.reason || 'Alguém está perdendo uma influência...'
            : mustExchange
            ? `Embaixador: mantenha exatamente ${myPub?.aliveCount || 2} carta(s)!`
            : 'Troca de cartas em andamento...'
        }
        tone={
          publicState.phase === 'CHOOSE_LOSE_INFLUENCE'
            ? 'amber'
            : publicState.phase === 'RESPONSE_WINDOW' || publicState.phase === 'BLOCK_WINDOW'
            ? 'amber'
            : 'purple'
        }
        icon={<Swords className="w-4 h-4" />}
        rightSlot={
          (publicState.phase === 'RESPONSE_WINDOW' || publicState.phase === 'BLOCK_WINDOW') &&
          publicState.challengeWindowSec > 0 ? (
            <SyncedTimer
              endsAt={publicState.turnEndsAt}
              pausedRemainingMs={publicState.pausedRemainingMs}
              durationSec={publicState.challengeWindowSec}
              serverOffset={serverOffset}
              compact
            />
          ) : undefined
        }
      />

      {/* Players Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {publicState.playerOrder.map((id) => {
          const p = room.players?.[id];
          const cp = publicState.players[id];
          const isTurn = publicState.phase === 'CHOOSE_ACTION' && publicState.activePlayerId === id;
          return (
            <div
              key={id}
              className={`rounded-2xl border-2 p-2.5 space-y-1.5 transition-all ${
                cp.eliminated
                  ? 'opacity-45 border-slate-300 dark:border-white/10 bg-slate-100 dark:bg-white/[0.02]'
                  : isTurn
                  ? 'border-emerald-500 bg-emerald-500/10 shadow-md'
                  : 'border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#14141C]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold text-xs truncate">
                  {p?.avatarIcon} {p?.name || 'Jogador'}
                </span>
                <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                  <Coins className="w-3 h-3" /> {cp.coins}
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {Array.from({ length: cp.aliveCount }).map((_, i) => (
                  <span
                    key={`alive_${i}`}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC] text-[10px] font-extrabold"
                  >
                    <Shield className="w-3 h-3" /> Oculta
                  </span>
                ))}
                {(cp.revealedCards || []).map((r, i) => (
                  <span
                    key={`rev_${i}`}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-rose-500/15 text-rose-600 dark:text-rose-300 text-[10px] font-extrabold line-through"
                  >
                    <Skull className="w-3 h-3" /> {COUP_ROLES[r].name}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* My Private Hand */}
      {!isSpectator && myPub && (
        <div className="surface-card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 border-2 border-[#7C3AED]/30">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-[11px] font-extrabold uppercase text-[#6D28D9] dark:text-[#C084FC]">
              Suas Influências ({myPub.coins}🪙)
            </span>
            {hideHand ? (
              <span className="text-xs font-bold text-slate-400">Cartas escondidas</span>
            ) : (
              myCards.map((r, idx) => (
                <div
                  key={`${r}_${idx}`}
                  className={`px-3.5 py-2 rounded-2xl border-2 text-xs font-extrabold shadow-sm ${COUP_ROLES[r].badgeBg}`}
                >
                  {COUP_ROLES[r].name}
                  <span className="block text-[10px] font-semibold opacity-80">
                    {COUP_ROLES[r].actionLabel}
                  </span>
                </div>
              ))
            )}
          </div>
          <button
            type="button"
            onClick={() => setHideHand((v) => !v)}
            className="btn-ghost text-xs py-1.5 px-3"
          >
            {hideHand ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {hideHand ? 'Mostrar' : 'Esconder'}
          </button>
        </div>
      )}

      {/* Action Panel */}
      <div className="surface-card p-3.5 sm:p-5 space-y-3">
        {publicState.phase === 'CHOOSE_ACTION' && isMyActionTurn && !pendingTargetAction && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {(Object.keys(COUP_ACTIONS) as CoupActionType[]).map((type) => {
              const meta = COUP_ACTIONS[type];
              const disabled =
                (myPub?.coins || 0) < meta.cost || (mustCoup && type !== 'coup');
              return (
                <button
                  key={type}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    if (meta.needsTarget) {
                      setPendingTargetAction(type);
                    } else {
                      playSfx('card');
                      dispatchAction('DECLARE_ACTION', { type });
                    }
                  }}
                  className="text-left rounded-2xl p-3 border-2 border-slate-200 dark:border-white/10 hover:border-[#7C3AED] bg-slate-50 dark:bg-white/[0.03] transition-all disabled:opacity-40 space-y-1"
                >
                  <p className="font-display font-bold text-xs sm:text-sm leading-tight">
                    {meta.label}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    {meta.shortDesc}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {publicState.phase === 'CHOOSE_ACTION' && isMyActionTurn && pendingTargetAction && (
          <div className="space-y-2.5 text-center">
            <p className="text-xs font-extrabold uppercase text-[#7C3AED] dark:text-[#C084FC]">
              Escolha o alvo de {COUP_ACTIONS[pendingTargetAction].label}:
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {aliveTargets.map((tid) => (
                <button
                  key={tid}
                  type="button"
                  onClick={() => {
                    playSfx('card');
                    dispatchAction('DECLARE_ACTION', { type: pendingTargetAction, targetId: tid });
                    setPendingTargetAction(null);
                  }}
                  className="btn-primary text-xs py-2.5 px-4"
                >
                  {room.players?.[tid]?.avatarIcon} {room.players?.[tid]?.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPendingTargetAction(null)}
                className="btn-ghost text-xs py-2.5 px-4"
              >
                Voltar
              </button>
            </div>
          </div>
        )}

        {(publicState.phase === 'RESPONSE_WINDOW' || publicState.phase === 'BLOCK_WINDOW') && (
          <div className="flex flex-col items-center gap-3 text-center">
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              {publicState.lastEventBanner}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {mustRespond && (
                <button
                  type="button"
                  onClick={() => dispatchAction('PASS_RESPONSE')}
                  className="btn-emerald text-xs sm:text-sm py-2.5 px-5"
                >
                  <Check className="w-4 h-4" /> Aceitar
                </button>
              )}
              {canChallengeThis && (
                <button
                  type="button"
                  onClick={() => dispatchAction('CHALLENGE')}
                  className="inline-flex items-center gap-1.5 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white font-extrabold text-xs sm:text-sm py-2.5 px-5 shadow-lg"
                >
                  <AlertTriangle className="w-4 h-4" /> Duvidar!
                </button>
              )}
              {canBlockThis &&
                pendingMeta?.blockRoles.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => dispatchAction('DECLARE_BLOCK', { claimedRole: role })}
                    className="btn-lilac text-xs sm:text-sm py-2.5 px-4"
                  >
                    <Shield className="w-4 h-4" /> Bloquear ({COUP_ROLES[role].name})
                  </button>
                ))}
              {isHost && (
                <button
                  type="button"
                  onClick={() => dispatchAction('FORCE_RESOLVE_WINDOW')}
                  className="btn-ghost text-xs py-2 px-3"
                >
                  Host: Resolver Agora
                </button>
              )}
            </div>
          </div>
        )}

        {publicState.phase === 'CHOOSE_LOSE_INFLUENCE' && mustLoseInfluence && (
          <div className="space-y-3 text-center">
            <p className="text-xs font-extrabold text-rose-500">
              {publicState.loseInfluenceTask?.reason}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              {myCards.map((r, idx) => (
                <button
                  key={`${r}_${idx}`}
                  type="button"
                  onClick={() => dispatchAction('CHOOSE_LOSE', { cardIndex: idx })}
                  className={`px-6 py-4 rounded-2xl border-2 font-extrabold text-sm hover:scale-105 transition-transform ${COUP_ROLES[r].badgeBg}`}
                >
                  Perder {COUP_ROLES[r].name}
                </button>
              ))}
            </div>
          </div>
        )}

        {publicState.phase === 'EXCHANGE_CARDS' && mustExchange && (
          <div className="space-y-3 text-center">
            <p className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
              Selecione exatamente {myPub?.aliveCount || 2} carta(s) para MANTER na sua mão:
            </p>
            <div className="flex flex-wrap justify-center gap-2.5">
              {exchangePool.map((r, idx) => {
                const selected = keepIdx.includes(idx);
                return (
                  <button
                    key={`${r}_${idx}`}
                    type="button"
                    onClick={() => {
                      if (selected) {
                        setKeepIdx(keepIdx.filter((i) => i !== idx));
                      } else if (keepIdx.length < (myPub?.aliveCount || 2)) {
                        setKeepIdx([...keepIdx, idx]);
                      }
                    }}
                    className={`px-5 py-3 rounded-2xl border-2 font-extrabold text-xs sm:text-sm transition-all ${
                      selected
                        ? 'border-emerald-500 bg-emerald-500/20 scale-105 shadow'
                        : COUP_ROLES[r].badgeBg
                    }`}
                  >
                    {selected ? '✓ ' : ''}
                    {COUP_ROLES[r].name}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={keepIdx.length !== (myPub?.aliveCount || 2)}
              onClick={() => dispatchAction('FINISH_EXCHANGE', { keptIndices: keepIdx })}
              className="btn-emerald text-xs sm:text-sm py-2.5 px-6"
            >
              Confirmar Troca
            </button>
          </div>
        )}
      </div>

      <CheatSheet />
      <ActionLogFeed entries={publicState.log || []} maxItems={8} />
    </div>
  );
};

// ==================== OFFLINE LOCAL MODE (PASS-AND-PLAY) ====================

const CoupLocalMode: React.FC<LocalGameRenderProps> = ({ onExit }) => {
  const [rules, setRules] = useState<Record<string, unknown>>(() =>
    getDefaultHouseRules(HOUSE_RULES_SCHEMA)
  );
  const [players, setPlayers] = useState<HubRoomPlayer[]>([]);
  const [pub, setPub] = useState<CoupPublicState | null>(null);
  const [secret, setSecret] = useState<CoupSecretState | null>(null);
  const [setupPeekIdx, setSetupPeekIdx] = useState(0);
  const [setupPeekOpen, setSetupPeekOpen] = useState(false);
  const [pendingTargetAction, setPendingTargetAction] = useState<CoupActionType | null>(null);
  const [unlockedPrivateFor, setUnlockedPrivateFor] = useState<string | null>(null);
  const [peekOwnHand, setPeekOwnHand] = useState(false);
  const [keepIdx, setKeepIdx] = useState<number[]>([]);

  const playersMap: Record<string, HubRoomPlayer> = {};
  players.forEach((p) => {
    playersMap[p.id] = p;
  });

  const startGame = (roster: HubRoomPlayer[]) => {
    setPlayers(roster);
    const snap = createCoupMatch(roster, rules, 0);
    setPub(snap.publicState);
    setSecret(snap.secretState || null);
    setSetupPeekIdx(0);
    setSetupPeekOpen(false);
    setPendingTargetAction(null);
    setUnlockedPrivateFor(null);
    setPeekOwnHand(false);
    setKeepIdx([]);
  };

  if (!pub || !secret) {
    return (
      <LocalPlayersSetup
        gameName="Coup"
        tagline="Um aparelho na mesa: cada um memoriza suas 2 cartas secretas e o sistema controla moedas, contestações e bloqueios!"
        minPlayers={2}
        maxPlayers={6}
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
        score: pub.players[id]?.eliminated ? 0 : pub.players[id]?.aliveCount || 0,
        subtitle: pub.players[id]?.eliminated ? 'Eliminado' : `${pub.players[id]?.coins} moedas`,
      }))
      .sort((a, b) => b.score - a.score);
    return (
      <MatchPodiumCard
        title="Coup — Modo Local"
        winnerLabel={`${entries[0]?.name || 'Vencedor'} Sobreviveu!`}
        entries={entries}
        scoreSuffix="cartas"
        isHost
        isLocal
        onPlayAgain={() => startGame(players)}
        onReturn={onExit}
      />
    );
  }

  // Initial secret card peek loop
  if (setupPeekIdx < pub.playerOrder.length) {
    const currUid = pub.playerOrder[setupPeekIdx];
    const curr = playersMap[currUid];
    if (!setupPeekOpen) {
      return (
        <PassDeviceGate
          playerName={curr?.name || 'Jogador'}
          avatarIcon={curr?.avatarIcon}
          avatarColor={curr?.avatarColor}
          subtitle="Memorize suas 2 cartas de influência iniciais. Os outros não olhem!"
          actionLabel={`Sou ${curr?.name || 'Jogador'} — Ver minhas cartas`}
          onConfirm={() => {
            playSfx('card');
            setSetupPeekOpen(true);
          }}
        />
      );
    }
    return (
      <div className="max-w-lg mx-auto surface-card p-6 text-center space-y-5 animate-card-flip">
        <p className="text-xs font-extrabold uppercase text-[#7C3AED] dark:text-[#C084FC]">
          Suas 2 Influências Secretas — {curr?.name}
        </p>
        <div className="flex justify-center gap-3">
          {(secret.hands[currUid] || []).map((r, i) => (
            <div key={i} className={`flex-1 rounded-2xl border-2 p-4 ${COUP_ROLES[r].badgeBg}`}>
              <p className="font-display font-bold text-xl">{COUP_ROLES[r].name}</p>
              <p className="text-[11px] mt-1">{COUP_ROLES[r].actionLabel}</p>
              <p className="text-[10px] opacity-75">{COUP_ROLES[r].blockLabel}</p>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setSetupPeekOpen(false);
            setSetupPeekIdx((i) => i + 1);
          }}
          className="btn-primary w-full py-3.5"
        >
          <Check className="w-5 h-5" />
          {setupPeekIdx + 1 >= pub.playerOrder.length ? 'Começar a Partida!' : 'Memorizei! Passar Aparelho'}
        </button>
      </div>
    );
  }

  // Private modal for losing influence when player has 2 cards
  if (pub.phase === 'CHOOSE_LOSE_INFLUENCE' && pub.loseInfluenceTask) {
    const tUid = pub.loseInfluenceTask.playerId;
    if (unlockedPrivateFor !== tUid) {
      return (
        <PassDeviceGate
          playerName={playersMap[tUid]?.name || 'Jogador'}
          avatarIcon={playersMap[tUid]?.avatarIcon}
          avatarColor={playersMap[tUid]?.avatarColor}
          subtitle={pub.loseInfluenceTask.reason}
          actionLabel={`Sou ${playersMap[tUid]?.name} — Escolher carta`}
          onConfirm={() => setUnlockedPrivateFor(tUid)}
        />
      );
    }
    return (
      <div className="max-w-lg mx-auto surface-card p-6 text-center space-y-4">
        <p className="text-sm font-extrabold text-rose-500">{pub.loseInfluenceTask.reason}</p>
        <div className="flex justify-center gap-3">
          {(secret.hands[tUid] || []).map((r, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                const res = applyChooseLoseInfluence(pub, secret, tUid, idx, playersMap);
                setPub(res.publicState);
                setSecret(res.secretState);
                setUnlockedPrivateFor(null);
              }}
              className={`px-6 py-4 rounded-2xl border-2 font-extrabold ${COUP_ROLES[r].badgeBg}`}
            >
              Perder {COUP_ROLES[r].name}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Private modal for Ambassador exchange
  if (pub.phase === 'EXCHANGE_CARDS' && pub.exchangePlayerId) {
    const exUid = pub.exchangePlayerId;
    if (unlockedPrivateFor !== exUid) {
      return (
        <PassDeviceGate
          playerName={playersMap[exUid]?.name || 'Jogador'}
          avatarIcon={playersMap[exUid]?.avatarIcon}
          avatarColor={playersMap[exUid]?.avatarColor}
          subtitle="Troca do Embaixador: escolha quais cartas manter em segredo!"
          actionLabel={`Sou ${playersMap[exUid]?.name} — Ver cartas`}
          onConfirm={() => {
            setKeepIdx([]);
            setUnlockedPrivateFor(exUid);
          }}
        />
      );
    }
    const pool = secret.exchangePools?.[exUid] || [];
    const need = pub.players[exUid]?.aliveCount || 2;
    return (
      <div className="max-w-lg mx-auto surface-card p-6 text-center space-y-4">
        <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
          Escolha exatamente {need} carta(s) para manter:
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {pool.map((r, idx) => {
            const sel = keepIdx.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  if (sel) setKeepIdx(keepIdx.filter((i) => i !== idx));
                  else if (keepIdx.length < need) setKeepIdx([...keepIdx, idx]);
                }}
                className={`px-4 py-3 rounded-2xl border-2 font-extrabold text-sm ${
                  sel ? 'border-emerald-500 bg-emerald-500/20' : COUP_ROLES[r].badgeBg
                }`}
              >
                {sel ? '✓ ' : ''}
                {COUP_ROLES[r].name}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          disabled={keepIdx.length !== need}
          onClick={() => {
            const res = applyFinishExchange(pub, secret, exUid, keepIdx, playersMap);
            setPub(res.publicState);
            setSecret(res.secretState);
            setUnlockedPrivateFor(null);
            setKeepIdx([]);
          }}
          className="btn-emerald w-full py-3"
        >
          Confirmar Troca
        </button>
      </div>
    );
  }

  const activePlayer = playersMap[pub.activePlayerId];
  const activePub = pub.players[pub.activePlayerId];
  const aliveOthers = pub.playerOrder.filter(
    (id) => id !== pub.activePlayerId && !pub.players[id]?.eliminated
  );
  const pendingMeta = pub.pendingAction ? COUP_ACTIONS[pub.pendingAction.type] : null;

  return (
    <div className="max-w-4xl mx-auto space-y-3">
      <CoachBanner
        stepLabel={`Turno ${pub.round} · Baralho: ${pub.deckCount}`}
        title={
          pub.phase === 'CHOOSE_ACTION'
            ? `Vez de ${activePlayer?.name} (${activePub?.coins}🪙)`
            : pub.lastEventBanner || 'Resolva a ação'
        }
        tone={pub.phase === 'RESPONSE_WINDOW' || pub.phase === 'BLOCK_WINDOW' ? 'amber' : 'purple'}
        icon={<Swords className="w-4 h-4" />}
      />

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {pub.playerOrder.map((id) => {
          const cp = pub.players[id];
          return (
            <div
              key={id}
              className={`rounded-2xl border-2 p-2.5 space-y-1 ${
                cp.eliminated
                  ? 'opacity-45 border-slate-300 dark:border-white/10'
                  : pub.activePlayerId === id && pub.phase === 'CHOOSE_ACTION'
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : 'border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#14141C]'
              }`}
            >
              <div className="flex justify-between text-xs font-bold">
                <span className="truncate">{playersMap[id]?.avatarIcon} {playersMap[id]?.name}</span>
                <span className="text-amber-600 dark:text-amber-400">{cp.coins}🪙</span>
              </div>
              <p className="text-[10px] font-semibold text-slate-500">
                {cp.aliveCount} oculta(s) {cp.revealedCards.length > 0 ? `· Perdeu: ${cp.revealedCards.map((r) => COUP_ROLES[r].name).join(', ')}` : ''}
              </p>
            </div>
          );
        })}
      </div>

      <div className="surface-card p-4 space-y-3">
        {pub.phase === 'CHOOSE_ACTION' && !pendingTargetAction && (
          <>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPeekOwnHand((v) => !v)}
                className="btn-ghost text-xs py-1.5 px-3"
              >
                <Eye className="w-3.5 h-3.5" />
                {peekOwnHand ? 'Esconder minhas cartas' : `Espiar cartas de ${activePlayer?.name}`}
              </button>
            </div>
            {peekOwnHand && (
              <div className="flex justify-center gap-2">
                {(secret.hands[pub.activePlayerId] || []).map((r, i) => (
                  <span key={i} className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold ${COUP_ROLES[r].badgeBg}`}>
                    {COUP_ROLES[r].name}
                  </span>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {(Object.keys(COUP_ACTIONS) as CoupActionType[]).map((type) => {
                const meta = COUP_ACTIONS[type];
                const disabled =
                  (activePub?.coins || 0) < meta.cost || ((activePub?.coins || 0) >= 10 && type !== 'coup');
                return (
                  <button
                    key={type}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setPeekOwnHand(false);
                      if (meta.needsTarget) setPendingTargetAction(type);
                      else {
                        const res = applyDeclareAction(pub, secret, pub.activePlayerId, type, null, playersMap, 0);
                        setPub(res.publicState);
                        setSecret(res.secretState);
                      }
                    }}
                    className="text-left rounded-2xl p-3 border-2 border-slate-200 dark:border-white/10 hover:border-[#7C3AED] disabled:opacity-40"
                  >
                    <p className="font-bold text-xs">{meta.label}</p>
                    <p className="text-[10px] text-slate-500">{meta.shortDesc}</p>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {pub.phase === 'CHOOSE_ACTION' && pendingTargetAction && (
          <div className="space-y-2 text-center">
            <p className="text-xs font-extrabold">Alvo de {COUP_ACTIONS[pendingTargetAction].label}:</p>
            <div className="flex flex-wrap justify-center gap-2">
              {aliveOthers.map((tid) => (
                <button
                  key={tid}
                  type="button"
                  onClick={() => {
                    const res = applyDeclareAction(pub, secret, pub.activePlayerId, pendingTargetAction, tid, playersMap, 0);
                    setPub(res.publicState);
                    setSecret(res.secretState);
                    setPendingTargetAction(null);
                  }}
                  className="btn-primary text-xs py-2 px-4"
                >
                  {playersMap[tid]?.name}
                </button>
              ))}
              <button type="button" onClick={() => setPendingTargetAction(null)} className="btn-ghost text-xs py-2 px-4">
                Voltar
              </button>
            </div>
          </div>
        )}

        {(pub.phase === 'RESPONSE_WINDOW' || pub.phase === 'BLOCK_WINDOW') && (
          <div className="space-y-3 text-center">
            <p className="text-sm font-bold">{pub.lastEventBanner}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const res = applyPassResponse(pub, secret, pub.activePlayerId, playersMap, true);
                  setPub(res.publicState);
                  setSecret(res.secretState);
                }}
                className="btn-emerald text-xs py-2.5 px-5"
              >
                Ninguém Contestou — Resolver
              </button>
            </div>

            {((pub.phase === 'RESPONSE_WINDOW' && pub.pendingAction?.claimedRole) || pub.phase === 'BLOCK_WINDOW') && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-rose-500">Quem quer DUVIDAR?</p>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {pub.playerOrder
                    .filter(
                      (id) =>
                        !pub.players[id]?.eliminated &&
                        id !== (pub.phase === 'BLOCK_WINDOW' ? pub.pendingBlock?.blockerId : pub.pendingAction?.actorId)
                    )
                    .map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          const res = applyChallenge(pub, secret, id, playersMap);
                          setPub(res.publicState);
                          setSecret(res.secretState);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-rose-500 text-white text-xs font-extrabold"
                      >
                        {playersMap[id]?.name} duvida!
                      </button>
                    ))}
                </div>
              </div>
            )}

            {pub.phase === 'RESPONSE_WINDOW' && pendingMeta && pendingMeta.blockRoles.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-[#7C3AED] dark:text-[#C084FC]">Alguém quer BLOQUEAR?</p>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {(pub.pendingAction?.type === 'foreign_aid'
                    ? aliveOthers
                    : pub.pendingAction?.targetId
                    ? [pub.pendingAction.targetId]
                    : []
                  ).map((bid) =>
                    pendingMeta.blockRoles.map((role) => (
                      <button
                        key={`${bid}_${role}`}
                        type="button"
                        onClick={() =>
                          setPub(applyDeclareBlock(pub, secret, bid, role, playersMap, 0))
                        }
                        className="btn-lilac text-[11px] py-1.5 px-3"
                      >
                        {playersMap[bid]?.name} bloqueia ({COUP_ROLES[role].name})
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <CheatSheet />
    </div>
  );
};

export const coupPlugin: HubGamePlugin<CoupPublicState, CoupPrivateState, CoupSecretState> = {
  id: 'coup',
  manifest: {
    id: 'coup',
    name: 'Coup',
    tagline: 'Blefe, política e eliminação relâmpago',
    description:
      'Cada jogador tem 2 influências secretas e pode alegar qualquer personagem! Duvide, bloqueie, dê Golpe de Estado e seja o último sobrevivente.',
    minPlayers: 2,
    maxPlayers: 6,
    avgDuration: '10–20 min',
    accentGradient: 'from-[#18181B] via-[#EC4899] to-[#7C3AED]',
    badgeText: 'Blefe Rápido',
    path: '/games/coup/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'deduction',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Cada jogador começa com 2 cartas secretas (influências) e 2 moedas.',
      'No seu turno, você pode usar qualquer ação — mesmo SEM ter a carta! Os rivais podem "Duvidar!".',
      'Se alguém provar que tinha a carta, ela é trocada automaticamente no baralho e quem duvidou perde 1 influência.',
      'Com 10 ou mais moedas, você é obrigado a dar um Golpe de Estado (7 moedas, incontestável).',
    ],
  },
  houseRulesSchema: HOUSE_RULES_SCHEMA,
  async init({ players, houseRules, serverOffset, setState }) {
    const snap = createCoupMatch(players, houseRules, serverOffset);
    await setState(snap);
  },
  async onAction(ctx, action) {
    const { room, publicState, secretState, serverOffset } = ctx;
    if (!secretState) return;
    const isHost = room.meta.hostId === action.senderId;
    const playersMap = room.players || {};
    const rules = room.houseRules?.coup || {};

    const commit = async (res: {
      publicState: CoupPublicState;
      secretState: CoupSecretState;
      privateByPlayer?: Record<string, CoupPrivateState>;
    }) => {
      if (res.privateByPlayer) await ctx.updateAllPrivate(res.privateByPlayer);
      await ctx.updateSecret(res.secretState);
      await ctx.updatePublic(res.publicState);
    };

    switch (action.type) {
      case 'DECLARE_ACTION': {
        const type = action.payload?.type as CoupActionType;
        const targetId = action.payload?.targetId ? String(action.payload.targetId) : null;
        await commit(applyDeclareAction(publicState, secretState, action.senderId, type, targetId, playersMap, serverOffset));
        break;
      }
      case 'PASS_RESPONSE': {
        await commit(applyPassResponse(publicState, secretState, action.senderId, playersMap, false));
        break;
      }
      case 'FORCE_RESOLVE_WINDOW': {
        if (!isHost) return;
        await commit(applyPassResponse(publicState, secretState, action.senderId, playersMap, true));
        break;
      }
      case 'DECLARE_BLOCK': {
        const role = action.payload?.claimedRole as CoupRole;
        const nextPub = applyDeclareBlock(publicState, secretState, action.senderId, role, playersMap, serverOffset);
        await ctx.updatePublic(nextPub);
        break;
      }
      case 'CHALLENGE': {
        await commit(applyChallenge(publicState, secretState, action.senderId, playersMap));
        break;
      }
      case 'CHOOSE_LOSE': {
        const idx = Number(action.payload?.cardIndex ?? 0);
        await commit(applyChooseLoseInfluence(publicState, secretState, action.senderId, idx, playersMap));
        break;
      }
      case 'FINISH_EXCHANGE': {
        const kept = (action.payload?.keptIndices || []) as number[];
        await commit(applyFinishExchange(publicState, secretState, action.senderId, kept, playersMap));
        break;
      }
      case 'PLAY_AGAIN': {
        if (!isHost) return;
        const roster = Object.values(playersMap).filter((p) => p.role !== 'spectator');
        const snap = createCoupMatch(roster, rules, serverOffset);
        await commit({
          publicState: snap.publicState,
          secretState: snap.secretState!,
          privateByPlayer: snap.privateByPlayer,
        });
        break;
      }
    }
  },
  render: CoupOnlineView,
  renderLocal: CoupLocalMode,
};

export default coupPlugin;
