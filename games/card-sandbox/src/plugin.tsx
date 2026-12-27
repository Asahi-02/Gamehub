import React, { useState } from 'react';
import {
  ArrowDownUp,
  Eye,
  EyeOff,
  Layers,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Trash2,
} from 'lucide-react';
import {
  ActionLogFeed,
  CardHandFan,
  CoachBanner,
  getDefaultHouseRules,
  LocalPlayersSetup,
  PassDeviceGate,
  PlayingCardTile,
  playSfx,
  type GameRenderProps,
  type HouseRuleField,
  type HubGamePlugin,
  type HubRoomPlayer,
  type LocalGameRenderProps,
} from '@hub/game-sdk';
import {
  applyClearTableToDiscard,
  applyDealAll,
  applyDrawToHand,
  applyDrawToTable,
  applyFlipTableCard,
  applyPlayFromHand,
  applyRecollectAll,
  applyShuffleDeck,
  applySortHand,
  applyTakeTableCard,
  createSandboxMatch,
  type SandboxPrivateState,
  type SandboxPublicState,
  type SandboxSecretState,
} from './sandboxEngine';

const HOUSE_RULES_SCHEMA: HouseRuleField[] = [
  {
    key: 'deckCount',
    label: 'Quantidade de Baralhos',
    type: 'select',
    defaultValue: 1,
    options: [
      { value: 1, label: '1 Baralho (52 cartas)' },
      { value: 2, label: '2 Baralhos (104 cartas)' },
    ],
  },
  {
    key: 'includeJokers',
    label: 'Incluir Coringas (2 por baralho)',
    type: 'boolean',
    defaultValue: true,
  },
  {
    key: 'initialDeal',
    label: 'Cartas Iniciais por Jogador',
    type: 'select',
    defaultValue: 5,
    options: [
      { value: 0, label: '0 (Começar vazio)' },
      { value: 5, label: '5 cartas' },
      { value: 7, label: '7 cartas' },
      { value: 9, label: '9 cartas' },
      { value: 11, label: '11 cartas' },
    ],
  },
];

const SandboxOnlineView: React.FC<
  GameRenderProps<SandboxPublicState, SandboxPrivateState>
> = ({ room, uid, isHost, isSpectator, publicState, privateState, dispatchAction }) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hideHand, setHideHand] = useState(false);

  if (!publicState) return null;

  const myHand = privateState?.hand || [];
  const tableCards = publicState.tableCards || [];
  const playerOrder = publicState.playerOrder || [];
  const handCounts = publicState.handCounts || {};
  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="max-w-5xl mx-auto space-y-2.5 sm:space-y-3">
      <CoachBanner
        stepLabel={`Monte: ${publicState.deckCount} · Descarte: ${publicState.discardCount} · Mesa: ${tableCards.length}`}
        title="Mesa Livre de Baralho"
        description="Invente qualquer jogo na call! Clique em cartas da mesa para virar ou recolher."
        tone="purple"
        icon={<Layers className="w-4 h-4" />}
      />

      {/* Hand counts strip */}
      <div className="flex flex-wrap gap-1.5 justify-center">
        {playerOrder.map((id) => {
          const p = room.players?.[id];
          return (
            <span
              key={id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-white/90 dark:bg-white/5 border border-slate-200 dark:border-white/10"
            >
              <span>{p?.avatarIcon} {p?.name || 'Jogador'}</span>
              <span className="px-1.5 py-0.5 rounded-full bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC] text-[10px] font-extrabold tabular-nums">
                {handCounts[id] || 0}🃏
              </span>
            </span>
          );
        })}
      </div>

      {/* Shared Table */}
      <div className="surface-card p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={isSpectator || publicState.deckCount === 0}
              onClick={() => {
                playSfx('card');
                dispatchAction('DRAW_TO_HAND');
              }}
              className="flex flex-col items-center gap-1 disabled:opacity-45"
              title="Comprar 1 carta para sua mão"
            >
              <PlayingCardTile faceDown size="sm" badge={String(publicState.deckCount)} />
              <span className="text-[10px] font-extrabold uppercase text-[#7C3AED] dark:text-[#C084FC]">
                Comprar
              </span>
            </button>

            <div className="flex flex-col items-center gap-1">
              {publicState.topDiscard ? (
                <PlayingCardTile card={publicState.topDiscard} size="sm" badge={String(publicState.discardCount)} />
              ) : (
                <div className="w-12 h-[68px] rounded-xl border-2 border-dashed border-slate-300 dark:border-white/20 flex items-center justify-center text-[10px] text-slate-400 font-bold">
                  Vazio
                </div>
              )}
              <span className="text-[10px] font-extrabold uppercase text-slate-400">Descarte</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {!isSpectator && (
              <>
                <button
                  type="button"
                  disabled={publicState.deckCount === 0}
                  onClick={() => dispatchAction('DRAW_TO_TABLE', { faceDown: false })}
                  className="btn-ghost text-xs py-1.5 px-2.5"
                >
                  +1 Mesa
                </button>
                <button
                  type="button"
                  disabled={tableCards.length === 0}
                  onClick={() => dispatchAction('CLEAR_TABLE_TO_DISCARD')}
                  className="btn-ghost text-xs py-1.5 px-2.5"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Limpar Mesa
                </button>
              </>
            )}
            {isHost && (
              <>
                <button
                  type="button"
                  onClick={() => dispatchAction('DEAL_ALL', { count: 1 })}
                  className="btn-lilac text-xs py-1.5 px-2.5"
                >
                  +1 Todos
                </button>
                <button
                  type="button"
                  onClick={() => dispatchAction('SHUFFLE_DECK')}
                  className="btn-ghost text-xs py-1.5 px-2.5"
                >
                  <Shuffle className="w-3.5 h-3.5" /> Embaralhar
                </button>
                <button
                  type="button"
                  onClick={() => dispatchAction('RECOLLECT_ALL')}
                  className="btn-ghost text-xs py-1.5 px-2.5 text-rose-500"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Recolher
                </button>
              </>
            )}
          </div>
        </div>

        {/* Cards on the table */}
        <div className="rounded-2xl bg-emerald-900/10 dark:bg-emerald-950/30 border border-emerald-500/25 p-3 min-h-[112px]">
          {tableCards.length === 0 ? (
            <p className="text-xs text-slate-400 italic text-center py-7">
              Mesa vazia — jogue cartas da sua mão ou clique em &ldquo;+1 Mesa&rdquo;.
            </p>
          ) : (
            <div className="flex flex-wrap justify-center gap-2">
              {tableCards.map((tc, idx) => (
                <div key={`${tc.card.id}_${idx}`} className="flex flex-col items-center gap-1">
                  <PlayingCardTile
                    card={tc.card}
                    faceDown={tc.faceDown}
                    size="sm"
                    onClick={
                      !isSpectator
                        ? () => {
                            playSfx('card');
                            dispatchAction('FLIP_TABLE_CARD', { index: idx });
                          }
                        : undefined
                    }
                  />
                  {!isSpectator && (
                    <button
                      type="button"
                      onClick={() => dispatchAction('TAKE_TABLE_CARD', { index: idx })}
                      className="text-[10px] font-bold text-[#7C3AED] dark:text-[#C084FC] hover:underline"
                    >
                      Pegar
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Private Hand */}
      {!isSpectator && (
        <div className="surface-card p-3 sm:p-4 space-y-2 border-2 border-[#7C3AED]/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase text-[#6D28D9] dark:text-[#C084FC]">
              Sua Mão ({myHand.length}) {selectedIds.length > 0 && `· ${selectedIds.length} sel.`}
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => dispatchAction('SORT_HAND', { mode: 'suit' })}
                className="btn-ghost text-[11px] py-1 px-2.5"
              >
                <ArrowDownUp className="w-3 h-3" /> Naipe
              </button>
              <button
                type="button"
                onClick={() => dispatchAction('SORT_HAND', { mode: 'rank' })}
                className="btn-ghost text-[11px] py-1 px-2.5"
              >
                <RefreshCw className="w-3 h-3" /> Valor
              </button>
              <button
                type="button"
                onClick={() => setHideHand((v) => !v)}
                className="btn-ghost text-[11px] py-1 px-2.5"
              >
                {hideHand ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              </button>
            </div>
          </div>

          <CardHandFan
            cards={myHand}
            selectedIds={selectedIds}
            faceDown={hideHand}
            size="md"
            onCardClick={(c) => toggleSelect(c.id)}
          />

          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={() => {
                playSfx('card');
                dispatchAction('PLAY_FROM_HAND', { cardIds: selectedIds, faceDown: false });
                setSelectedIds([]);
              }}
              className="btn-emerald text-xs py-2 px-4"
            >
              Jogar Virada p/ Cima ({selectedIds.length})
            </button>
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={() => {
                playSfx('card');
                dispatchAction('PLAY_FROM_HAND', { cardIds: selectedIds, faceDown: true });
                setSelectedIds([]);
              }}
              className="btn-lilac text-xs py-2 px-4"
            >
              Jogar Oculta ({selectedIds.length})
            </button>
          </div>
        </div>
      )}

      <ActionLogFeed entries={publicState.log || []} maxItems={6} />
    </div>
  );
};

const SandboxLocalMode: React.FC<LocalGameRenderProps> = ({ onExit }) => {
  const [rules, setRules] = useState<Record<string, unknown>>(() =>
    getDefaultHouseRules(HOUSE_RULES_SCHEMA)
  );
  const [players, setPlayers] = useState<HubRoomPlayer[]>([]);
  const [pub, setPub] = useState<SandboxPublicState | null>(null);
  const [secret, setSecret] = useState<SandboxSecretState | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [unlocked, setUnlocked] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const playersMap: Record<string, HubRoomPlayer> = {};
  players.forEach((p) => {
    playersMap[p.id] = p;
  });

  const startGame = (roster: HubRoomPlayer[]) => {
    setPlayers(roster);
    const snap = createSandboxMatch(roster, rules);
    setPub(snap.publicState);
    setSecret(snap.secretState || null);
    setActiveIdx(0);
    setUnlocked(roster.length <= 1);
    setSelectedIds([]);
  };

  if (!pub || !secret) {
    return (
      <LocalPlayersSetup
        gameName="Mesa Livre de Baralho"
        tagline="Baralho livre para jogar qualquer jogo em grupo no mesmo aparelho!"
        minPlayers={1}
        maxPlayers={8}
        houseRulesSchema={HOUSE_RULES_SCHEMA}
        houseRules={rules}
        onChangeHouseRules={setRules}
        onStart={startGame}
        onCancel={onExit}
      />
    );
  }

  const currUid = pub.playerOrder[activeIdx];
  const curr = playersMap[currUid];
  const apply = (res: ReturnType<typeof applyDrawToHand>) => {
    setPub(res.publicState);
    setSecret(res.secretState);
  };

  if (pub.playerOrder.length > 1 && !unlocked) {
    return (
      <PassDeviceGate
        playerName={curr?.name || 'Jogador'}
        avatarIcon={curr?.avatarIcon}
        avatarColor={curr?.avatarColor}
        subtitle={`Sua mão tem ${pub.handCounts[currUid] || 0} carta(s). Os outros não olhem!`}
        actionLabel={`Sou ${curr?.name || 'Jogador'} — Ver minha mão`}
        onConfirm={() => {
          playSfx('card');
          setUnlocked(true);
        }}
      />
    );
  }

  const myHand = secret.hands[currUid] || [];

  return (
    <div className="max-w-4xl mx-auto space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 surface-card px-4 py-2.5">
        <span className="font-display font-bold text-sm">
          Vez de {curr?.avatarIcon} {curr?.name} · Monte: {pub.deckCount}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {pub.playerOrder.length > 1 && (
            <button
              type="button"
              onClick={() => {
                setSelectedIds([]);
                setUnlocked(false);
                setActiveIdx((i) => (i + 1) % pub.playerOrder.length);
              }}
              className="btn-primary text-xs py-1.5 px-3"
            >
              Passar p/ Próximo
            </button>
          )}
          <button type="button" onClick={() => apply(applyDealAll(pub, secret, 1))} className="btn-lilac text-xs py-1.5 px-3">
            +1 Todos
          </button>
          <button type="button" onClick={() => apply(applyRecollectAll(pub, secret))} className="btn-ghost text-xs py-1.5 px-3">
            Recolher
          </button>
        </div>
      </div>

      <div className="surface-card p-3 space-y-2">
        <div className="flex items-center justify-between">
          <button
            type="button"
            disabled={pub.deckCount === 0}
            onClick={() => {
              playSfx('card');
              apply(applyDrawToHand(pub, secret, currUid, curr?.name || 'Jogador'));
            }}
            className="btn-emerald text-xs py-2 px-3"
          >
            Comprar Carta ({pub.deckCount})
          </button>
          <button
            type="button"
            disabled={pub.tableCards.length === 0}
            onClick={() => apply(applyClearTableToDiscard(pub, secret, curr?.name || 'Jogador'))}
            className="btn-ghost text-xs py-2 px-3"
          >
            Limpar Mesa
          </button>
        </div>

        <div className="rounded-2xl bg-emerald-900/10 dark:bg-emerald-950/30 border border-emerald-500/25 p-3 min-h-[104px] flex flex-wrap justify-center gap-2">
          {pub.tableCards.length === 0 ? (
            <p className="text-xs text-slate-400 italic py-6">Mesa vazia.</p>
          ) : (
            pub.tableCards.map((tc, idx) => (
              <PlayingCardTile
                key={`${tc.card.id}_${idx}`}
                card={tc.card}
                faceDown={tc.faceDown}
                size="sm"
                onClick={() => apply(applyFlipTableCard(pub, secret, idx, curr?.name || 'Jogador'))}
              />
            ))
          )}
        </div>
      </div>

      <div className="surface-card p-3 space-y-2 border-2 border-[#7C3AED]/30">
        <CardHandFan
          cards={myHand}
          selectedIds={selectedIds}
          size="md"
          onCardClick={(c) =>
            setSelectedIds((prev) =>
              prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]
            )
          }
        />
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={() => {
              playSfx('card');
              apply(applyPlayFromHand(pub, secret, currUid, curr?.name || 'Jogador', selectedIds, false));
              setSelectedIds([]);
            }}
            className="btn-emerald text-xs py-2 px-4"
          >
            Jogar p/ Cima ({selectedIds.length})
          </button>
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={() => {
              playSfx('card');
              apply(applyPlayFromHand(pub, secret, currUid, curr?.name || 'Jogador', selectedIds, true));
              setSelectedIds([]);
            }}
            className="btn-lilac text-xs py-2 px-4"
          >
            Jogar Oculta ({selectedIds.length})
          </button>
          <button
            type="button"
            onClick={() => apply(applySortHand(pub, secret, currUid, 'suit'))}
            className="btn-ghost text-xs py-2 px-3"
          >
            Ordenar
          </button>
        </div>
      </div>
    </div>
  );
};

export const cardSandboxPlugin: HubGamePlugin<
  SandboxPublicState,
  SandboxPrivateState,
  SandboxSecretState
> = {
  id: 'card-sandbox',
  manifest: {
    id: 'card-sandbox',
    name: 'Mesa Livre de Baralho',
    tagline: 'Baralho sandbox livre para inventar jogos na call',
    description:
      'Use 1 ou 2 baralhos (com ou sem coringas) para distribuir, embaralhar, comprar e jogar cartas viradas para cima ou para baixo na mesa.',
    minPlayers: 1,
    maxPlayers: 8,
    avgDuration: 'Livre',
    accentGradient: 'from-[#10B981] via-[#059669] to-[#7C3AED]',
    badgeText: 'Sandbox',
    path: '/games/card-sandbox/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'cards',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Não há regras rígidas — é um baralho digital livre para inventar ou jogar qualquer jogo na call!',
      'Clique no monte para comprar, selecione cartas na sua mão e jogue viradas para cima ou ocultas.',
      'Clique em qualquer carta da mesa para virá-la ou em "Pegar" para trazer à sua mão.',
      'O Host pode distribuir +1 carta para todos, embaralhar ou recolher tudo a qualquer momento.',
    ],
  },
  houseRulesSchema: HOUSE_RULES_SCHEMA,
  async init({ players, houseRules, setState }) {
    await setState(createSandboxMatch(players, houseRules));
  },
  async onAction(ctx, action) {
    const { room, publicState, secretState } = ctx;
    if (!secretState) return;
    const isHost = room.meta.hostId === action.senderId;
    const senderName = room.players?.[action.senderId]?.name || 'Jogador';

    const commit = async (res: ReturnType<typeof applyDrawToHand>) => {
      await ctx.updateAllPrivate(res.privateByPlayer);
      await ctx.updateSecret(res.secretState);
      await ctx.updatePublic(res.publicState);
    };

    switch (action.type) {
      case 'DRAW_TO_HAND':
        await commit(applyDrawToHand(publicState, secretState, action.senderId, senderName));
        break;
      case 'DRAW_TO_TABLE':
        await commit(applyDrawToTable(publicState, secretState, action.senderId, senderName, Boolean(action.payload?.faceDown)));
        break;
      case 'PLAY_FROM_HAND':
        await commit(applyPlayFromHand(publicState, secretState, action.senderId, senderName, (action.payload?.cardIds || []) as string[], Boolean(action.payload?.faceDown)));
        break;
      case 'FLIP_TABLE_CARD':
        await commit(applyFlipTableCard(publicState, secretState, Number(action.payload?.index ?? -1), senderName));
        break;
      case 'TAKE_TABLE_CARD':
        await commit(applyTakeTableCard(publicState, secretState, action.senderId, Number(action.payload?.index ?? -1), senderName));
        break;
      case 'CLEAR_TABLE_TO_DISCARD':
        await commit(applyClearTableToDiscard(publicState, secretState, senderName));
        break;
      case 'SORT_HAND':
        await commit(applySortHand(publicState, secretState, action.senderId, (action.payload?.mode || 'suit') as 'suit' | 'rank'));
        break;
      case 'DEAL_ALL':
        if (!isHost) return;
        await commit(applyDealAll(publicState, secretState, Number(action.payload?.count || 1)));
        break;
      case 'SHUFFLE_DECK':
        if (!isHost) return;
        await commit(applyShuffleDeck(publicState, secretState));
        break;
      case 'RECOLLECT_ALL':
        if (!isHost) return;
        await commit(applyRecollectAll(publicState, secretState));
        break;
    }
  },
  render: SandboxOnlineView,
  renderLocal: SandboxLocalMode,
};

export default cardSandboxPlugin;
