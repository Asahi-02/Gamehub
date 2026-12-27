import React, { useState } from 'react';
import { Flame, ShieldAlert, Sparkles } from 'lucide-react';
import {
  ActionLogFeed,
  CardHandFan,
  CoachBanner,
  getDefaultHouseRules,
  LocalPlayersSetup,
  MatchPodiumCard,
  PassDeviceGate,
  PlayingCardTile,
  playSfx,
  useTurnNotification,
  type GameRenderProps,
  type HouseRuleField,
  type HubGamePlugin,
  type HubRoomPlayer,
  type HubTeam,
  type LocalGameRenderProps,
} from '@hub/game-sdk';
import {
  applyCallTruco,
  applyMaoDe11Decision,
  applyNextTrucoHand,
  applyPlayTrucoCard,
  applyRespondTruco,
  createTrucoMatch,
  getNextTrucoStake,
  type TrucoPrivateState,
  type TrucoPublicState,
  type TrucoSecretState,
} from './trucoEngine';

const HOUSE_RULES_SCHEMA: HouseRuleField[] = [
  {
    key: 'variant',
    label: 'Variante',
    type: 'select',
    defaultValue: 'paulista',
    options: [
      { value: 'paulista', label: 'Truco Paulista (Vira / manilha variável)' },
      { value: 'mineiro', label: 'Truco Mineiro (Manilhas fixas)' },
    ],
  },
  {
    key: 'targetPoints',
    label: 'Meta de Pontos',
    type: 'select',
    defaultValue: 12,
    options: [
      { value: 12, label: '12 pontos (Clássico)' },
      { value: 6, label: '6 pontos (Rápido)' },
    ],
  },
  {
    key: 'ironHandEnabled',
    label: 'Mão de Ferro no 11×11',
    description: 'Todos jogam com cartas às cegas quando empata em 11×11.',
    type: 'boolean',
    defaultValue: true,
  },
];

const TrucoOnlineView: React.FC<
  GameRenderProps<TrucoPublicState, TrucoPrivateState>
> = ({ room, uid, isHost, isSpectator, publicState, privateState, dispatchAction, returnToLobby }) => {
  const [playCovered, setPlayCovered] = useState(false);

  const myTeamId = publicState?.playerTeams?.[uid];
  const isMyTurn = Boolean(
    publicState && !isSpectator && publicState.phase === 'PLAYING' && publicState.activePlayerId === uid
  );
  const mustAnswerTruco = Boolean(
    publicState && publicState.phase === 'TRUCO_RESPONSE' && publicState.pendingTruco?.targetTeamId === myTeamId
  );
  const mustDecide11 = Boolean(
    publicState && publicState.phase === 'MAO_DE_11_DECIDE' && publicState.maoDe11TeamId === myTeamId
  );
  useTurnNotification(isMyTurn || mustAnswerTruco || mustDecide11, 'Sua vez no Truco');

  if (!publicState) return null;

  const myHand = privateState?.hand || [];
  const activePlayer = room.players?.[publicState.activePlayerId];
  const nextStake = getNextTrucoStake(publicState.stake, publicState.variant);
  const canCallTruco =
    !isSpectator &&
    publicState.phase === 'PLAYING' &&
    !publicState.isIronHand &&
    !publicState.maoDe11TeamId &&
    publicState.lastTrucoByTeamId !== myTeamId &&
    Boolean(nextStake);

  if (publicState.phase === 'FINISHED') {
    const entries = publicState.teams.map((t) => ({
      id: t.id,
      name: t.name,
      avatarIcon: '🃏',
      avatarColor: t.color,
      score: publicState.scores[t.id] || 0,
    }));
    const sorted = [...entries].sort((a, b) => b.score - a.score);
    const winnerLabel = `${sorted[0]?.name || 'Equipe'} Venceu!`;

    return (
      <MatchPodiumCard
        title={`Truco ${publicState.variant === 'mineiro' ? 'Mineiro' : 'Paulista'}`}
        winnerLabel={winnerLabel}
        entries={entries}
        scoreSuffix="pts"
        isHost={isHost}
        matchResultPayload={{
          matchId: publicState.matchId,
          roomCode: room.meta.code,
          gameId: 'truco',
          gameName: 'Truco',
          winnerLabel,
          players: publicState.playerOrder.map((id) => {
            const p = room.players?.[id];
            const tid = publicState.playerTeams[id];
            return {
              uid: id,
              name: p?.name || 'Jogador',
              avatarIcon: p?.avatarIcon || '🃏',
              avatarColor: p?.avatarColor || '#7C3AED',
              score: publicState.scores[tid] || 0,
              won: tid === sorted[0]?.id,
            };
          }),
        }}
        onPlayAgain={() => dispatchAction('PLAY_AGAIN')}
        onReturn={returnToLobby}
      />
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-2.5 sm:space-y-3">
      <CoachBanner
        stepLabel={`Mão ${publicState.handNumber} · Vale ${publicState.stake} pt${publicState.stake > 1 ? 's' : ''} · ${publicState.variant === 'mineiro' ? 'Mineiro' : 'Paulista'}`}
        title={
          publicState.phase === 'MAO_DE_11_DECIDE'
            ? mustDecide11
              ? 'Mão de 11! Jogar valendo 3 ou correr?'
              : 'Decisão de Mão de 11...'
            : publicState.phase === 'TRUCO_RESPONSE'
            ? mustAnswerTruco
              ? `Pediram ${publicState.pendingTruco?.newStake}! Aceita, aumenta ou corre?`
              : 'Aguardando resposta ao pedido...'
            : publicState.phase === 'HAND_RESULT'
            ? publicState.lastHandSummary || 'Fim da mão!'
            : isMyTurn
            ? 'Sua vez! Jogue uma carta ou peça Truco!'
            : `Vez de ${activePlayer?.name || 'jogador'}...`
        }
        tone={
          publicState.phase === 'TRUCO_RESPONSE' || publicState.isIronHand
            ? 'amber'
            : publicState.phase === 'HAND_RESULT'
            ? 'emerald'
            : 'purple'
        }
        icon={<Flame className="w-4 h-4" />}
      />

      {/* Scoreboard & Trick Pips */}
      <div className="grid grid-cols-2 gap-2">
        {publicState.teams.map((t) => (
          <div
            key={t.id}
            className="rounded-2xl border-2 px-3 py-2 flex items-center justify-between bg-white dark:bg-[#14141C]"
            style={{ borderColor: t.color }}
          >
            <div className="min-w-0">
              <p className="font-display font-bold text-xs sm:text-sm truncate">{t.name}</p>
              <div className="flex gap-1 mt-0.5">
                {[0, 1, 2].map((ti) => {
                  const w = publicState.trickWinners[ti];
                  return (
                    <span
                      key={ti}
                      className={`w-2.5 h-2.5 rounded-full ${
                        w === t.id
                          ? 'bg-emerald-500'
                          : w === 'TIE'
                          ? 'bg-amber-400'
                          : 'bg-slate-200 dark:bg-white/15'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
            <span className="font-display font-bold text-2xl tabular-nums">
              {publicState.scores[t.id] || 0}
              <span className="text-[11px] text-slate-400">/{publicState.targetPoints}</span>
            </span>
          </div>
        ))}
      </div>

      {/* Table + Vira */}
      <div className="surface-card p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          {publicState.variant === 'paulista' && publicState.vira ? (
            <div className="flex items-center gap-2">
              <PlayingCardTile card={publicState.vira} size="xs" />
              <div>
                <p className="text-[10px] font-extrabold uppercase text-slate-400">Vira</p>
                <p className="font-bold text-[#7C3AED] dark:text-[#C084FC]">
                  Manilha: {publicState.manilhaRank} (♦&lt;♠&lt;♥&lt;♣)
                </p>
              </div>
            </div>
          ) : (
            <span className="font-bold text-[#7C3AED] dark:text-[#C084FC]">
              Manilhas fixas: 7♦ &lt; A♠ &lt; 7♥ &lt; 4♣
            </span>
          )}
          <span className="px-3 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-extrabold">
            Vale {publicState.stake} pt{publicState.stake > 1 ? 's' : ''}
          </span>
        </div>

        <div className="rounded-2xl bg-emerald-900/10 dark:bg-emerald-950/30 border border-emerald-500/25 p-3 min-h-[112px] flex flex-wrap justify-center items-center gap-3">
          {(publicState.currentPlays || []).length === 0 ? (
            <p className="text-xs text-slate-400 italic py-6">Aguardando primeira carta da vaza...</p>
          ) : (
            (publicState.currentPlays || []).map((pl) => (
              <div key={pl.playerId} className="flex flex-col items-center gap-1">
                <PlayingCardTile card={pl.card} faceDown={pl.faceDown} size="sm" />
                <span className="text-[10px] font-bold">{room.players?.[pl.playerId]?.name}</span>
              </div>
            ))
          )}
        </div>

        {publicState.phase === 'MAO_DE_11_DECIDE' && mustDecide11 && (
          <div className="flex justify-center gap-2">
            <button type="button" onClick={() => dispatchAction('MAO_DE_11_DECISION', { play: true })} className="btn-emerald text-xs py-2.5 px-5">
              Jogar (vale 3)
            </button>
            <button type="button" onClick={() => dispatchAction('MAO_DE_11_DECISION', { play: false })} className="btn-ghost text-rose-500 text-xs py-2.5 px-5">
              Correr (+1 rival)
            </button>
          </div>
        )}

        {publicState.phase === 'TRUCO_RESPONSE' && mustAnswerTruco && publicState.pendingTruco && (
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => dispatchAction('RESPOND_TRUCO', { decision: 'ACCEPT' })} className="btn-emerald text-xs py-2.5 px-5">
              Aceitar ({publicState.pendingTruco.newStake})
            </button>
            {getNextTrucoStake(publicState.pendingTruco.newStake, publicState.variant) && (
              <button type="button" onClick={() => dispatchAction('RESPOND_TRUCO', { decision: 'RAISE' })} className="btn-primary text-xs py-2.5 px-5">
                Pedir {getNextTrucoStake(publicState.pendingTruco.newStake, publicState.variant)}!
              </button>
            )}
            <button type="button" onClick={() => dispatchAction('RESPOND_TRUCO', { decision: 'FOLD' })} className="btn-ghost text-rose-500 text-xs py-2.5 px-5">
              Correr
            </button>
          </div>
        )}

        {publicState.phase === 'HAND_RESULT' && (
          <div className="text-center space-y-2">
            <p className="font-bold text-sm">{publicState.lastHandSummary}</p>
            {isHost && (
              <button type="button" onClick={() => dispatchAction('NEXT_HAND')} className="btn-primary text-xs py-2.5 px-6">
                <Sparkles className="w-4 h-4" /> Próxima Mão
              </button>
            )}
          </div>
        )}
      </div>

      {/* Private Hand */}
      {!isSpectator && (publicState.phase === 'PLAYING' || publicState.phase === 'TRUCO_RESPONSE' || publicState.phase === 'MAO_DE_11_DECIDE') && (
        <div className="surface-card p-3 space-y-2 border-2 border-[#7C3AED]/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase text-[#6D28D9] dark:text-[#C084FC]">
              {publicState.isIronHand ? 'Mão de Ferro (Às Cegas!)' : `Sua Mão (${myHand.length})`}
            </span>
            <div className="flex gap-1.5">
              {publicState.trickIndex > 0 && isMyTurn && (
                <button
                  type="button"
                  onClick={() => setPlayCovered((v) => !v)}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-xl border ${
                    playCovered ? 'bg-zinc-900 text-white border-zinc-700' : 'bg-slate-100 dark:bg-white/5 border-transparent'
                  }`}
                >
                  {playCovered ? 'Coberta ON' : 'Jogar Coberta'}
                </button>
              )}
              {canCallTruco && (
                <button
                  type="button"
                  onClick={() => {
                    playSfx('reveal');
                    dispatchAction('CALL_TRUCO');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-amber-500 hover:bg-amber-600 text-zinc-950 font-black text-xs shadow"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  {nextStake === 3 || nextStake === 4 ? 'TRUCO!' : `PEDIR ${nextStake}!`}
                </button>
              )}
            </div>
          </div>

          <CardHandFan
            cards={myHand}
            faceDown={publicState.isIronHand}
            size="md"
            onCardClick={(c) => {
              if (!isMyTurn) return;
              playSfx('card');
              dispatchAction('PLAY_CARD', { cardId: c.id, faceDown: playCovered });
              setPlayCovered(false);
            }}
          />
        </div>
      )}

      <ActionLogFeed entries={publicState.log || []} maxItems={6} />
    </div>
  );
};

const TrucoLocalMode: React.FC<LocalGameRenderProps> = ({ onExit }) => {
  const [rules, setRules] = useState<Record<string, unknown>>(() =>
    getDefaultHouseRules(HOUSE_RULES_SCHEMA)
  );
  const [players, setPlayers] = useState<HubRoomPlayer[]>([]);
  const [pub, setPub] = useState<TrucoPublicState | null>(null);
  const [secret, setSecret] = useState<TrucoSecretState | null>(null);
  const [unlockedFor, setUnlockedFor] = useState<string | null>(null);

  const playersMap: Record<string, HubRoomPlayer> = {};
  players.forEach((p) => {
    playersMap[p.id] = p;
  });

  const startGame = (roster: HubRoomPlayer[], teams: HubTeam[]) => {
    setPlayers(roster);
    const snap = createTrucoMatch(roster, teams, rules);
    setPub(snap.publicState);
    setSecret(snap.secretState || null);
    setUnlockedFor(null);
  };

  if (!pub || !secret) {
    return (
      <LocalPlayersSetup
        gameName="Truco Paulista & Mineiro"
        tagline="Suporte a 1v1 e 2v2, vira/manilhas, Truco/6/9/12, Mão de 11 e Mão de Ferro!"
        minPlayers={2}
        maxPlayers={4}
        supportsTeams
        houseRulesSchema={HOUSE_RULES_SCHEMA}
        houseRules={rules}
        onChangeHouseRules={setRules}
        onStart={startGame}
        onCancel={onExit}
      />
    );
  }

  if (pub.phase === 'FINISHED') {
    const entries = pub.teams.map((t) => ({
      id: t.id,
      name: t.name,
      avatarIcon: '🃏',
      avatarColor: t.color,
      score: pub.scores[t.id] || 0,
    }));
    const sorted = [...entries].sort((a, b) => b.score - a.score);
    return (
      <MatchPodiumCard
        title="Truco — Modo Local"
        winnerLabel={`${sorted[0]?.name || 'Equipe'} Venceu!`}
        entries={entries}
        scoreSuffix="pts"
        isHost
        isLocal
        onPlayAgain={() => startGame(players, pub.teams)}
        onReturn={onExit}
      />
    );
  }

  if (pub.phase === 'PLAYING' && unlockedFor !== pub.activePlayerId && !pub.isIronHand) {
    const curr = playersMap[pub.activePlayerId];
    return (
      <PassDeviceGate
        playerName={curr?.name || 'Jogador'}
        avatarIcon={curr?.avatarIcon}
        avatarColor={curr?.avatarColor}
        subtitle={`Mão valendo ${pub.stake} pt${pub.stake > 1 ? 's' : ''}. Os outros não olhem!`}
        actionLabel={`Sou ${curr?.name} — Ver minhas cartas`}
        onConfirm={() => setUnlockedFor(pub.activePlayerId)}
      />
    );
  }

  const curr = playersMap[pub.activePlayerId];
  const myTeamId = pub.playerTeams[pub.activePlayerId];
  const myHand = secret.hands[pub.activePlayerId] || [];
  const nextStake = getNextTrucoStake(pub.stake, pub.variant);

  return (
    <div className="max-w-3xl mx-auto space-y-3">
      <CoachBanner
        stepLabel={`Mão ${pub.handNumber} · Vale ${pub.stake} · ${pub.teams[0].name} ${pub.scores[pub.teams[0].id] || 0}×${pub.scores[pub.teams[1].id] || 0} ${pub.teams[1].name}`}
        title={
          pub.phase === 'TRUCO_RESPONSE'
            ? `Pediram ${pub.pendingTruco?.newStake}! Resposta do rival:`
            : pub.phase === 'HAND_RESULT'
            ? pub.lastHandSummary || 'Fim da mão'
            : pub.phase === 'MAO_DE_11_DECIDE'
            ? 'Mão de 11! Jogar valendo 3 ou correr?'
            : `Vez de ${curr?.name}`
        }
        tone={pub.phase === 'TRUCO_RESPONSE' ? 'amber' : pub.phase === 'HAND_RESULT' ? 'emerald' : 'purple'}
        icon={<Flame className="w-4 h-4" />}
      />

      <div className="surface-card p-3.5 space-y-3">
        {pub.variant === 'paulista' && pub.vira && (
          <div className="flex items-center gap-2">
            <PlayingCardTile card={pub.vira} size="xs" />
            <span className="text-xs font-bold text-[#7C3AED] dark:text-[#C084FC]">
              Vira · Manilha: {pub.manilhaRank}
            </span>
          </div>
        )}

        <div className="rounded-2xl bg-emerald-900/10 dark:bg-emerald-950/30 p-3 min-h-[100px] flex flex-wrap justify-center items-center gap-3">
          {pub.currentPlays.map((pl) => (
            <div key={pl.playerId} className="flex flex-col items-center gap-1">
              <PlayingCardTile card={pl.card} faceDown={pl.faceDown} size="sm" />
              <span className="text-[10px] font-bold">{playersMap[pl.playerId]?.name}</span>
            </div>
          ))}
        </div>

        {pub.phase === 'MAO_DE_11_DECIDE' && (
          <div className="flex justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                const target = pub.playerOrder.find((id) => pub.playerTeams[id] === pub.maoDe11TeamId) || pub.activePlayerId;
                const res = applyMaoDe11Decision(pub, secret, target, true);
                setPub(res.publicState);
                setSecret(res.secretState);
              }}
              className="btn-emerald text-xs py-2 px-4"
            >
              Jogar (vale 3)
            </button>
            <button
              type="button"
              onClick={() => {
                const target = pub.playerOrder.find((id) => pub.playerTeams[id] === pub.maoDe11TeamId) || pub.activePlayerId;
                const res = applyMaoDe11Decision(pub, secret, target, false);
                setPub(res.publicState);
                setSecret(res.secretState);
              }}
              className="btn-ghost text-rose-500 text-xs py-2 px-4"
            >
              Correr (+1)
            </button>
          </div>
        )}

        {pub.phase === 'TRUCO_RESPONSE' && pub.pendingTruco && (
          <div className="flex flex-wrap justify-center gap-2">
            {(() => {
              const responder =
                pub.playerOrder.find((id) => pub.playerTeams[id] === pub.pendingTruco!.targetTeamId) || '';
              return (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const res = applyRespondTruco(pub, secret, responder, 'ACCEPT', playersMap);
                      setPub(res.publicState);
                      setSecret(res.secretState);
                    }}
                    className="btn-emerald text-xs py-2 px-4"
                  >
                    Aceitar ({pub.pendingTruco!.newStake})
                  </button>
                  {getNextTrucoStake(pub.pendingTruco!.newStake, pub.variant) && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = applyRespondTruco(pub, secret, responder, 'RAISE', playersMap);
                        setPub(res.publicState);
                        setSecret(res.secretState);
                      }}
                      className="btn-primary text-xs py-2 px-4"
                    >
                      Pedir {getNextTrucoStake(pub.pendingTruco!.newStake, pub.variant)}!
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const res = applyRespondTruco(pub, secret, responder, 'FOLD', playersMap);
                      setPub(res.publicState);
                      setSecret(res.secretState);
                    }}
                    className="btn-ghost text-rose-500 text-xs py-2 px-4"
                  >
                    Correr
                  </button>
                </>
              );
            })()}
          </div>
        )}

        {pub.phase === 'HAND_RESULT' && (
          <div className="text-center">
            <button
              type="button"
              onClick={() => {
                const snap = applyNextTrucoHand(pub);
                setPub(snap.publicState);
                if (snap.secretState) setSecret(snap.secretState);
                setUnlockedFor(null);
              }}
              className="btn-primary text-xs py-2.5 px-6"
            >
              Próxima Mão
            </button>
          </div>
        )}
      </div>

      {pub.phase === 'PLAYING' && (
        <div className="surface-card p-3 space-y-2 border-2 border-[#7C3AED]/30">
          {nextStake && pub.lastTrucoByTeamId !== myTeamId && !pub.isIronHand && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  const res = applyCallTruco(pub, secret, pub.activePlayerId, playersMap);
                  setPub(res.publicState);
                  setSecret(res.secretState);
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-500 text-zinc-950 font-black text-xs"
              >
                {nextStake === 3 || nextStake === 4 ? 'TRUCO!' : `PEDIR ${nextStake}!`}
              </button>
            </div>
          )}
          <CardHandFan
            cards={myHand}
            faceDown={pub.isIronHand}
            size="md"
            onCardClick={(c) => {
              playSfx('card');
              const res = applyPlayTrucoCard(pub, secret, pub.activePlayerId, c.id, false, playersMap);
              setPub(res.publicState);
              setSecret(res.secretState);
              setUnlockedFor(null);
            }}
          />
        </div>
      )}
    </div>
  );
};

export const trucoPlugin: HubGamePlugin<TrucoPublicState, TrucoPrivateState, TrucoSecretState> = {
  id: 'truco',
  manifest: {
    id: 'truco',
    name: 'Truco',
    tagline: 'Paulista & Mineiro em 1v1 ou 2v2',
    description:
      'Melhor de 3 vazas com vira e manilha variável (Paulista) ou fixa (Mineiro), pedidos de Truco/6/9/12, Mão de 11 e Mão de Ferro.',
    minPlayers: 2,
    maxPlayers: 4,
    avgDuration: '10–20 min',
    accentGradient: 'from-[#F59E0B] via-[#EF4444] to-[#7C3AED]',
    badgeText: 'Cartas BR',
    path: '/games/truco/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'cards',
    supportsTeams: true,
    supportsLocalMode: true,
    quickRules: [
      'Cada jogador recebe 3 cartas. Quem vencer 2 das 3 vazas leva os pontos da mão.',
      'No Paulista, a vira define a manilha (ordem ♦ < ♠ < ♥ < ♣). No Mineiro, as manilhas são fixas (7♦ < A♠ < 7♥ < 4♣).',
      'Peça TRUCO, 6, 9 ou 12 para aumentar o valor da mão ou forçar o adversário a correr!',
      'Em 11 pontos, a equipe decide se joga a Mão de 11 valendo 3. Em 11×11 é Mão de Ferro às cegas.',
    ],
  },
  houseRulesSchema: HOUSE_RULES_SCHEMA,
  async init({ players, teams, houseRules, setState }) {
    await setState(createTrucoMatch(players, teams, houseRules));
  },
  async onAction(ctx, action) {
    const { room, publicState, secretState } = ctx;
    if (!secretState) return;
    const isHost = room.meta.hostId === action.senderId;
    const playersMap = room.players || {};

    const commit = async (res: {
      publicState: TrucoPublicState;
      secretState: TrucoSecretState;
      privateByPlayer?: Record<string, TrucoPrivateState>;
    }) => {
      if (res.privateByPlayer) await ctx.updateAllPrivate(res.privateByPlayer);
      await ctx.updateSecret(res.secretState);
      await ctx.updatePublic(res.publicState);
    };

    switch (action.type) {
      case 'PLAY_CARD':
        await commit(
          applyPlayTrucoCard(
            publicState,
            secretState,
            action.senderId,
            String(action.payload?.cardId || ''),
            Boolean(action.payload?.faceDown),
            playersMap
          )
        );
        break;
      case 'CALL_TRUCO':
        await commit(applyCallTruco(publicState, secretState, action.senderId, playersMap));
        break;
      case 'RESPOND_TRUCO':
        await commit(
          applyRespondTruco(
            publicState,
            secretState,
            action.senderId,
            (action.payload?.decision || 'ACCEPT') as 'ACCEPT' | 'FOLD' | 'RAISE',
            playersMap
          )
        );
        break;
      case 'MAO_DE_11_DECISION':
        await commit(
          applyMaoDe11Decision(publicState, secretState, action.senderId, Boolean(action.payload?.play))
        );
        break;
      case 'NEXT_HAND':
        if (!isHost) return;
        await commit(applyNextTrucoHand(publicState) as {
          publicState: TrucoPublicState;
          secretState: TrucoSecretState;
          privateByPlayer?: Record<string, TrucoPrivateState>;
        });
        break;
      case 'PLAY_AGAIN':
        if (!isHost) return;
        {
          const roster = Object.values(playersMap).filter((p) => p.role !== 'spectator');
          const snap = createTrucoMatch(roster, Object.values(room.teams || {}), room.houseRules?.truco || {});
          await commit(snap as {
            publicState: TrucoPublicState;
            secretState: TrucoSecretState;
            privateByPlayer?: Record<string, TrucoPrivateState>;
          });
        }
        break;
    }
  },
  render: TrucoOnlineView,
  renderLocal: TrucoLocalMode,
};

export default trucoPlugin;
