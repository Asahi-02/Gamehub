import React, { useState } from 'react';
import { Anchor, Skull, Sparkles } from 'lucide-react';
import {
  ActionLogFeed,
  CoachBanner,
  getDefaultHouseRules,
  LocalPlayersSetup,
  MatchPodiumCard,
  PassDeviceGate,
  playSfx,
  useTurnNotification,
  type GameRenderProps,
  type HouseRuleField,
  type HubGamePlugin,
  type HubRoomPlayer,
  type LocalGameRenderProps,
} from '@hub/game-sdk';
import {
  applyNextSkullRound,
  applySkullBid,
  applySkullPlayCard,
  createSkullKingMatch,
  getLegalSkullKingCardIds,
  type SkullCard,
  type SkullPrivateState,
  type SkullPublicState,
  type SkullSecretState,
} from './skullKingEngine';

const HOUSE_RULES_SCHEMA: HouseRuleField[] = [
  {
    key: 'totalRounds',
    label: 'Número de Rodadas',
    type: 'select',
    defaultValue: 10,
    options: [
      { value: 5, label: '5 rodadas (Rápido)' },
      { value: 7, label: '7 rodadas (Médio)' },
      { value: 10, label: '10 rodadas (Clássico)' },
    ],
  },
  {
    key: 'krakenEnabled',
    label: 'Incluir Kraken',
    description: 'Destrói a vaza atual (ninguém ganha).',
    type: 'boolean',
    defaultValue: true,
  },
  {
    key: 'whiteWhaleEnabled',
    label: 'Incluir Baleia Branca',
    description: 'Anula especiais; maior número vence.',
    type: 'boolean',
    defaultValue: true,
  },
];

function cardStyle(c: SkullCard): string {
  if (c.kind === 'special') {
    switch (c.special) {
      case 'skull_king': return 'bg-zinc-950 text-amber-400 border-amber-400';
      case 'pirate': return 'bg-rose-600 text-white border-rose-300';
      case 'mermaid': return 'bg-cyan-600 text-white border-cyan-300';
      case 'escape': return 'bg-slate-200 text-slate-800 border-slate-400';
      case 'tigress': return 'bg-orange-500 text-white border-orange-200';
      case 'kraken': return 'bg-purple-900 text-purple-100 border-purple-400';
      case 'white_whale': return 'bg-sky-100 text-sky-900 border-sky-400';
    }
  }
  switch (c.suit) {
    case 'yellow': return 'bg-amber-400/95 text-zinc-950 border-amber-600';
    case 'purple': return 'bg-purple-600 text-white border-purple-300';
    case 'green': return 'bg-emerald-600 text-white border-emerald-300';
    case 'black': return 'bg-zinc-900 text-white border-slate-500';
    default: return 'bg-white text-slate-900 border-slate-300';
  }
}

const SkullCardChip: React.FC<{
  card: SkullCard;
  disabled?: boolean;
  onClick?: () => void;
}> = ({ card, disabled, onClick }) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      {...(onClick ? { type: 'button' as const, onClick, disabled } : {})}
      className={`shrink-0 w-16 h-22 sm:w-[72px] sm:h-24 rounded-2xl border-2 p-1.5 flex flex-col items-center justify-between text-center shadow-md font-extrabold transition-all ${cardStyle(card)} ${
        onClick && !disabled ? 'cursor-pointer hover:-translate-y-1 active:scale-95' : ''
      } ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
    >
      <span className="text-[10px] leading-none">{card.kind === 'suit' ? card.value : '★'}</span>
      <span className="text-[10px] sm:text-[11px] leading-tight">{card.label}</span>
      <span className="text-[9px] opacity-80">{card.kind === 'suit' ? card.suit === 'black' ? 'TRUNFO' : '' : 'ESP'}</span>
    </Tag>
  );
};

const SkullKingOnlineView: React.FC<
  GameRenderProps<SkullPublicState, SkullPrivateState>
> = ({ room, uid, isHost, isSpectator, publicState, privateState, dispatchAction, returnToLobby }) => {
  const [tigressCardId, setTigressCardId] = useState<string | null>(null);
  const myBid = privateState?.myBid;
  const hasBid = Boolean((publicState?.bidsSubmittedIds || []).includes(uid));
  const isMyTurn = Boolean(
    publicState && !isSpectator && publicState.phase === 'PLAYING' && publicState.activePlayerId === uid
  );
  useTurnNotification(
    Boolean(publicState && !isSpectator && ((publicState.phase === 'BIDDING' && !hasBid) || isMyTurn)),
    'Sua vez no Skull King'
  );

  if (!publicState) return null;
  const myHand = privateState?.hand || [];
  const legalIds = isMyTurn ? getLegalSkullKingCardIds(myHand, publicState.currentPlays || []) : [];
  const activePlayer = room.players?.[publicState.activePlayerId];

  if (publicState.phase === 'FINISHED') {
    const entries = publicState.playerOrder
      .map((id) => ({
        id,
        name: room.players?.[id]?.name || 'Pirata',
        avatarIcon: room.players?.[id]?.avatarIcon,
        avatarColor: room.players?.[id]?.avatarColor,
        score: publicState.scores[id] || 0,
      }))
      .sort((a, b) => b.score - a.score);
    const winnerLabel = `${entries[0]?.name || 'Capitão'} Venceu!`;
    return (
      <MatchPodiumCard
        title={`Skull King · ${publicState.totalRounds} Rodadas`}
        winnerLabel={winnerLabel}
        entries={entries}
        scoreSuffix="pts"
        isHost={isHost}
        matchResultPayload={{
          matchId: publicState.matchId,
          roomCode: room.meta.code,
          gameId: 'skull-king',
          gameName: 'Skull King',
          winnerLabel,
          players: entries.map((e, i) => ({
            uid: e.id,
            name: e.name,
            avatarIcon: e.avatarIcon || '☠️',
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
        stepLabel={`Rodada ${publicState.round}/${publicState.totalRounds} · Vaza ${publicState.trickNumber}`}
        title={
          publicState.phase === 'BIDDING'
            ? hasBid
              ? `Aposta secreta (${myBid}) enviada! Aguardando os outros...`
              : `Quantas vazas você vai ganhar nesta rodada (0 a ${publicState.round})?`
            : publicState.phase === 'ROUND_RESULT'
            ? `Fim da rodada ${publicState.round}! Confira os pontos.`
            : isMyTurn
            ? 'Sua vez! Jogue uma carta válida.'
            : `Vez de ${activePlayer?.name || 'pirata'}...`
        }
        tone={publicState.phase === 'ROUND_RESULT' ? 'emerald' : publicState.phase === 'BIDDING' ? 'amber' : 'purple'}
        icon={<Skull className="w-4 h-4" />}
      />

      {/* Score Strip */}
      <div className="flex flex-wrap gap-1.5 justify-center">
        {publicState.playerOrder.map((id) => {
          const p = room.players?.[id];
          const bid = publicState.bidsRevealed ? publicState.bidsRevealed[id] : (publicState.bidsSubmittedIds || []).includes(id) ? '✓' : '…';
          return (
            <span
              key={id}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border-2 ${
                publicState.phase === 'PLAYING' && publicState.activePlayerId === id
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : 'border-slate-200 dark:border-white/10 bg-white/90 dark:bg-white/5'
              }`}
            >
              <span>{p?.avatarIcon} {p?.name}</span>
              <span className="text-[10px] font-extrabold text-[#7C3AED] dark:text-[#C084FC]">
                {publicState.tricksWon[id] || 0}/{bid}
              </span>
              <span className="text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400">
                {publicState.scores[id] || 0}pt
              </span>
            </span>
          );
        })}
      </div>

      {/* Table Trick */}
      <div className="surface-card p-3 sm:p-4 space-y-2.5">
        {publicState.lastTrickBanner && (
          <p className="text-center text-xs font-bold text-amber-600 dark:text-amber-300">
            ⚓ {publicState.lastTrickBanner}
          </p>
        )}

        <div className="rounded-2xl bg-sky-900/10 dark:bg-sky-950/30 border border-sky-500/25 p-3 min-h-[112px] flex flex-wrap justify-center items-center gap-2.5">
          {(publicState.currentPlays || []).length === 0 ? (
            <p className="text-xs text-slate-400 italic py-6">
              {publicState.phase === 'BIDDING' ? 'Aguardando apostas secretas...' : 'Aguardando 1ª carta da vaza...'}
            </p>
          ) : (
            (publicState.currentPlays || []).map((pl) => (
              <div key={pl.playerId} className="flex flex-col items-center gap-1">
                <SkullCardChip card={pl.card} />
                <span className="text-[10px] font-bold">{room.players?.[pl.playerId]?.name}</span>
              </div>
            ))
          )}
        </div>

        {publicState.phase === 'BIDDING' && !isSpectator && !hasBid && (
          <div className="flex flex-wrap justify-center gap-1.5 pt-1">
            {Array.from({ length: publicState.round + 1 }, (_, n) => n).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => {
                  playSfx('card');
                  dispatchAction('SUBMIT_BID', { bid: n });
                }}
                className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#6D28D9] to-[#7C3AED] text-white font-display font-bold text-base shadow hover:scale-105 transition-transform"
              >
                {n}
              </button>
            ))}
          </div>
        )}

        {publicState.phase === 'ROUND_RESULT' && publicState.roundDeltas && (
          <div className="space-y-2.5 text-center">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {publicState.playerOrder.map((id) => {
                const d = publicState.roundDeltas![id];
                return (
                  <div key={id} className="rounded-xl border border-slate-200 dark:border-white/10 p-2 text-xs">
                    <p className="font-bold truncate">{room.players?.[id]?.name}</p>
                    <p className="text-[10px] text-slate-500">Fez {d.won}/{d.bid}{d.bonus > 0 ? ` (+${d.bonus})` : ''}</p>
                    <p className={`font-extrabold ${d.delta >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                      {d.delta >= 0 ? '+' : ''}{d.delta} pts
                    </p>
                  </div>
                );
              })}
            </div>
            {isHost && (
              <button type="button" onClick={() => dispatchAction('NEXT_ROUND')} className="btn-primary text-xs py-2.5 px-6">
                <Sparkles className="w-4 h-4" /> Próxima Rodada
              </button>
            )}
          </div>
        )}
      </div>

      {/* My Hand */}
      {!isSpectator && (publicState.phase === 'BIDDING' || publicState.phase === 'PLAYING') && (
        <div className="surface-card p-3 space-y-2 border-2 border-[#7C3AED]/30">
          <div className="flex items-center justify-between text-xs font-extrabold uppercase text-[#6D28D9] dark:text-[#C084FC]">
            <span className="inline-flex items-center gap-1">
              <Anchor className="w-3.5 h-3.5" /> Sua Mão ({myHand.length})
            </span>
            {myBid !== null && <span className="text-amber-600 dark:text-amber-400">Sua aposta: {myBid}</span>}
          </div>

          {tigressCardId && (
            <div className="flex items-center justify-center gap-2 p-2 rounded-xl bg-orange-500/15 border border-orange-500/40">
              <span className="text-xs font-bold">Jogar Tigresa como:</span>
              <button
                type="button"
                onClick={() => {
                  dispatchAction('PLAY_CARD', { cardId: tigressCardId, tigressMode: 'pirate' });
                  setTigressCardId(null);
                }}
                className="px-3 py-1 rounded-xl bg-rose-600 text-white text-xs font-bold"
              >
                Pirata
              </button>
              <button
                type="button"
                onClick={() => {
                  dispatchAction('PLAY_CARD', { cardId: tigressCardId, tigressMode: 'escape' });
                  setTigressCardId(null);
                }}
                className="px-3 py-1 rounded-xl bg-slate-600 text-white text-xs font-bold"
              >
                Fuga
              </button>
            </div>
          )}

          <div className="w-full overflow-x-auto pb-2 pt-1">
            <div className="flex items-center gap-2 min-w-max mx-auto justify-start sm:justify-center">
              {myHand.map((c) => {
                const allowed = !isMyTurn || legalIds.includes(c.id);
                return (
                  <SkullCardChip
                    key={c.id}
                    card={c}
                    disabled={isMyTurn && !allowed}
                    onClick={() => {
                      if (!isMyTurn || !allowed) return;
                      if (c.special === 'tigress') {
                        setTigressCardId(c.id);
                        return;
                      }
                      playSfx('card');
                      dispatchAction('PLAY_CARD', { cardId: c.id });
                    }}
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

const SkullKingLocalMode: React.FC<LocalGameRenderProps> = ({ onExit }) => {
  const [rules, setRules] = useState<Record<string, unknown>>(() =>
    getDefaultHouseRules(HOUSE_RULES_SCHEMA)
  );
  const [players, setPlayers] = useState<HubRoomPlayer[]>([]);
  const [pub, setPub] = useState<SkullPublicState | null>(null);
  const [secret, setSecret] = useState<SkullSecretState | null>(null);
  const [bidIdx, setBidIdx] = useState(0);
  const [unlockedFor, setUnlockedFor] = useState<string | null>(null);

  const playersMap: Record<string, HubRoomPlayer> = {};
  players.forEach((p) => { playersMap[p.id] = p; });

  const startGame = (roster: HubRoomPlayer[]) => {
    setPlayers(roster);
    const snap = createSkullKingMatch(roster, rules);
    setPub(snap.publicState);
    setSecret(snap.secretState || null);
    setBidIdx(0);
    setUnlockedFor(null);
  };

  if (!pub || !secret) {
    return (
      <LocalPlayersSetup
        gameName="Skull King"
        tagline="Apostas secretas, Piratas, Sereias, Rei Caveira, Kraken e Baleia Branca!"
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
        name: playersMap[id]?.name || 'Pirata',
        avatarIcon: playersMap[id]?.avatarIcon,
        avatarColor: playersMap[id]?.avatarColor,
        score: pub.scores[id] || 0,
      }))
      .sort((a, b) => b.score - a.score);
    return (
      <MatchPodiumCard
        title="Skull King — Modo Local"
        winnerLabel={`${entries[0]?.name || 'Capitão'} Venceu!`}
        entries={entries}
        scoreSuffix="pts"
        isHost
        isLocal
        onPlayAgain={() => startGame(players)}
        onReturn={onExit}
      />
    );
  }

  const targetUid = pub.phase === 'BIDDING' ? pub.playerOrder[bidIdx] : pub.activePlayerId;
  if ((pub.phase === 'BIDDING' || pub.phase === 'PLAYING') && unlockedFor !== targetUid) {
    const curr = playersMap[targetUid];
    return (
      <PassDeviceGate
        playerName={curr?.name || 'Pirata'}
        avatarIcon={curr?.avatarIcon}
        avatarColor={curr?.avatarColor}
        subtitle={pub.phase === 'BIDDING' ? `Rodada ${pub.round}: faça sua aposta secreta!` : 'Sua vez de jogar 1 carta!'}
        actionLabel={`Sou ${curr?.name} — Ver minha mão`}
        onConfirm={() => setUnlockedFor(targetUid)}
      />
    );
  }

  const curr = playersMap[targetUid];
  const myHand = secret.hands[targetUid] || [];
  const legalIds = pub.phase === 'PLAYING' ? getLegalSkullKingCardIds(myHand, pub.currentPlays) : [];

  return (
    <div className="max-w-3xl mx-auto space-y-3">
      <CoachBanner
        stepLabel={`Rodada ${pub.round}/${pub.totalRounds} · ${curr?.name}`}
        title={pub.phase === 'BIDDING' ? 'Escolha sua aposta secreta:' : pub.phase === 'ROUND_RESULT' ? 'Fim da rodada!' : 'Jogue 1 carta válida!'}
        tone="purple"
        icon={<Skull className="w-4 h-4" />}
      />

      <div className="surface-card p-3.5 space-y-3">
        {pub.phase === 'BIDDING' && (
          <>
            <div className="flex flex-wrap justify-center gap-2">
              {myHand.map((c) => <SkullCardChip key={c.id} card={c} />)}
            </div>
            <div className="flex flex-wrap justify-center gap-1.5">
              {Array.from({ length: pub.round + 1 }, (_, n) => n).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    const res = applySkullBid(pub, secret, targetUid, n);
                    setPub(res.publicState);
                    setSecret(res.secretState);
                    setUnlockedFor(null);
                    setBidIdx((i) => i + 1);
                  }}
                  className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#6D28D9] to-[#7C3AED] text-white font-bold"
                >
                  {n}
                </button>
              ))}
            </div>
          </>
        )}

        {pub.phase === 'PLAYING' && (
          <>
            <div className="flex flex-wrap justify-center gap-2 min-h-[84px] p-2 rounded-2xl bg-sky-900/10">
              {pub.currentPlays.map((pl) => (
                <SkullCardChip key={pl.playerId} card={pl.card} />
              ))}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {myHand.map((c) => {
                const ok = legalIds.includes(c.id);
                return (
                  <SkullCardChip
                    key={c.id}
                    card={c}
                    disabled={!ok}
                    onClick={() => {
                      if (!ok) return;
                      playSfx('card');
                      const res = applySkullPlayCard(pub, secret, targetUid, c.id, 'pirate', playersMap);
                      setPub(res.publicState);
                      setSecret(res.secretState);
                      setUnlockedFor(null);
                    }}
                  />
                );
              })}
            </div>
          </>
        )}

        {pub.phase === 'ROUND_RESULT' && (
          <div className="text-center space-y-2">
            <p className="text-xs font-bold">{pub.lastTrickBanner}</p>
            <button
              type="button"
              onClick={() => {
                const snap = applyNextSkullRound(pub);
                setPub(snap.publicState);
                if (snap.secretState) setSecret(snap.secretState);
                setBidIdx(0);
                setUnlockedFor(null);
              }}
              className="btn-primary text-xs py-2.5 px-6"
            >
              Próxima Rodada
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export const skullKingPlugin: HubGamePlugin<
  SkullPublicState,
  SkullPrivateState,
  SkullSecretState
> = {
  id: 'skull-king',
  manifest: {
    id: 'skull-king',
    name: 'Skull King',
    tagline: 'Apostas secretas, Piratas, Sereias e Kraken',
    description:
      '10 rodadas de vazas com aposta secreta simultânea! Domine Piratas, Sereias, o temido Rei Caveira, Kraken e Baleia Branca.',
    minPlayers: 2,
    maxPlayers: 8,
    avgDuration: '20–35 min',
    accentGradient: 'from-[#0EA5E9] via-[#18181B] to-[#F59E0B]',
    badgeText: 'Vazas & Blefe',
    path: '/games/skull-king/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'cards',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Em cada rodada (1 a 10), aposte secretamente quantas vazas vai ganhar.',
      'Siga o naipe puxado quando possível; cartas especiais podem ser jogadas a qualquer hora.',
      'Hierarquia: Sereia vence Rei Caveira (+50) > Rei Caveira vence Piratas (+30) > Pirata vence Sereia (+20).',
      'Kraken destrói a vaza (ninguém leva) e Baleia Branca anula especiais.',
    ],
  },
  houseRulesSchema: HOUSE_RULES_SCHEMA,
  async init({ players, houseRules, setState }) {
    await setState(createSkullKingMatch(players, houseRules));
  },
  async onAction(ctx, action) {
    const { room, publicState, secretState } = ctx;
    if (!secretState) return;
    const isHost = room.meta.hostId === action.senderId;
    const playersMap = room.players || {};

    const commit = async (res: ReturnType<typeof applySkullBid>) => {
      await ctx.updateAllPrivate(res.privateByPlayer);
      await ctx.updateSecret(res.secretState);
      await ctx.updatePublic(res.publicState);
    };

    switch (action.type) {
      case 'SUBMIT_BID':
        await commit(applySkullBid(publicState, secretState, action.senderId, Number(action.payload?.bid ?? 0)));
        break;
      case 'PLAY_CARD':
        await commit(
          applySkullPlayCard(
            publicState,
            secretState,
            action.senderId,
            String(action.payload?.cardId || ''),
            action.payload?.tigressMode as 'pirate' | 'escape' | undefined,
            playersMap
          )
        );
        break;
      case 'NEXT_ROUND':
        if (!isHost) return;
        {
          const snap = applyNextSkullRound(publicState);
          if (snap.privateByPlayer) await ctx.updateAllPrivate(snap.privateByPlayer);
          if (snap.secretState) await ctx.updateSecret(snap.secretState);
          await ctx.updatePublic(snap.publicState);
        }
        break;
      case 'PLAY_AGAIN':
        if (!isHost) return;
        {
          const roster = Object.values(playersMap).filter((p) => p.role !== 'spectator');
          const snap = createSkullKingMatch(roster, room.houseRules?.['skull-king'] || {});
          if (snap.privateByPlayer) await ctx.updateAllPrivate(snap.privateByPlayer);
          if (snap.secretState) await ctx.updateSecret(snap.secretState);
          await ctx.updatePublic(snap.publicState);
        }
        break;
    }
  },
  render: SkullKingOnlineView,
  renderLocal: SkullKingLocalMode,
};

export default skullKingPlugin;
