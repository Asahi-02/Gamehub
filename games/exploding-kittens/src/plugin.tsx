import React, { useState } from 'react';
import { Bomb, Check, Flame, ShieldAlert } from 'lucide-react';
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
  applyDrawKittenCard,
  applyGiveFavorCard,
  applyPlayCatPair,
  applyPlayKittenCard,
  applyPlayNope,
  applyReinsertBomb,
  applyResolveNopeWindow,
  createKittensMatch,
  KITTEN_META,
  type KittenCard,
  type KittenPrivateState,
  type KittenPublicState,
  type KittenSecretState,
} from './kittensEngine';

const HOUSE_RULES_SCHEMA: HouseRuleField[] = [
  {
    key: 'startingHandSize',
    label: 'Cartas Iniciais (+1 Desarme)',
    type: 'select',
    defaultValue: 5,
    options: [
      { value: 5, label: '5 cartas + Desarme (Rápido)' },
      { value: 7, label: '7 cartas + Desarme (Clássico)' },
    ],
  },
  {
    key: 'nopeWindowSec',
    label: 'Janela de NOPE!',
    type: 'select',
    defaultValue: 8,
    options: [
      { value: 6, label: '6s (Frenético)' },
      { value: 8, label: '8s (Padrão)' },
      { value: 12, label: '12s (Calmo)' },
    ],
  },
];

const KCard: React.FC<{
  card: KittenCard;
  selected?: boolean;
  onClick?: () => void;
}> = ({ card, selected, onClick }) => {
  const m = KITTEN_META[card.kind];
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`shrink-0 w-[76px] h-[104px] rounded-2xl border-2 p-1.5 flex flex-col items-center justify-between text-center shadow-md transition-all ${m.color} ${
        selected ? '-translate-y-2 ring-2 ring-emerald-400' : ''
      } ${onClick ? 'cursor-pointer hover:-translate-y-1 active:scale-95' : ''}`}
    >
      <span className="text-xl leading-none">{m.emoji}</span>
      <span className="text-[11px] font-black leading-tight">{m.name}</span>
      <span className="text-[9px] leading-tight opacity-85">{m.desc}</span>
    </Tag>
  );
};

const KittensOnlineView: React.FC<
  GameRenderProps<KittenPublicState, KittenPrivateState>
> = ({ room, uid, isHost, isSpectator, publicState, privateState, serverOffset, dispatchAction, returnToLobby }) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetPickFor, setTargetPickFor] = useState<{ kind: 'favor' | 'cat_pair'; cardIds: string[] } | null>(null);
  const [insertPos, setInsertPos] = useState(0);

  const isAlive = Boolean(publicState && !(publicState.eliminatedIds || []).includes(uid));
  const isMyTurn = Boolean(publicState && !isSpectator && isAlive && publicState.phase === 'PLAYING' && publicState.activePlayerId === uid);
  const mustFavor = Boolean(publicState && publicState.phase === 'FAVOR_GIVE' && publicState.favorGiverId === uid);
  const mustDefuse = Boolean(publicState && publicState.phase === 'DEFUSE_REINSERT' && publicState.defusingPlayerId === uid);
  useTurnNotification(isMyTurn || mustFavor || mustDefuse, 'Sua vez no Exploding Kittens');

  if (!publicState) return null;
  const myHand = privateState?.hand || [];
  const peekCards = privateState?.peekCards || [];
  const hasNope = myHand.some((c) => c.kind === 'nope');
  const activePlayer = room.players?.[publicState.activePlayerId];
  const bombPct = publicState.deckCount > 0 ? Math.round((publicState.bombsInDeck / publicState.deckCount) * 100) : 0;

  if (publicState.phase === 'FINISHED') {
    const entries = publicState.playerOrder
      .map((id) => ({
        id,
        name: room.players?.[id]?.name || 'Jogador',
        avatarIcon: room.players?.[id]?.avatarIcon,
        avatarColor: room.players?.[id]?.avatarColor,
        score: publicState.eliminatedIds.includes(id) ? 0 : 1,
        subtitle: publicState.eliminatedIds.includes(id) ? 'Explodiu 💥' : 'Sobrevivente 🏆',
      }))
      .sort((a, b) => b.score - a.score);
    const winnerLabel = `${entries[0]?.name || 'Vencedor'} Sobreviveu!`;
    return (
      <MatchPodiumCard
        title="Exploding Kittens"
        winnerLabel={winnerLabel}
        entries={entries}
        scoreSuffix="vida"
        isHost={isHost}
        matchResultPayload={{
          matchId: publicState.matchId,
          roomCode: room.meta.code,
          gameId: 'exploding-kittens',
          gameName: 'Exploding Kittens',
          winnerLabel,
          players: entries.map((e) => ({
            uid: e.id,
            name: e.name,
            avatarIcon: e.avatarIcon || '💣',
            avatarColor: e.avatarColor || '#7C3AED',
            score: e.score,
            won: e.score > 0,
          })),
        }}
        onPlayAgain={() => dispatchAction('PLAY_AGAIN')}
        onReturn={returnToLobby}
      />
    );
  }

  const othersAlive = publicState.playerOrder.filter((id) => id !== uid && !(publicState.eliminatedIds || []).includes(id));

  return (
    <div className="max-w-5xl mx-auto space-y-2.5 sm:space-y-3">
      <CoachBanner
        stepLabel={`Monte: ${publicState.deckCount} cartas · Risco de bomba: ${bombPct}% (${publicState.bombsInDeck})`}
        title={
          publicState.phase === 'NOPE_WINDOW'
            ? publicState.pendingAction?.label || 'Janela de NOPE!'
            : publicState.phase === 'DEFUSE_REINSERT'
            ? mustDefuse
              ? 'Você DESARMOU! Escolha onde esconder a bomba!'
              : 'Bomba desarmada — escolhendo posição...'
            : publicState.phase === 'FAVOR_GIVE'
            ? mustFavor
              ? 'Favor! Escolha 1 carta sua para entregar.'
              : 'Aguardando carta do Favor...'
            : isMyTurn
            ? `Sua vez (${publicState.turnsRemaining} compra${publicState.turnsRemaining > 1 ? 's' : ''})! Jogue cartas ou compre.`
            : `Vez de ${activePlayer?.name || 'jogador'}...`
        }
        tone={bombPct >= 40 || publicState.phase === 'NOPE_WINDOW' ? 'amber' : 'purple'}
        icon={<Bomb className="w-4 h-4" />}
        rightSlot={
          publicState.phase === 'NOPE_WINDOW' ? (
            <SyncedTimer
              endsAt={publicState.turnEndsAt}
              pausedRemainingMs={publicState.pausedRemainingMs}
              durationSec={publicState.nopeWindowSec}
              serverOffset={serverOffset}
              compact
            />
          ) : undefined
        }
      />

      {/* Players Strip */}
      <div className="flex flex-wrap gap-1.5 justify-center">
        {publicState.playerOrder.map((id) => {
          const p = room.players?.[id];
          const dead = (publicState.eliminatedIds || []).includes(id);
          return (
            <span
              key={id}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border-2 ${
                dead
                  ? 'opacity-40 line-through border-rose-400'
                  : publicState.activePlayerId === id
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : 'border-slate-200 dark:border-white/10 bg-white/90 dark:bg-white/5'
              }`}
            >
              {p?.avatarIcon} {p?.name} ({publicState.handCounts[id] || 0}🃏)
            </span>
          );
        })}
      </div>

      {/* Private See Future Banner */}
      {peekCards.length > 0 && (
        <div className="surface-card p-3 border-2 border-purple-500/50 text-center space-y-2">
          <p className="text-xs font-extrabold text-purple-600 dark:text-purple-300">
            🔮 Topo do Monte (apenas você vê):
          </p>
          <div className="flex justify-center gap-2">
            {peekCards.map((c, i) => (
              <div key={c.id} className="flex flex-col items-center gap-0.5">
                <span className="text-[9px] font-bold text-slate-400">{i + 1}ª</span>
                <KCard card={c} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Center Action Area */}
      <div className="surface-card p-3.5 sm:p-4 text-center space-y-3">
        {publicState.phase === 'PLAYING' && (
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              disabled={!isMyTurn}
              onClick={() => {
                playSfx('card');
                dispatchAction('DRAW_CARD');
              }}
              className="btn-primary px-7 py-4 text-base shadow-xl"
            >
              <Bomb className="w-5 h-5" />
              Comprar Carta ({publicState.deckCount})
            </button>
            {publicState.topDiscard && (
              <div className="flex flex-col items-center gap-1">
                <span className="text-[10px] font-bold uppercase text-slate-400">Última</span>
                <KCard card={publicState.topDiscard} />
              </div>
            )}
          </div>
        )}

        {publicState.phase === 'NOPE_WINDOW' && publicState.pendingAction && (
          <div className="space-y-2.5">
            <p className="text-sm font-bold">
              {publicState.pendingAction.label}{' '}
              {publicState.pendingAction.noped && <span className="text-rose-500">(ANULADA!)</span>}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {hasNope && isAlive && (
                <button
                  type="button"
                  onClick={() => {
                    playSfx('reveal');
                    dispatchAction('PLAY_NOPE');
                  }}
                  className="px-5 py-2.5 rounded-2xl bg-zinc-900 text-amber-300 border-2 border-amber-400 font-black text-sm"
                >
                  ✋ {publicState.pendingAction.noped ? 'YUP!' : 'NOPE!'}
                </button>
              )}
              {isAlive && !(publicState.passedNopeIds || []).includes(uid) && (
                <button type="button" onClick={() => dispatchAction('PASS_NOPE_WINDOW')} className="btn-emerald text-xs py-2.5 px-5">
                  <Check className="w-4 h-4" /> Aceitar
                </button>
              )}
              {isHost && (
                <button type="button" onClick={() => dispatchAction('FORCE_RESOLVE_NOPE')} className="btn-ghost text-xs py-2 px-3">
                  Host: Resolver
                </button>
              )}
            </div>
          </div>
        )}

        {publicState.phase === 'DEFUSE_REINSERT' && mustDefuse && (
          <div className="space-y-3">
            <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
              Posição da Bomba no monte (0 = topo, {publicState.deckCount} = fundo): <strong>{insertPos}</strong>
            </p>
            <input
              type="range"
              min={0}
              max={publicState.deckCount}
              value={insertPos}
              onChange={(e) => setInsertPos(Number(e.target.value))}
              className="w-full max-w-sm accent-rose-500"
            />
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => dispatchAction('REINSERT_BOMB', { positionIndex: 0 })} className="btn-ghost text-xs py-1.5 px-3">Topo</button>
              <button type="button" onClick={() => dispatchAction('REINSERT_BOMB', { positionIndex: Math.floor(publicState.deckCount / 2) })} className="btn-ghost text-xs py-1.5 px-3">Meio</button>
              <button type="button" onClick={() => dispatchAction('REINSERT_BOMB', { positionIndex: publicState.deckCount })} className="btn-ghost text-xs py-1.5 px-3">Fundo</button>
              <button type="button" onClick={() => dispatchAction('REINSERT_BOMB', { positionIndex: insertPos })} className="btn-emerald text-xs py-2 px-5">Esconder na Posição {insertPos}</button>
            </div>
          </div>
        )}

        {targetPickFor && (
          <div className="flex flex-wrap items-center justify-center gap-2 p-2.5 rounded-2xl bg-pink-500/10 border border-pink-500/40">
            <span className="text-xs font-bold">Escolha o alvo:</span>
            {othersAlive.map((tid) => (
              <button
                key={tid}
                type="button"
                onClick={() => {
                  if (targetPickFor.kind === 'favor') {
                    dispatchAction('PLAY_CARD', { cardId: targetPickFor.cardIds[0], targetId: tid });
                  } else {
                    dispatchAction('PLAY_CAT_PAIR', { cardIds: targetPickFor.cardIds, targetId: tid });
                  }
                  setTargetPickFor(null);
                  setSelectedIds([]);
                }}
                className="btn-primary text-xs py-1.5 px-3"
              >
                {room.players?.[tid]?.name}
              </button>
            ))}
            <button type="button" onClick={() => setTargetPickFor(null)} className="btn-ghost text-xs py-1.5 px-3">Cancelar</button>
          </div>
        )}
      </div>

      {/* My Hand */}
      {!isSpectator && isAlive && (
        <div className="surface-card p-3 space-y-2 border-2 border-[#7C3AED]/30">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase text-[#6D28D9] dark:text-[#C084FC]">
              Sua Mão ({myHand.length})
            </span>
            {selectedIds.length === 2 && isMyTurn && (
              <button
                type="button"
                onClick={() => setTargetPickFor({ kind: 'cat_pair', cardIds: selectedIds })}
                className="btn-emerald text-xs py-1 px-3"
              >
                <Flame className="w-3.5 h-3.5" /> Roubar com Par!
              </button>
            )}
          </div>

          <div className="w-full overflow-x-auto pb-2 pt-1">
            <div className="flex items-end gap-2 min-w-max mx-auto justify-start sm:justify-center">
              {myHand.map((c) => (
                <KCard
                  key={c.id}
                  card={c}
                  selected={selectedIds.includes(c.id)}
                  onClick={() => {
                    if (mustFavor) {
                      dispatchAction('GIVE_FAVOR_CARD', { cardId: c.id });
                      return;
                    }
                    if (!isMyTurn) return;
                    if (KITTEN_META[c.kind].isCat) {
                      setSelectedIds((prev) =>
                        prev.includes(c.id) ? prev.filter((x) => x !== c.id) : prev.length < 2 ? [...prev, c.id] : [prev[1], c.id]
                      );
                      return;
                    }
                    if (c.kind === 'favor') {
                      setTargetPickFor({ kind: 'favor', cardIds: [c.id] });
                      return;
                    }
                    if (['attack', 'skip', 'see_future', 'shuffle'].includes(c.kind)) {
                      playSfx('card');
                      dispatchAction('PLAY_CARD', { cardId: c.id });
                    }
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      <ActionLogFeed entries={publicState.log || []} maxItems={6} />
    </div>
  );
};

const KittensLocalMode: React.FC<LocalGameRenderProps> = ({ onExit }) => {
  const [rules, setRules] = useState<Record<string, unknown>>(() =>
    getDefaultHouseRules(HOUSE_RULES_SCHEMA)
  );
  const [players, setPlayers] = useState<HubRoomPlayer[]>([]);
  const [pub, setPub] = useState<KittenPublicState | null>(null);
  const [secret, setSecret] = useState<KittenSecretState | null>(null);
  const [unlockedFor, setUnlockedFor] = useState<string | null>(null);

  const playersMap: Record<string, HubRoomPlayer> = {};
  players.forEach((p) => { playersMap[p.id] = p; });

  const startGame = (roster: HubRoomPlayer[]) => {
    setPlayers(roster);
    const snap = createKittensMatch(roster, rules);
    setPub(snap.publicState);
    setSecret(snap.secretState || null);
    setUnlockedFor(null);
  };

  if (!pub || !secret) {
    return (
      <LocalPlayersSetup
        gameName="Exploding Kittens"
        tagline="Bombas, Desarme, Pular, Ataque, Ver o Futuro e NOPE no mesmo aparelho!"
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
        score: pub.eliminatedIds.includes(id) ? 0 : 1,
      }))
      .sort((a, b) => b.score - a.score);
    return (
      <MatchPodiumCard
        title="Exploding Kittens — Local"
        winnerLabel={`${entries[0]?.name || 'Vencedor'} Sobreviveu!`}
        entries={entries}
        scoreSuffix="vida"
        isHost
        isLocal
        onPlayAgain={() => startGame(players)}
        onReturn={onExit}
      />
    );
  }

  const targetUid =
    pub.phase === 'DEFUSE_REINSERT' && pub.defusingPlayerId
      ? pub.defusingPlayerId
      : pub.phase === 'FAVOR_GIVE' && pub.favorGiverId
      ? pub.favorGiverId
      : pub.activePlayerId;

  if (pub.phase !== 'NOPE_WINDOW' && unlockedFor !== targetUid) {
    const curr = playersMap[targetUid];
    return (
      <PassDeviceGate
        playerName={curr?.name || 'Jogador'}
        avatarIcon={curr?.avatarIcon}
        avatarColor={curr?.avatarColor}
        subtitle={`Monte: ${pub.deckCount} cartas (${pub.bombsInDeck} bomba(s)). Os outros não olhem!`}
        actionLabel={`Sou ${curr?.name} — Ver minha mão`}
        onConfirm={() => setUnlockedFor(targetUid)}
      />
    );
  }

  const myHand = secret.hands[targetUid] || [];
  const peekCards = secret.peekByPlayer?.[targetUid] || [];
  const curr = playersMap[targetUid];

  return (
    <div className="max-w-3xl mx-auto space-y-3">
      <CoachBanner
        stepLabel={`Monte: ${pub.deckCount} · Bombas: ${pub.bombsInDeck}`}
        title={
          pub.phase === 'NOPE_WINDOW'
            ? pub.pendingAction?.label || 'NOPE!'
            : pub.phase === 'DEFUSE_REINSERT'
            ? 'DESARMOU! Escolha onde esconder a bomba:'
            : `Vez de ${curr?.name} (${pub.turnsRemaining} turno(s))`
        }
        tone="amber"
        icon={<ShieldAlert className="w-4 h-4" />}
      />

      {peekCards.length > 0 && (
        <div className="surface-card p-3 flex justify-center gap-2 border-2 border-purple-500/40">
          {peekCards.map((c) => <KCard key={c.id} card={c} />)}
        </div>
      )}

      <div className="surface-card p-4 text-center space-y-3">
        {pub.phase === 'PLAYING' && (
          <button
            type="button"
            onClick={() => {
              const res = applyDrawKittenCard(pub, secret, targetUid, playersMap);
              setPub(res.publicState);
              setSecret(res.secretState);
              if (res.publicState.phase !== 'DEFUSE_REINSERT') setUnlockedFor(null);
            }}
            className="btn-primary px-7 py-3.5 text-sm"
          >
            <Bomb className="w-4 h-4" /> Comprar Carta ({pub.deckCount})
          </button>
        )}

        {pub.phase === 'NOPE_WINDOW' && (
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                const res = applyResolveNopeWindow(pub, secret, targetUid, playersMap, true);
                setPub(res.publicState);
                setSecret(res.secretState);
                if (res.publicState.activePlayerId !== targetUid) setUnlockedFor(null);
              }}
              className="btn-emerald text-xs py-2.5 px-5"
            >
              Ninguém deu NOPE — Resolver
            </button>
          </div>
        )}

        {pub.phase === 'DEFUSE_REINSERT' && (
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                const res = applyReinsertBomb(pub, secret, targetUid, 0, playersMap);
                setPub(res.publicState);
                setSecret(res.secretState);
                setUnlockedFor(null);
              }}
              className="btn-ghost text-xs py-2 px-4"
            >
              Colocar no Topo
            </button>
            <button
              type="button"
              onClick={() => {
                const res = applyReinsertBomb(pub, secret, targetUid, Math.floor(pub.deckCount / 2), playersMap);
                setPub(res.publicState);
                setSecret(res.secretState);
                setUnlockedFor(null);
              }}
              className="btn-emerald text-xs py-2 px-4"
            >
              Colocar no Meio
            </button>
            <button
              type="button"
              onClick={() => {
                const res = applyReinsertBomb(pub, secret, targetUid, pub.deckCount, playersMap);
                setPub(res.publicState);
                setSecret(res.secretState);
                setUnlockedFor(null);
              }}
              className="btn-primary text-xs py-2 px-4"
            >
              Colocar no Fundo
            </button>
          </div>
        )}
      </div>

      {pub.phase === 'PLAYING' && (
        <div className="surface-card p-3 overflow-x-auto">
          <div className="flex gap-2 min-w-max mx-auto justify-start sm:justify-center">
            {myHand.map((c) => (
              <KCard
                key={c.id}
                card={c}
                onClick={() => {
                  if (['attack', 'skip', 'see_future', 'shuffle'].includes(c.kind)) {
                    const res = applyPlayKittenCard(pub, secret, targetUid, c.id, null, playersMap, 0);
                    setPub(res.publicState);
                    setSecret(res.secretState);
                  }
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const explodingKittensPlugin: HubGamePlugin<
  KittenPublicState,
  KittenPrivateState,
  KittenSecretState
> = {
  id: 'exploding-kittens',
  manifest: {
    id: 'exploding-kittens',
    name: 'Exploding Kittens',
    tagline: 'Bombas, Desarme, Ver o Futuro e NOPE!',
    description:
      'Compre cartas torcendo para não explodir! Use Desarme para esconder a bomba de volta no monte, Ataque, Pular, Ver o Futuro e interrompa tudo com NOPE!',
    minPlayers: 2,
    maxPlayers: 6,
    avgDuration: '10–20 min',
    accentGradient: 'from-[#EF4444] via-[#F59E0B] to-[#7C3AED]',
    badgeText: 'Caos & Cartas',
    path: '/games/exploding-kittens/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'cards',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Cada jogador começa com 1 Desarme e cartas de ação. As bombas ficam misturadas no monte.',
      'No seu turno, jogue quantas ações quiser e termine comprando 1 carta (a menos que jogue Pular ou Ataque).',
      'Puxou a bomba? Com Desarme você escolhe a posição exata para devolvê-la ao monte; sem Desarme você explode!',
      'Durante a janela de NOPE!, qualquer jogador vivo com NOPE pode anular a ação (ou anular o NOPE!).',
    ],
  },
  houseRulesSchema: HOUSE_RULES_SCHEMA,
  async init({ players, houseRules, setState }) {
    await setState(createKittensMatch(players, houseRules));
  },
  async onAction(ctx, action) {
    const { room, publicState, secretState, serverOffset } = ctx;
    if (!secretState) return;
    const isHost = room.meta.hostId === action.senderId;
    const playersMap = room.players || {};

    const commit = async (res: ReturnType<typeof applyDrawKittenCard>) => {
      await ctx.updateAllPrivate(res.privateByPlayer);
      await ctx.updateSecret(res.secretState);
      await ctx.updatePublic(res.publicState);
    };

    switch (action.type) {
      case 'PLAY_CARD':
        await commit(
          applyPlayKittenCard(
            publicState,
            secretState,
            action.senderId,
            String(action.payload?.cardId || ''),
            action.payload?.targetId ? String(action.payload.targetId) : null,
            playersMap,
            serverOffset
          )
        );
        break;
      case 'PLAY_CAT_PAIR':
        await commit(
          applyPlayCatPair(
            publicState,
            secretState,
            action.senderId,
            (action.payload?.cardIds || []) as [string, string],
            String(action.payload?.targetId || ''),
            playersMap,
            serverOffset
          )
        );
        break;
      case 'PLAY_NOPE':
        await commit(applyPlayNope(publicState, secretState, action.senderId, playersMap, serverOffset));
        break;
      case 'PASS_NOPE_WINDOW':
        await commit(applyResolveNopeWindow(publicState, secretState, action.senderId, playersMap, false));
        break;
      case 'FORCE_RESOLVE_NOPE':
        if (!isHost) return;
        await commit(applyResolveNopeWindow(publicState, secretState, action.senderId, playersMap, true));
        break;
      case 'GIVE_FAVOR_CARD':
        await commit(applyGiveFavorCard(publicState, secretState, action.senderId, String(action.payload?.cardId || ''), playersMap));
        break;
      case 'DRAW_CARD':
        await commit(applyDrawKittenCard(publicState, secretState, action.senderId, playersMap));
        break;
      case 'REINSERT_BOMB':
        await commit(applyReinsertBomb(publicState, secretState, action.senderId, Number(action.payload?.positionIndex ?? 0), playersMap));
        break;
      case 'PLAY_AGAIN':
        if (!isHost) return;
        {
          const roster = Object.values(playersMap).filter((p) => p.role !== 'spectator');
          const snap = createKittensMatch(roster, room.houseRules?.['exploding-kittens'] || {});
          if (snap.privateByPlayer) await ctx.updateAllPrivate(snap.privateByPlayer);
          if (snap.secretState) await ctx.updateSecret(snap.secretState);
          await ctx.updatePublic(snap.publicState);
        }
        break;
    }
  },
  render: KittensOnlineView,
  renderLocal: KittensLocalMode,
};

export default explodingKittensPlugin;
