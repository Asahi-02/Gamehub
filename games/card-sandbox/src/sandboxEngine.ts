import {
  createStandardDeck,
  formatCardShort,
  shuffleItems,
  sortPlayingCards,
  type ActionLogItem,
  type GameStateSnapshot,
  type HubRoomPlayer,
  type PlayingCard,
} from '@hub/game-sdk';

export interface SandboxTableCard {
  card: PlayingCard;
  faceDown: boolean;
  playedBy: string;
}

export interface SandboxPublicState {
  matchId: string;
  playerOrder: string[];
  deckCount: number;
  tableCards: SandboxTableCard[];
  discardCount: number;
  topDiscard: PlayingCard | null;
  handCounts: Record<string, number>;
  deckCountRule: number;
  includeJokers: boolean;
  log: ActionLogItem[];
}

export interface SandboxPrivateState {
  hand: PlayingCard[];
}

export interface SandboxSecretState {
  deck: PlayingCard[];
  discard: PlayingCard[];
  hands: Record<string, PlayingCard[]>;
}

function pushLog(
  list: ActionLogItem[],
  text: string,
  tone: ActionLogItem['tone'] = 'info'
): ActionLogItem[] {
  return [
    {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text,
      tone,
      timestamp: Date.now(),
    },
    ...(list || []),
  ].slice(0, 20);
}

function syncPublicAndPrivate(
  pub: SandboxPublicState,
  secret: SandboxSecretState,
  logText?: string,
  tone: ActionLogItem['tone'] = 'info'
): {
  publicState: SandboxPublicState;
  secretState: SandboxSecretState;
  privateByPlayer: Record<string, SandboxPrivateState>;
} {
  const handCounts: Record<string, number> = {};
  const privateByPlayer: Record<string, SandboxPrivateState> = {};
  pub.playerOrder.forEach((uid) => {
    const h = secret.hands[uid] || [];
    handCounts[uid] = h.length;
    privateByPlayer[uid] = { hand: [...h] };
  });
  return {
    publicState: {
      ...pub,
      deckCount: secret.deck.length,
      discardCount: secret.discard.length,
      topDiscard: secret.discard.length > 0 ? secret.discard[secret.discard.length - 1] : null,
      handCounts,
      log: logText ? pushLog(pub.log, logText, tone) : pub.log,
    },
    secretState: secret,
    privateByPlayer,
  };
}

export function createSandboxMatch(
  players: HubRoomPlayer[],
  houseRules: Record<string, unknown>
): GameStateSnapshot<SandboxPublicState, SandboxPrivateState, SandboxSecretState> {
  const playerOrder = players.filter((p) => p.role !== 'spectator').map((p) => p.id);
  const deckCountRule = Number(houseRules.deckCount || 1);
  const includeJokers =
    houseRules.includeJokers === undefined ? true : Boolean(houseRules.includeJokers);
  const initialDeal = Number(houseRules.initialDeal ?? 5);

  const deck = shuffleItems(createStandardDeck({ deckCount: deckCountRule, includeJokers }));
  const hands: Record<string, PlayingCard[]> = {};
  playerOrder.forEach((uid) => {
    hands[uid] = [];
  });

  for (let i = 0; i < initialDeal; i++) {
    playerOrder.forEach((uid) => {
      const card = deck.pop();
      if (card) hands[uid].push(card);
    });
  }

  const secret: SandboxSecretState = { deck, discard: [], hands };
  const pub: SandboxPublicState = {
    matchId: `sbx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    playerOrder,
    deckCount: deck.length,
    tableCards: [],
    discardCount: 0,
    topDiscard: null,
    handCounts: {},
    deckCountRule,
    includeJokers,
    log: [],
  };

  return syncPublicAndPrivate(
    pub,
    secret,
    `Mesa Livre iniciada (${deckCountRule} baralho${deckCountRule > 1 ? 's' : ''}${includeJokers ? ' + coringas' : ''}, ${initialDeal} cartas cada).`,
    'info'
  );
}

export function applyDrawToHand(
  pub: SandboxPublicState,
  secret: SandboxSecretState,
  uid: string,
  senderName: string
) {
  const deck = [...secret.deck];
  const card = deck.pop();
  if (!card) return syncPublicAndPrivate(pub, secret, 'O monte está vazio!', 'warning');
  const hands = { ...secret.hands, [uid]: [...(secret.hands[uid] || []), card] };
  return syncPublicAndPrivate(pub, { ...secret, deck, hands }, `${senderName} comprou 1 carta.`);
}

export function applyDrawToTable(
  pub: SandboxPublicState,
  secret: SandboxSecretState,
  uid: string,
  senderName: string,
  faceDown: boolean
) {
  const deck = [...secret.deck];
  const card = deck.pop();
  if (!card) return syncPublicAndPrivate(pub, secret, 'O monte está vazio!', 'warning');
  const tableCards = [...(pub.tableCards || []), { card, faceDown, playedBy: uid }];
  return syncPublicAndPrivate(
    { ...pub, tableCards },
    { ...secret, deck },
    `${senderName} colocou ${faceDown ? '1 carta oculta' : formatCardShort(card)} na mesa.`
  );
}

export function applyPlayFromHand(
  pub: SandboxPublicState,
  secret: SandboxSecretState,
  uid: string,
  senderName: string,
  cardIds: string[],
  faceDown: boolean
) {
  const myHand = [...(secret.hands[uid] || [])];
  const played: PlayingCard[] = [];
  const remaining = myHand.filter((c) => {
    if (cardIds.includes(c.id)) {
      played.push(c);
      return false;
    }
    return true;
  });
  if (played.length === 0) return syncPublicAndPrivate(pub, secret);
  const tableCards = [
    ...(pub.tableCards || []),
    ...played.map((card) => ({ card, faceDown, playedBy: uid })),
  ];
  const hands = { ...secret.hands, [uid]: remaining };
  return syncPublicAndPrivate(
    { ...pub, tableCards },
    { ...secret, hands },
    `${senderName} jogou ${faceDown ? `${played.length} carta(s) oculta(s)` : played.map(formatCardShort).join(', ')} na mesa.`
  );
}

export function applyFlipTableCard(
  pub: SandboxPublicState,
  secret: SandboxSecretState,
  index: number,
  senderName: string
) {
  const currTable = pub.tableCards || [];
  if (index < 0 || index >= currTable.length) return syncPublicAndPrivate(pub, secret);
  const tableCards = [...currTable];
  const target = tableCards[index];
  tableCards[index] = { ...target, faceDown: !target.faceDown };
  return syncPublicAndPrivate(
    { ...pub, tableCards },
    secret,
    target.faceDown
      ? `${senderName} virou ${formatCardShort(target.card)} para cima.`
      : `${senderName} escondeu 1 carta na mesa.`
  );
}

export function applyTakeTableCard(
  pub: SandboxPublicState,
  secret: SandboxSecretState,
  uid: string,
  index: number,
  senderName: string
) {
  const currTable = pub.tableCards || [];
  if (index < 0 || index >= currTable.length) return syncPublicAndPrivate(pub, secret);
  const tableCards = [...currTable];
  const [picked] = tableCards.splice(index, 1);
  const hands = { ...secret.hands, [uid]: [...(secret.hands[uid] || []), picked.card] };
  return syncPublicAndPrivate(
    { ...pub, tableCards },
    { ...secret, hands },
    `${senderName} pegou 1 carta da mesa.`
  );
}

export function applyClearTableToDiscard(
  pub: SandboxPublicState,
  secret: SandboxSecretState,
  senderName: string
) {
  const currTable = pub.tableCards || [];
  if (currTable.length === 0) return syncPublicAndPrivate(pub, secret);
  const discard = [...(secret.discard || []), ...currTable.map((tc) => tc.card)];
  return syncPublicAndPrivate(
    { ...pub, tableCards: [] },
    { ...secret, discard },
    `${senderName} moveu ${currTable.length} carta(s) da mesa para o descarte.`
  );
}

export function applyDealAll(
  pub: SandboxPublicState,
  secret: SandboxSecretState,
  count: number
) {
  const deck = [...secret.deck];
  const hands: Record<string, PlayingCard[]> = {};
  pub.playerOrder.forEach((uid) => {
    hands[uid] = [...(secret.hands[uid] || [])];
  });
  let dealt = 0;
  for (let i = 0; i < count; i++) {
    pub.playerOrder.forEach((uid) => {
      const c = deck.pop();
      if (c) {
        hands[uid].push(c);
        dealt += 1;
      }
    });
  }
  return syncPublicAndPrivate(
    pub,
    { ...secret, deck, hands },
    `Distribuídas ${dealt} carta(s) (+${count} por jogador).`,
    'success'
  );
}

export function applySortHand(
  pub: SandboxPublicState,
  secret: SandboxSecretState,
  uid: string,
  mode: 'suit' | 'rank'
) {
  const hands = {
    ...secret.hands,
    [uid]: sortPlayingCards(secret.hands[uid] || [], mode, true),
  };
  return syncPublicAndPrivate(pub, { ...secret, hands });
}

export function applyShuffleDeck(pub: SandboxPublicState, secret: SandboxSecretState) {
  return syncPublicAndPrivate(
    pub,
    { ...secret, deck: shuffleItems([...secret.deck]) },
    'O monte foi embaralhado!',
    'info'
  );
}

export function applyRecollectAll(pub: SandboxPublicState, secret: SandboxSecretState) {
  const all = shuffleItems(
    createStandardDeck({ deckCount: pub.deckCountRule, includeJokers: pub.includeJokers })
  );
  const hands: Record<string, PlayingCard[]> = {};
  pub.playerOrder.forEach((uid) => {
    hands[uid] = [];
  });
  return syncPublicAndPrivate(
    { ...pub, tableCards: [] },
    { deck: all, discard: [], hands },
    'Todas as cartas voltaram para o monte e foram embaralhadas!',
    'success'
  );
}
