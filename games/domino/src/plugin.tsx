import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Grid2x2, Plus, SkipForward, Sparkles } from 'lucide-react';
import {
  ActionLogFeed,
  CoachBanner,
  DominoTileView,
  getDefaultHouseRules,
  LocalPlayersSetup,
  MatchPodiumCard,
  PassDeviceGate,
  playSfx,
  useTurnNotification,
  type DominoTile,
  type GameRenderProps,
  type HouseRuleField,
  type HubGamePlugin,
  type HubRoomPlayer,
  type HubTeam,
  type LocalGameRenderProps,
} from '@hub/game-sdk';
import {
  applyDrawBoneyard,
  applyNextDominoRound,
  applyPassDomino,
  applyPlayTile,
  createDominoMatch,
  getPlayableSides,
  type DominoPrivateState,
  type DominoPublicState,
  type DominoSecretState,
} from './dominoEngine';

const HOUSE_RULES_SCHEMA: HouseRuleField[] = [
  {
    key: 'mode',
    label: 'Modo de Jogo',
    type: 'select',
    defaultValue: 'auto',
    options: [
      { value: 'auto', label: 'Automático (2v2 com 4 jog.)' },
      { value: 'teams', label: 'Duplas (2v2)' },
      { value: 'ffa', label: 'Individual' },
    ],
  },
  {
    key: 'boneyardEnabled',
    label: 'Compra no Dorme',
    description: 'Quando desligado, o jogo fica fechado (passa a vez se travar).',
    type: 'boolean',
    defaultValue: true,
  },
  {
    key: 'targetPoints',
    label: 'Meta de Pontos',
    type: 'select',
    defaultValue: 50,
    options: [
      { value: 1, label: '1 rodada rápida' },
      { value: 50, label: '50 pts (Curto)' },
      { value: 100, label: '100 pts (Clássico)' },
    ],
  },
];

const DominoOnlineView: React.FC<
  GameRenderProps<DominoPublicState, DominoPrivateState>
> = ({ room, uid, isHost, isSpectator, publicState, privateState, dispatchAction, returnToLobby }) => {
  const [sideChoiceTile, setSideChoiceTile] = useState<DominoTile | null>(null);
  const isMyTurn = Boolean(
    publicState && !isSpectator && publicState.phase === 'PLAYING' && publicState.activePlayerId === uid
  );
  useTurnNotification(isMyTurn, 'Sua vez no Dominó');

  if (!publicState) return null;

  const myHand = privateState?.hand || [];
  const activePlayer = room.players?.[publicState.activePlayerId];
  const board = publicState.board || [];
  const hasPlayable = myHand.some(
    (t) => getPlayableSides(t, publicState.leftEnd, publicState.rightEnd).length > 0
  );

  if (publicState.phase === 'FINISHED') {
    const entries = publicState.isTeams
      ? publicState.teams.map((t) => ({
          id: t.id,
          name: t.name,
          avatarIcon: '🀫',
          avatarColor: t.color,
          score: publicState.scores[t.id] || 0,
        }))
      : publicState.playerOrder.map((id) => ({
          id,
          name: room.players?.[id]?.name || 'Jogador',
          avatarIcon: room.players?.[id]?.avatarIcon,
          avatarColor: room.players?.[id]?.avatarColor,
          score: publicState.scores[id] || 0,
        }));
    const sorted = [...entries].sort((a, b) => b.score - a.score);
    const winnerLabel = `${sorted[0]?.name || 'Vencedor'} Venceu!`;

    return (
      <MatchPodiumCard
        title={`Dominó · ${publicState.round} Rodadas`}
        winnerLabel={winnerLabel}
        entries={entries}
        scoreSuffix="pts"
        isHost={isHost}
        matchResultPayload={{
          matchId: publicState.matchId,
          roomCode: room.meta.code,
          gameId: 'domino',
          gameName: 'Dominó Clássico',
          winnerLabel,
          players: publicState.playerOrder.map((id) => {
            const p = room.players?.[id];
            const scoreKey = publicState.isTeams ? publicState.playerTeams[id] : id;
            return {
              uid: id,
              name: p?.name || 'Jogador',
              avatarIcon: p?.avatarIcon || '🀫',
              avatarColor: p?.avatarColor || '#7C3AED',
              score: publicState.scores[scoreKey] || 0,
              won: scoreKey === sorted[0]?.id,
            };
          }),
        }}
        onPlayAgain={() => dispatchAction('PLAY_AGAIN')}
        onReturn={returnToLobby}
      />
    );
  }

  const handleTileClick = (tile: DominoTile) => {
    if (!isMyTurn) return;
    const sides = getPlayableSides(tile, publicState.leftEnd, publicState.rightEnd);
    if (sides.length === 0) return;
    if (sides.length === 2) {
      setSideChoiceTile(tile);
      return;
    }
    playSfx('card');
    dispatchAction('PLAY_TILE', { tileId: tile.id, side: sides[0] });
    setSideChoiceTile(null);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-2.5 sm:space-y-3">
      <CoachBanner
        stepLabel={`Rodada ${publicState.round} · Dorme: ${publicState.boneyardCount} · Meta: ${publicState.targetPoints} pts`}
        title={
          publicState.phase === 'PLAYING'
            ? isMyTurn
              ? hasPlayable
                ? 'Sua vez! Jogue uma peça destacada.'
                : publicState.boneyardEnabled && publicState.boneyardCount > 0
                ? 'Sem jogada — compre do dorme!'
                : 'Sem jogada — passe a vez!'
              : `Vez de ${activePlayer?.name || 'jogador'}...`
            : publicState.roundOutcome?.reason || 'Fim da rodada!'
        }
        tone={publicState.phase === 'ROUND_RESULT' ? 'emerald' : 'purple'}
        icon={<Grid2x2 className="w-4 h-4" />}
      />

      {/* Score Strip */}
      <div className="flex flex-wrap gap-1.5 justify-center">
        {publicState.isTeams
          ? publicState.teams.map((t) => (
              <span
                key={t.id}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border-2 bg-white dark:bg-white/5"
                style={{ borderColor: t.color }}
              >
                {t.name}: {publicState.scores[t.id] || 0}/{publicState.targetPoints}
              </span>
            ))
          : publicState.playerOrder.map((id) => (
              <span
                key={id}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border-2 ${
                  publicState.activePlayerId === id && publicState.phase === 'PLAYING'
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'border-slate-200 dark:border-white/10 bg-white dark:bg-white/5'
                }`}
              >
                {room.players?.[id]?.avatarIcon} {room.players?.[id]?.name} ({publicState.handCounts[id] || 0}p · {publicState.scores[id] || 0}pts)
              </span>
            ))}
      </div>

      {/* Board Chain */}
      <div className="surface-card p-3 sm:p-4 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-500">
          <span>Ponta Esq: {publicState.leftEnd ?? '—'}</span>
          <span>Ponta Dir: {publicState.rightEnd ?? '—'}</span>
        </div>
        <div className="w-full overflow-x-auto py-4 px-2 rounded-2xl bg-emerald-900/10 dark:bg-emerald-950/30 border border-emerald-500/25">
          {board.length === 0 ? (
            <p className="text-xs text-slate-400 italic text-center py-4">
              Mesa vazia — jogue a primeira peça!
            </p>
          ) : (
            <div className="flex items-center gap-1 min-w-max mx-auto justify-center">
              {board.map((t) => (
                <DominoTileView key={t.id} tile={t} size="sm" orientation="horizontal" />
              ))}
            </div>
          )}
        </div>

        {publicState.phase === 'ROUND_RESULT' && publicState.roundOutcome && (
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/35 p-3 text-center space-y-2">
            <p className="font-bold text-sm">{publicState.roundOutcome.reason}</p>
            {isHost && (
              <button
                type="button"
                onClick={() => dispatchAction('NEXT_ROUND')}
                className="btn-primary text-xs py-2.5 px-6"
              >
                <Sparkles className="w-4 h-4" /> Próxima Rodada
              </button>
            )}
          </div>
        )}
      </div>

      {/* My Hand */}
      {!isSpectator && publicState.phase === 'PLAYING' && (
        <div className="surface-card p-3 sm:p-4 space-y-2.5 border-2 border-[#7C3AED]/30">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase text-[#6D28D9] dark:text-[#C084FC]">
              Suas Peças ({myHand.length})
            </span>
            {isMyTurn && !hasPlayable && (
              <div className="flex gap-2">
                {publicState.boneyardEnabled && publicState.boneyardCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      playSfx('card');
                      dispatchAction('DRAW_BONEYARD');
                    }}
                    className="btn-lilac text-xs py-1.5 px-3"
                  >
                    <Plus className="w-3.5 h-3.5" /> Comprar do Dorme
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => dispatchAction('PASS_TURN')}
                    className="btn-ghost text-xs py-1.5 px-3"
                  >
                    <SkipForward className="w-3.5 h-3.5" /> Passar
                  </button>
                )}
              </div>
            )}
          </div>

          {sideChoiceTile && (
            <div className="flex items-center justify-center gap-2 p-2 rounded-2xl bg-amber-500/15 border border-amber-500/40">
              <span className="text-xs font-bold">Encaixar [{sideChoiceTile.a}|{sideChoiceTile.b}] em qual ponta?</span>
              <button
                type="button"
                onClick={() => {
                  dispatchAction('PLAY_TILE', { tileId: sideChoiceTile.id, side: 'left' });
                  setSideChoiceTile(null);
                }}
                className="btn-primary text-xs py-1 px-3"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Esq ({publicState.leftEnd})
              </button>
              <button
                type="button"
                onClick={() => {
                  dispatchAction('PLAY_TILE', { tileId: sideChoiceTile.id, side: 'right' });
                  setSideChoiceTile(null);
                }}
                className="btn-emerald text-xs py-1 px-3"
              >
                Dir ({publicState.rightEnd}) <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="w-full overflow-x-auto pb-2 pt-1">
            <div className="flex items-center gap-1.5 min-w-max mx-auto justify-start sm:justify-center">
              {myHand.map((t) => {
                const playable =
                  isMyTurn && getPlayableSides(t, publicState.leftEnd, publicState.rightEnd).length > 0;
                return (
                  <DominoTileView
                    key={t.id}
                    tile={t}
                    orientation="vertical"
                    size="sm"
                    playable={playable}
                    selected={sideChoiceTile?.id === t.id}
                    disabled={isMyTurn && !playable}
                    onClick={() => handleTileClick(t)}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}

      <ActionLogFeed entries={publicState.log || []} maxItems={6} />
    </div>
  );
};

const DominoLocalMode: React.FC<LocalGameRenderProps> = ({ onExit }) => {
  const [rules, setRules] = useState<Record<string, unknown>>(() =>
    getDefaultHouseRules(HOUSE_RULES_SCHEMA)
  );
  const [players, setPlayers] = useState<HubRoomPlayer[]>([]);
  const [pub, setPub] = useState<DominoPublicState | null>(null);
  const [secret, setSecret] = useState<DominoSecretState | null>(null);
  const [unlockedFor, setUnlockedFor] = useState<string | null>(null);
  const [sideChoiceTile, setSideChoiceTile] = useState<DominoTile | null>(null);

  const playersMap: Record<string, HubRoomPlayer> = {};
  players.forEach((p) => {
    playersMap[p.id] = p;
  });

  const startGame = (roster: HubRoomPlayer[], teams: HubTeam[]) => {
    setPlayers(roster);
    const snap = createDominoMatch(roster, teams, rules);
    setPub(snap.publicState);
    setSecret(snap.secretState || null);
    setUnlockedFor(null);
    setSideChoiceTile(null);
  };

  if (!pub || !secret) {
    return (
      <LocalPlayersSetup
        gameName="Dominó Clássico"
        tagline="Encaixe automático nas pontas, dorme e pass-and-play anti-spoiler!"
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
    const entries = pub.isTeams
      ? pub.teams.map((t) => ({
          id: t.id,
          name: t.name,
          avatarIcon: '🀫',
          avatarColor: t.color,
          score: pub.scores[t.id] || 0,
        }))
      : pub.playerOrder.map((id) => ({
          id,
          name: playersMap[id]?.name || 'Jogador',
          avatarIcon: playersMap[id]?.avatarIcon,
          avatarColor: playersMap[id]?.avatarColor,
          score: pub.scores[id] || 0,
        }));
    const sorted = [...entries].sort((a, b) => b.score - a.score);
    return (
      <MatchPodiumCard
        title="Dominó — Modo Local"
        winnerLabel={`${sorted[0]?.name || 'Vencedor'} Venceu!`}
        entries={sorted}
        scoreSuffix="pts"
        isHost
        isLocal
        onPlayAgain={() => startGame(players, pub.teams)}
        onReturn={onExit}
      />
    );
  }

  if (pub.phase === 'PLAYING' && unlockedFor !== pub.activePlayerId) {
    const curr = playersMap[pub.activePlayerId];
    return (
      <PassDeviceGate
        playerName={curr?.name || 'Jogador'}
        avatarIcon={curr?.avatarIcon}
        avatarColor={curr?.avatarColor}
        subtitle={`Pontas: ${pub.leftEnd ?? '—'} / ${pub.rightEnd ?? '—'}. Os outros não olhem!`}
        actionLabel={`Sou ${curr?.name || 'Jogador'} — Ver minhas peças`}
        onConfirm={() => {
          playSfx('card');
          setUnlockedFor(pub.activePlayerId);
        }}
      />
    );
  }

  const myHand = secret.hands[pub.activePlayerId] || [];
  const board = publicState.board || [];
  const hasPlayable = myHand.some((t) => getPlayableSides(t, pub.leftEnd, pub.rightEnd).length > 0);
  const curr = playersMap[pub.activePlayerId];

  const applyPlay = (tile: DominoTile, side: 'left' | 'right') => {
    playSfx('card');
    const res = applyPlayTile(pub, secret, pub.activePlayerId, tile.id, side, playersMap);
    setPub(res.publicState);
    setSecret(res.secretState);
    setSideChoiceTile(null);
    setUnlockedFor(null);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-3">
      <CoachBanner
        stepLabel={`Rodada ${pub.round} · Dorme: ${pub.boneyardCount}`}
        title={
          pub.phase === 'PLAYING'
            ? `Vez de ${curr?.name}`
            : pub.roundOutcome?.reason || 'Fim da rodada!'
        }
        tone={pub.phase === 'ROUND_RESULT' ? 'emerald' : 'purple'}
        icon={<Grid2x2 className="w-4 h-4" />}
      />

      <div className="surface-card p-3 space-y-2">
        <div className="flex justify-between text-[11px] font-bold text-slate-500">
          <span>Esq: {pub.leftEnd ?? '—'}</span>
          <span>Dir: {pub.rightEnd ?? '—'}</span>
        </div>
        <div className="w-full overflow-x-auto py-4 px-2 rounded-2xl bg-emerald-900/10 dark:bg-emerald-950/30">
          {pub.board.length === 0 ? (
            <p className="text-xs text-slate-400 italic text-center py-4">Mesa vazia</p>
          ) : (
            <div className="flex items-center gap-1 min-w-max mx-auto justify-center">
              {pub.board.map((t) => (
                <DominoTileView key={t.id} tile={t} size="sm" orientation="horizontal" />
              ))}
            </div>
          )}
        </div>
      </div>

      {pub.phase === 'PLAYING' && (
        <div className="surface-card p-3 space-y-2 border-2 border-[#7C3AED]/30">
          {!hasPlayable && (
            <div className="flex justify-center">
              {pub.boneyardEnabled && pub.boneyardCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    const res = applyDrawBoneyard(pub, secret, pub.activePlayerId, playersMap);
                    setPub(res.publicState);
                    setSecret(res.secretState);
                  }}
                  className="btn-lilac text-xs py-2 px-4"
                >
                  <Plus className="w-3.5 h-3.5" /> Comprar do Dorme
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const res = applyPassDomino(pub, secret, pub.activePlayerId, playersMap);
                    setPub(res.publicState);
                    setSecret(res.secretState);
                    setUnlockedFor(null);
                  }}
                  className="btn-ghost text-xs py-2 px-4"
                >
                  <SkipForward className="w-3.5 h-3.5" /> Passar
                </button>
              )}
            </div>
          )}

          {sideChoiceTile && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button type="button" onClick={() => applyPlay(sideChoiceTile, 'left')} className="btn-primary text-xs py-1.5 px-3">
                ← Esq ({pub.leftEnd})
              </button>
              <button type="button" onClick={() => applyPlay(sideChoiceTile, 'right')} className="btn-emerald text-xs py-1.5 px-3">
                Dir ({pub.rightEnd}) →
              </button>
            </div>
          )}

          <div className="w-full overflow-x-auto pb-2 pt-1">
            <div className="flex items-center gap-1.5 min-w-max mx-auto justify-start sm:justify-center">
              {myHand.map((t) => {
                const sides = getPlayableSides(t, pub.leftEnd, pub.rightEnd);
                return (
                  <DominoTileView
                    key={t.id}
                    tile={t}
                    orientation="vertical"
                    size="sm"
                    playable={sides.length > 0}
                    disabled={sides.length === 0}
                    onClick={() => {
                      if (sides.length === 2) setSideChoiceTile(t);
                      else if (sides.length === 1) applyPlay(t, sides[0]);
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}

      {pub.phase === 'ROUND_RESULT' && (
        <div className="surface-card p-4 text-center space-y-2">
          <p className="font-bold text-sm">{pub.roundOutcome?.reason}</p>
          <button
            type="button"
            onClick={() => {
              const snap = applyNextDominoRound(pub);
              setPub(snap.publicState);
              if (snap.secretState) setSecret(snap.secretState);
              setUnlockedFor(null);
            }}
            className="btn-primary text-xs py-2.5 px-6"
          >
            Próxima Rodada
          </button>
        </div>
      )}
    </div>
  );
};

export const dominoPlugin: HubGamePlugin<DominoPublicState, DominoPrivateState, DominoSecretState> = {
  id: 'domino',
  manifest: {
    id: 'domino',
    name: 'Dominó Clássico',
    tagline: '28 peças, dorme e jogo trancado (1v1 ou 2v2)',
    description:
      'Encaixe automático nas duas pontas com validação de número, compra no dorme (ou modo fechado), detecção de jogo trancado e placar automático.',
    minPlayers: 2,
    maxPlayers: 4,
    avgDuration: '15–25 min',
    accentGradient: 'from-[#6D28D9] via-[#10B981] to-[#C084FC]',
    badgeText: 'Clássico',
    path: '/games/domino/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'board',
    supportsTeams: true,
    supportsLocalMode: true,
    quickRules: [
      'Cada jogador recebe 7 peças; o restante fica no dorme.',
      'Encaixe uma peça compatível em qualquer uma das duas pontas abertas.',
      'Se não tiver peça válida, compre do dorme (ou passe no modo fechado).',
      'Bateu ou trancou o jogo? Quem tiver menos pontos nas peças restantes soma os pontos da rodada!',
    ],
  },
  houseRulesSchema: HOUSE_RULES_SCHEMA,
  async init({ players, teams, houseRules, setState }) {
    await setState(createDominoMatch(players, teams, houseRules));
  },
  async onAction(ctx, action) {
    const { room, publicState, secretState } = ctx;
    if (!secretState) return;
    const isHost = room.meta.hostId === action.senderId;
    const playersMap = room.players || {};

    const commit = async (res: ReturnType<typeof applyPlayTile>) => {
      await ctx.updateAllPrivate(res.privateByPlayer);
      await ctx.updateSecret(res.secretState);
      await ctx.updatePublic(res.publicState);
    };

    switch (action.type) {
      case 'PLAY_TILE':
        await commit(
          applyPlayTile(
            publicState,
            secretState,
            action.senderId,
            String(action.payload?.tileId || ''),
            action.payload?.side as 'left' | 'right' | undefined,
            playersMap
          )
        );
        break;
      case 'DRAW_BONEYARD':
        await commit(applyDrawBoneyard(publicState, secretState, action.senderId, playersMap));
        break;
      case 'PASS_TURN':
        await commit(applyPassDomino(publicState, secretState, action.senderId, playersMap));
        break;
      case 'NEXT_ROUND':
        if (!isHost) return;
        {
          const snap = applyNextDominoRound(publicState);
          if (snap.privateByPlayer) await ctx.updateAllPrivate(snap.privateByPlayer);
          if (snap.secretState) await ctx.updateSecret(snap.secretState);
          await ctx.updatePublic(snap.publicState);
        }
        break;
      case 'PLAY_AGAIN':
        if (!isHost) return;
        {
          const roster = Object.values(playersMap).filter((p) => p.role !== 'spectator');
          const snap = createDominoMatch(roster, Object.values(room.teams || {}), room.houseRules?.domino || {});
          if (snap.privateByPlayer) await ctx.updateAllPrivate(snap.privateByPlayer);
          if (snap.secretState) await ctx.updateSecret(snap.secretState);
          await ctx.updatePublic(snap.publicState);
        }
        break;
    }
  },
  render: DominoOnlineView,
  renderLocal: DominoLocalMode,
};

export default dominoPlugin;
