import React, { useState } from 'react';
import { Layers, Lock, Plus, Sparkles, Trash2 } from 'lucide-react';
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
  applyBuracoCreateMeld,
  applyBuracoDiscard,
  applyBuracoDrawDiscard,
  applyBuracoDrawStock,
  applyBuracoExtendMeld,
  applyNextBuracoRound,
  createBuracoMatch,
  type BuracoPrivateState,
  type BuracoPublicState,
  type BuracoSecretState,
} from './buracoEngine';

const HOUSE_RULES_SCHEMA: HouseRuleField[] = [
  {
    key: 'variant',
    label: 'Modalidade',
    type: 'select',
    defaultValue: 'aberto',
    options: [
      { value: 'aberto', label: 'Buraco Aberto' },
      { value: 'fechado', label: 'Buraco Fechado (Só sequências)' },
      { value: 'tranca', label: 'Tranca (3 preto tranca lixo)' },
    ],
  },
  {
    key: 'targetPoints',
    label: 'Meta de Pontos',
    type: 'select',
    defaultValue: 1500,
    options: [
      { value: 1, label: '1 rodada rápida' },
      { value: 1500, label: '1.500 pts (Clássico)' },
      { value: 3000, label: '3.000 pts (Longo)' },
    ],
  },
];

const BuracoOnlineView: React.FC<
  GameRenderProps<BuracoPublicState, BuracoPrivateState>
> = ({ room, uid, isHost, isSpectator, publicState, privateState, dispatchAction, returnToLobby }) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const isMyTurn = Boolean(
    publicState && !isSpectator && publicState.phase === 'PLAYING' && publicState.activePlayerId === uid
  );
  useTurnNotification(isMyTurn, 'Sua vez no Buraco');

  if (!publicState) return null;

  const myHand = privateState?.hand || [];
  const myTeamId = publicState.playerTeams[uid];
  const activePlayer = room.players?.[publicState.activePlayerId];
  const discardPile = publicState.discardPile || [];
  const topDiscard =
    discardPile.length > 0
      ? discardPile[discardPile.length - 1]
      : null;

  if (publicState.phase === 'FINISHED') {
    const entries = publicState.teams.map((t) => ({
      id: t.id,
      name: t.name,
      avatarIcon: '🂡',
      avatarColor: t.color,
      score: publicState.scores[t.id] || 0,
    }));
    const sorted = [...entries].sort((a, b) => b.score - a.score);
    const winnerLabel = `${sorted[0]?.name || 'Equipe'} Venceu!`;

    return (
      <MatchPodiumCard
        title={`Buraco / Tranca (${publicState.variant.toUpperCase()})`}
        winnerLabel={winnerLabel}
        entries={entries}
        scoreSuffix="pts"
        isHost={isHost}
        matchResultPayload={{
          matchId: publicState.matchId,
          roomCode: room.meta.code,
          gameId: 'buraco',
          gameName: 'Buraco / Tranca',
          winnerLabel,
          players: publicState.playerOrder.map((id) => {
            const p = room.players?.[id];
            const tid = publicState.playerTeams[id];
            return {
              uid: id,
              name: p?.name || 'Jogador',
              avatarIcon: p?.avatarIcon || '🂡',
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
    <div className="max-w-5xl mx-auto space-y-2.5 sm:space-y-3">
      <CoachBanner
        stepLabel={`Rodada ${publicState.round} · ${publicState.variant.toUpperCase()} · Mortos: ${publicState.mortosRemaining}`}
        title={
          publicState.phase === 'ROUND_RESULT'
            ? publicState.lastRoundSummary || 'Fim da rodada!'
            : isMyTurn
            ? publicState.turnStep === 'DRAW'
              ? 'Sua vez! Compre do Monte ou do Lixo.'
              : 'Baixe jogos (opcional) e descarte 1 carta!'
            : `Vez de ${activePlayer?.name || 'jogador'}...`
        }
        tone={publicState.phase === 'ROUND_RESULT' ? 'emerald' : 'purple'}
        icon={<Layers className="w-4 h-4" />}
      />

      {publicState.lastError && isMyTurn && (
        <p className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-1.5 text-xs font-bold text-rose-600 dark:text-rose-300 text-center">
          {publicState.lastError}
        </p>
      )}

      {/* Teams Melds & Score */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {publicState.teams.map((t) => {
          const melds = publicState.meldsByTeam?.[t.id] || [];
          const isMine = t.id === myTeamId;
          return (
            <div
              key={t.id}
              className="rounded-2xl border-2 p-2.5 space-y-1.5 bg-white/95 dark:bg-[#14141C]"
              style={{ borderColor: `${t.color}99` }}
            >
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span>
                  {t.name} {publicState.teamTookMorto[t.id] ? '· ✅ Morto' : ''}
                </span>
                <span className="tabular-nums text-sm">{publicState.scores[t.id] || 0} pts</span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {melds.length === 0 ? (
                  <span className="text-[10px] text-slate-400 italic">Nenhum jogo baixado</span>
                ) : (
                  melds.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!isMyTurn || !isMine || publicState.turnStep !== 'MELD_OR_DISCARD' || selectedIds.length === 0}
                      onClick={() => {
                        dispatchAction('EXTEND_MELD', { meldId: m.id, cardIds: selectedIds });
                        setSelectedIds([]);
                      }}
                      className={`inline-flex items-center gap-0.5 p-1 rounded-xl border text-[9px] font-extrabold ${
                        m.isCanastra
                          ? m.isClean
                            ? 'bg-emerald-500/20 border-emerald-500'
                            : 'bg-amber-500/20 border-amber-500'
                          : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/15'
                      }`}
                    >
                      {m.cards.slice(0, 4).map((c) => (
                        <PlayingCardTile key={c.id} card={c} size="xs" />
                      ))}
                      {m.cards.length > 4 && <span className="px-1">+{m.cards.length - 4}</span>}
                    </button>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Stock & Discard Piles */}
      <div className="surface-card p-3 flex flex-wrap items-center justify-center gap-6">
        <button
          type="button"
          disabled={!isMyTurn || publicState.turnStep !== 'DRAW'}
          onClick={() => {
            playSfx('card');
            dispatchAction('DRAW_STOCK');
          }}
          className="flex flex-col items-center gap-1 disabled:opacity-50"
        >
          <PlayingCardTile faceDown size="sm" badge={String(publicState.stockCount)} />
          <span className="text-[10px] font-extrabold uppercase text-[#7C3AED] dark:text-[#C084FC]">
            Monte ({publicState.stockCount})
          </span>
        </button>

        <button
          type="button"
          disabled={!isMyTurn || publicState.turnStep !== 'DRAW' || !topDiscard || publicState.trashLocked}
          onClick={() => {
            playSfx('card');
            dispatchAction('DRAW_DISCARD');
          }}
          className="flex flex-col items-center gap-1 disabled:opacity-50"
        >
          {topDiscard ? (
            <PlayingCardTile card={topDiscard} size="sm" badge={String(discardPile.length)} />
          ) : (
            <div className="w-12 h-[68px] rounded-xl border-2 border-dashed border-slate-300 dark:border-white/20 flex items-center justify-center text-[10px] text-slate-400">
              Vazio
            </div>
          )}
          <span className="text-[10px] font-extrabold uppercase inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
            {publicState.trashLocked && <Lock className="w-3 h-3" />}
            Lixo ({discardPile.length})
          </span>
        </button>

        {publicState.phase === 'ROUND_RESULT' && isHost && (
          <button type="button" onClick={() => dispatchAction('NEXT_ROUND')} className="btn-primary text-xs py-2.5 px-5">
            <Sparkles className="w-4 h-4" /> Próxima Rodada
          </button>
        )}
      </div>

      {/* Private Hand */}
      {!isSpectator && publicState.phase === 'PLAYING' && (
        <div className="surface-card p-3 space-y-2 border-2 border-[#7C3AED]/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase text-[#6D28D9] dark:text-[#C084FC]">
              Sua Mão ({myHand.length}) {selectedIds.length > 0 && `· ${selectedIds.length} sel.`}
            </span>
            {isMyTurn && publicState.turnStep === 'MELD_OR_DISCARD' && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={selectedIds.length < 3}
                  onClick={() => {
                    dispatchAction('CREATE_MELD', { cardIds: selectedIds });
                    setSelectedIds([]);
                  }}
                  className="btn-emerald text-xs py-1.5 px-3"
                >
                  <Plus className="w-3.5 h-3.5" /> Baixar Jogo ({selectedIds.length})
                </button>
                <button
                  type="button"
                  disabled={selectedIds.length !== 1}
                  onClick={() => {
                    playSfx('card');
                    dispatchAction('DISCARD', { cardId: selectedIds[0] });
                    setSelectedIds([]);
                  }}
                  className="btn-primary text-xs py-1.5 px-3"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Descartar (1)
                </button>
              </div>
            )}
          </div>

          <CardHandFan
            cards={myHand}
            selectedIds={selectedIds}
            size="sm"
            onCardClick={(c) =>
              setSelectedIds((prev) =>
                prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]
              )
            }
          />
        </div>
      )}

      <ActionLogFeed entries={publicState.log || []} maxItems={6} />
    </div>
  );
};

const BuracoLocalMode: React.FC<LocalGameRenderProps> = ({ onExit }) => {
  const [rules, setRules] = useState<Record<string, unknown>>(() =>
    getDefaultHouseRules(HOUSE_RULES_SCHEMA)
  );
  const [players, setPlayers] = useState<HubRoomPlayer[]>([]);
  const [pub, setPub] = useState<BuracoPublicState | null>(null);
  const [secret, setSecret] = useState<BuracoSecretState | null>(null);
  const [unlockedFor, setUnlockedFor] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const playersMap: Record<string, HubRoomPlayer> = {};
  players.forEach((p) => {
    playersMap[p.id] = p;
  });

  const startGame = (roster: HubRoomPlayer[], teams: HubTeam[]) => {
    setPlayers(roster);
    const snap = createBuracoMatch(roster, teams, rules);
    setPub(snap.publicState);
    setSecret(snap.secretState || null);
    setUnlockedFor(null);
    setSelectedIds([]);
  };

  if (!pub || !secret) {
    return (
      <LocalPlayersSetup
        gameName="Buraco / Tranca"
        tagline="2 baralhos, mortos, canastras limpas/sujas e pass-and-play anti-spoiler!"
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
      avatarIcon: '🂡',
      avatarColor: t.color,
      score: pub.scores[t.id] || 0,
    }));
    const sorted = [...entries].sort((a, b) => b.score - a.score);
    return (
      <MatchPodiumCard
        title="Buraco — Modo Local"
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

  if (pub.phase === 'PLAYING' && unlockedFor !== pub.activePlayerId) {
    const curr = playersMap[pub.activePlayerId];
    return (
      <PassDeviceGate
        playerName={curr?.name || 'Jogador'}
        avatarIcon={curr?.avatarIcon}
        avatarColor={curr?.avatarColor}
        subtitle={`Sua mão tem ${pub.handCounts[pub.activePlayerId] || 0} carta(s). Os outros não olhem!`}
        actionLabel={`Sou ${curr?.name} — Ver minha mão`}
        onConfirm={() => setUnlockedFor(pub.activePlayerId)}
      />
    );
  }

  const curr = playersMap[pub.activePlayerId];
  const myHand = secret.hands[pub.activePlayerId] || [];
  const topDiscard = pub.discardPile.length > 0 ? pub.discardPile[pub.discardPile.length - 1] : null;
  const apply = (res: ReturnType<typeof applyBuracoDrawStock>) => {
    setPub(res.publicState);
    setSecret(res.secretState);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-3">
      <CoachBanner
        stepLabel={`Rodada ${pub.round} · ${pub.variant.toUpperCase()} · Mortos: ${pub.mortosRemaining}`}
        title={
          pub.phase === 'ROUND_RESULT'
            ? pub.lastRoundSummary || 'Fim da rodada'
            : `Vez de ${curr?.name} (${pub.turnStep === 'DRAW' ? 'Compre do monte/lixo' : 'Baixe jogos ou descarte'})`
        }
        tone={pub.phase === 'ROUND_RESULT' ? 'emerald' : 'purple'}
        icon={<Layers className="w-4 h-4" />}
      />

      {pub.lastError && (
        <p className="text-xs font-bold text-rose-500 text-center">{pub.lastError}</p>
      )}

      <div className="surface-card p-3 flex justify-center gap-6">
        <button
          type="button"
          disabled={pub.turnStep !== 'DRAW'}
          onClick={() => apply(applyBuracoDrawStock(pub, secret, pub.activePlayerId, curr?.name || 'Jogador'))}
          className="flex flex-col items-center gap-1 disabled:opacity-50"
        >
          <PlayingCardTile faceDown size="sm" badge={String(pub.stockCount)} />
          <span className="text-[10px] font-bold">Monte ({pub.stockCount})</span>
        </button>
        <button
          type="button"
          disabled={pub.turnStep !== 'DRAW' || !topDiscard || pub.trashLocked}
          onClick={() => apply(applyBuracoDrawDiscard(pub, secret, pub.activePlayerId, curr?.name || 'Jogador'))}
          className="flex flex-col items-center gap-1 disabled:opacity-50"
        >
          {topDiscard ? (
            <PlayingCardTile card={topDiscard} size="sm" badge={String(pub.discardPile.length)} />
          ) : (
            <div className="w-12 h-[68px] rounded-xl border-2 border-dashed border-slate-300" />
          )}
          <span className="text-[10px] font-bold">Lixo ({pub.discardPile.length})</span>
        </button>
      </div>

      {pub.phase === 'PLAYING' && (
        <div className="surface-card p-3 space-y-2 border-2 border-[#7C3AED]/30">
          {pub.turnStep === 'MELD_OR_DISCARD' && (
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                disabled={selectedIds.length < 3}
                onClick={() => {
                  apply(applyBuracoCreateMeld(pub, secret, pub.activePlayerId, selectedIds, curr?.name || 'Jogador'));
                  setSelectedIds([]);
                }}
                className="btn-emerald text-xs py-1.5 px-3"
              >
                Baixar Jogo ({selectedIds.length})
              </button>
              <button
                type="button"
                disabled={selectedIds.length !== 1}
                onClick={() => {
                  playSfx('card');
                  apply(applyBuracoDiscard(pub, secret, pub.activePlayerId, selectedIds[0], curr?.name || 'Jogador'));
                  setSelectedIds([]);
                  setUnlockedFor(null);
                }}
                className="btn-primary text-xs py-1.5 px-3"
              >
                Descartar e Passar
              </button>
            </div>
          )}
          <CardHandFan
            cards={myHand}
            selectedIds={selectedIds}
            size="sm"
            onCardClick={(c) =>
              setSelectedIds((prev) =>
                prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]
              )
            }
          />
        </div>
      )}

      {pub.phase === 'ROUND_RESULT' && (
        <div className="text-center">
          <button
            type="button"
            onClick={() => {
              const snap = applyNextBuracoRound(pub);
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

export const buracoPlugin: HubGamePlugin<BuracoPublicState, BuracoPrivateState, BuracoSecretState> = {
  id: 'buraco',
  manifest: {
    id: 'buraco',
    name: 'Buraco / Tranca',
    tagline: '2 baralhos, mortos e canastras limpas ou sujas',
    description:
      'Alterne entre Buraco Aberto, Fechado ou Tranca! Monte sequências e trincas, pegue o morto e feche canastras limpas (+200) ou sujas (+100).',
    minPlayers: 2,
    maxPlayers: 4,
    avgDuration: '25–50 min',
    accentGradient: 'from-[#059669] via-[#7C3AED] to-[#C084FC]',
    badgeText: 'Canastra',
    path: '/games/buraco/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'cards',
    supportsTeams: true,
    supportsLocalMode: true,
    quickRules: [
      '2 baralhos (104 cartas), 11 cartas por jogador e dois mortos de 11 cartas.',
      'Compre 1 carta do monte ou o lixo inteiro (na Tranca, um 3 preto trava o lixo!).',
      'Sequências do mesmo naipe (e trincas em Aberto/Tranca) aceitam até 1 curinga (2). Jogos com 7+ cartas viram Canastra (+200 limpa / +100 suja).',
      'Para bater de vez após o morto, a equipe precisa de pelo menos 1 Canastra.',
    ],
  },
  houseRulesSchema: HOUSE_RULES_SCHEMA,
  async init({ players, teams, houseRules, setState }) {
    await setState(createBuracoMatch(players, teams, houseRules));
  },
  async onAction(ctx, action) {
    const { room, publicState, secretState } = ctx;
    if (!secretState) return;
    const isHost = room.meta.hostId === action.senderId;
    const senderName = room.players?.[action.senderId]?.name || 'Jogador';

    const commit = async (res: ReturnType<typeof applyBuracoDrawStock>) => {
      await ctx.updateAllPrivate(res.privateByPlayer);
      await ctx.updateSecret(res.secretState);
      await ctx.updatePublic(res.publicState);
    };

    switch (action.type) {
      case 'DRAW_STOCK':
        await commit(applyBuracoDrawStock(publicState, secretState, action.senderId, senderName));
        break;
      case 'DRAW_DISCARD':
        await commit(applyBuracoDrawDiscard(publicState, secretState, action.senderId, senderName));
        break;
      case 'CREATE_MELD':
        await commit(applyBuracoCreateMeld(publicState, secretState, action.senderId, (action.payload?.cardIds || []) as string[], senderName));
        break;
      case 'EXTEND_MELD':
        await commit(applyBuracoExtendMeld(publicState, secretState, action.senderId, String(action.payload?.meldId || ''), (action.payload?.cardIds || []) as string[], senderName));
        break;
      case 'DISCARD':
        await commit(applyBuracoDiscard(publicState, secretState, action.senderId, String(action.payload?.cardId || ''), senderName));
        break;
      case 'NEXT_ROUND':
        if (!isHost) return;
        {
          const snap = applyNextBuracoRound(publicState);
          if (snap.privateByPlayer) await ctx.updateAllPrivate(snap.privateByPlayer);
          if (snap.secretState) await ctx.updateSecret(snap.secretState);
          await ctx.updatePublic(snap.publicState);
        }
        break;
      case 'PLAY_AGAIN':
        if (!isHost) return;
        {
          const roster = Object.values(room.players || {}).filter((p) => p.role !== 'spectator');
          const snap = createBuracoMatch(roster, Object.values(room.teams || {}), room.houseRules?.buraco || {});
          if (snap.privateByPlayer) await ctx.updateAllPrivate(snap.privateByPlayer);
          if (snap.secretState) await ctx.updateSecret(snap.secretState);
          await ctx.updatePublic(snap.publicState);
        }
        break;
    }
  },
  render: BuracoOnlineView,
  renderLocal: BuracoLocalMode,
};

export default buracoPlugin;
