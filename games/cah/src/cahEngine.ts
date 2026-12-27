import {
  resolveActiveDeckItems,
  type ActionLogItem,
  type CustomDeckPack,
  type HubRoomPlayer,
} from '@hub/game-sdk';
import defaultDeckJson from './decks/default-ptbr.json';

export type CahCardType = 'black' | 'white';
export type CahRating = 'leve' | '18+';
export type CahThematicPack = 'todos' | 'cotidiano' | 'cultura-pop' | 'nerd-games' | 'caos-absurdo';

export interface CahCardItem extends Record<string, unknown> {
  id: string;
  type: CahCardType;
  text: string;
  pick?: 1 | 2 | 3;
  rating: CahRating;
  tags?: string[];
}

export const BUILTIN_CAH_PACK: CustomDeckPack<CahCardItem> = {
  ...(defaultDeckJson as unknown as CustomDeckPack<CahCardItem>),
  isDefault: true,
};

export const RANDO_UID = '__rando__';

export type CahPhase =
  | 'JUDGE_PICK_BLACK'
  | 'SUBMIT_WHITE'
  | 'JUDGING'
  | 'ROUND_WINNER'
  | 'FINISHED';

export interface CahPublicPacket {
  packetId: string;
  cards: CahCardItem[];
  revealed: boolean;
  authorId?: string | null;
  authorName?: string | null;
}

export interface CahRoundWinnerInfo {
  packetId: string;
  winnerId: string;
  winnerName: string;
  cards: CahCardItem[];
  blackCard: CahCardItem;
}

export interface CahPublicState {
  phase: CahPhase;
  round: number;
  pointsToWin: number;
  handSize: number;
  judgePicksBlack: boolean;
  randoEnabled: boolean;
  contentRating: 'leve' | 'misto' | '18+';
  thematicPack: CahThematicPack;
  turnSeconds: number;
  judgeId: string;
  judgeIndex: number;
  playerOrder: string[];
  blackCard: CahCardItem | null;
  submittedPlayerIds: string[];
  packets: CahPublicPacket[];
  lastWinner: CahRoundWinnerInfo | null;
  scores: Record<string, number>;
  matchId: string;
  turnEndsAt: number | null;
  pausedRemainingMs: number | null;
  logs: ActionLogItem[];
}

export interface CahPrivateState {
  hand: CahCardItem[];
  blackChoices: CahCardItem[] | null;
  submittedCardIds: string[];
}

export interface CahSecretState {
  blackDeck: CahCardItem[];
  whiteDeck: CahCardItem[];
  hands: Record<string, CahCardItem[]>;
  blackChoices: CahCardItem[];
  rawSubmissions: Record<string, CahCardItem[]>;
  packetAuthors: Record<string, string>;
}

export interface CahSnapshot {
  publicState: CahPublicState;
  privateByPlayer: Record<string, CahPrivateState>;
  secretState: CahSecretState;
}

function shuffle<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function renderFilledBlackCard(blackText: string, whiteCards: CahCardItem[]): string {
  const parts = String(blackText || '').split('_____');
  if (parts.length <= 1) {
    if (whiteCards.length === 0) return blackText;
    return `${blackText} ${whiteCards.map((c) => `**${c.text}**`).join(' / ')}`;
  }
  let out = '';
  for (let i = 0; i < parts.length; i++) {
    out += parts[i];
    if (i < parts.length - 1) {
      const card = whiteCards[i];
      out += card ? `[${card.text}]` : '_____';
    }
  }
  return out;
}

function makeLog(text: string, tone: ActionLogItem['tone'] = 'info'): ActionLogItem {
  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    text,
    timestamp: Date.now(),
    tone,
  };
}

function buildPrivateMap(
  playerOrder: string[],
  judgeId: string,
  hands: Record<string, CahCardItem[]>,
  blackChoices: CahCardItem[],
  rawSubmissions: Record<string, CahCardItem[]>
): Record<string, CahPrivateState> {
  const map: Record<string, CahPrivateState> = {};
  playerOrder.forEach((uid) => {
    map[uid] = {
      hand: hands[uid] || [],
      blackChoices: uid === judgeId && blackChoices.length > 0 ? blackChoices : null,
      submittedCardIds: (rawSubmissions[uid] || []).map((c) => c.id),
    };
  });
  return map;
}

function drawWhiteCards(
  whiteDeck: CahCardItem[],
  needed: number,
  houseRules: Record<string, unknown>
): { drawn: CahCardItem[]; nextDeck: CahCardItem[] } {
  let deck = [...whiteDeck];
  const drawn: CahCardItem[] = [];
  for (let i = 0; i < needed; i++) {
    if (deck.length === 0) {
      const pool = loadFilteredCahCards(houseRules).whiteCards;
      deck = shuffle(pool);
    }
    const card = deck.pop();
    if (card) drawn.push(card);
  }
  return { drawn, nextDeck: deck };
}

function drawBlackCards(
  blackDeck: CahCardItem[],
  count: number,
  houseRules: Record<string, unknown>
): { drawn: CahCardItem[]; nextDeck: CahCardItem[] } {
  let deck = [...blackDeck];
  const drawn: CahCardItem[] = [];
  for (let i = 0; i < count; i++) {
    if (deck.length === 0) {
      const pool = loadFilteredCahCards(houseRules).blackCards;
      deck = shuffle(pool);
    }
    const card = deck.pop();
    if (card) drawn.push(card);
  }
  return { drawn, nextDeck: deck };
}

export function loadFilteredCahCards(houseRules: Record<string, unknown>): {
  blackCards: CahCardItem[];
  whiteCards: CahCardItem[];
} {
  const deckMode = (houseRules.deckMode || 'all') as 'all' | 'builtin' | 'custom';
  const contentRating = (houseRules.contentRating || 'misto') as 'leve' | 'misto' | '18+';
  const thematicPack = String(houseRules.thematicPack || 'todos');

  const allItems = resolveActiveDeckItems<CahCardItem>('cah', [BUILTIN_CAH_PACK], {
    deckMode,
    contentRating,
    thematicTag: thematicPack,
    minFallbackCount: 20,
  });

  let blackCards = allItems.filter((c) => c.type === 'black');
  let whiteCards = allItems.filter((c) => c.type === 'white');

  // Ensure minimum pools even under very strict filters
  if (blackCards.length < 3) {
    blackCards = BUILTIN_CAH_PACK.items.filter(
      (c) => c.type === 'black' && (contentRating !== 'leve' || c.rating !== '18+')
    );
  }
  if (whiteCards.length < 30) {
    whiteCards = BUILTIN_CAH_PACK.items.filter(
      (c) => c.type === 'white' && (contentRating !== 'leve' || c.rating !== '18+')
    );
  }

  return { blackCards, whiteCards };
}

export function createCahMatch(
  players: HubRoomPlayer[],
  houseRules: Record<string, unknown>,
  serverOffset: number
): CahSnapshot {
  const pointsToWin = Number(houseRules.pointsToWin || 5);
  const handSize = Number(houseRules.handSize || 7);
  const judgePicksBlack = houseRules.judgePicksBlack !== false;
  const randoEnabled = Boolean(houseRules.randoBot) || players.length <= 2;
  const contentRating = (houseRules.contentRating || 'misto') as 'leve' | 'misto' | '18+';
  const thematicPack = (houseRules.thematicPack || 'todos') as CahThematicPack;
  const turnSeconds = Number(houseRules.turnSeconds || 0);

  const { blackCards, whiteCards } = loadFilteredCahCards(houseRules);
  let blackDeck = shuffle(blackCards);
  let whiteDeck = shuffle(whiteCards);

  const playerOrder = players.map((p) => p.id);
  const hands: Record<string, CahCardItem[]> = {};
  const scores: Record<string, number> = {};

  playerOrder.forEach((uid) => {
    const deal = drawWhiteCards(whiteDeck, handSize, houseRules);
    hands[uid] = deal.drawn;
    whiteDeck = deal.nextDeck;
    scores[uid] = 0;
  });
  if (randoEnabled) {
    scores[RANDO_UID] = 0;
  }

  const judgeId = playerOrder[0] || '';
  const judgeName = players[0]?.name || 'Juiz';

  let blackChoices: CahCardItem[] = [];
  let blackCard: CahCardItem | null = null;
  let phase: CahPhase = 'JUDGE_PICK_BLACK';

  if (judgePicksBlack) {
    const bc = drawBlackCards(blackDeck, 3, houseRules);
    blackChoices = bc.drawn;
    blackDeck = bc.nextDeck;
    phase = 'JUDGE_PICK_BLACK';
  } else {
    const bc = drawBlackCards(blackDeck, 1, houseRules);
    blackCard = bc.drawn[0] || null;
    blackDeck = bc.nextDeck;
    phase = 'SUBMIT_WHITE';
  }

  const pub: CahPublicState = {
    phase,
    round: 1,
    pointsToWin,
    handSize,
    judgePicksBlack,
    randoEnabled,
    contentRating,
    thematicPack,
    turnSeconds,
    judgeId,
    judgeIndex: 0,
    playerOrder,
    blackCard,
    submittedPlayerIds: [],
    packets: [],
    lastWinner: null,
    scores,
    matchId: `cah_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    turnEndsAt: turnSeconds > 0 ? Date.now() + serverOffset + turnSeconds * 1000 : null,
    pausedRemainingMs: null,
    logs: [
      makeLog(
        `Rodada 1 iniciada! ${judgeName} é o Juiz.${randoEnabled ? ' 🤖 Rando entrou na mesa!' : ''}`,
        'info'
      ),
    ],
  };

  return {
    publicState: pub,
    privateByPlayer: buildPrivateMap(playerOrder, judgeId, hands, blackChoices, {}),
    secretState: {
      blackDeck,
      whiteDeck,
      hands,
      blackChoices,
      rawSubmissions: {},
      packetAuthors: {},
    },
  };
}

export function applySelectBlackCard(
  pub: CahPublicState,
  secret: CahSecretState,
  cardId: string,
  judgeName: string,
  serverOffset: number
): CahSnapshot {
  if (pub.phase !== 'JUDGE_PICK_BLACK') {
    return { publicState: pub, privateByPlayer: {}, secretState: secret };
  }
  const chosen = secret.blackChoices.find((c) => c.id === cardId) || secret.blackChoices[0];
  if (!chosen) return { publicState: pub, privateByPlayer: {}, secretState: secret };

  const nextSecret: CahSecretState = {
    ...secret,
    blackChoices: [],
    rawSubmissions: {},
    packetAuthors: {},
  };

  const nextPub: CahPublicState = {
    ...pub,
    phase: 'SUBMIT_WHITE',
    blackCard: chosen,
    submittedPlayerIds: [],
    turnEndsAt: pub.turnSeconds > 0 ? Date.now() + serverOffset + pub.turnSeconds * 1000 : null,
    pausedRemainingMs: null,
    logs: [
      makeLog(`${judgeName} escolheu uma carta preta (enviar ${chosen.pick || 1}).`, 'info'),
      ...(pub.logs || []),
    ].slice(0, 20),
  };

  return {
    publicState: nextPub,
    privateByPlayer: buildPrivateMap(pub.playerOrder, pub.judgeId, nextSecret.hands, [], {}),
    secretState: nextSecret,
  };
}

function finalizeToJudging(
  pub: CahPublicState,
  secret: CahSecretState,
  houseRules: Record<string, unknown>
): CahSnapshot {
  let nextWhiteDeck = [...secret.whiteDeck];
  const rawSubs = { ...(secret.rawSubmissions || {}) };
  const pickCount = pub.blackCard?.pick || 1;

  if (pub.randoEnabled && !rawSubs[RANDO_UID]) {
    const randoDeal = drawWhiteCards(nextWhiteDeck, pickCount, houseRules);
    rawSubs[RANDO_UID] = randoDeal.drawn;
    nextWhiteDeck = randoDeal.nextDeck;
  }

  const entries = shuffle(Object.entries(rawSubs));
  const packets: CahPublicPacket[] = [];
  const packetAuthors: Record<string, string> = {};

  entries.forEach(([uid, cards], idx) => {
    const packetId = `pkt_${pub.round}_${idx}_${Math.random().toString(36).slice(2, 5)}`;
    packets.push({ packetId, cards, revealed: false });
    packetAuthors[packetId] = uid;
  });

  const nextSecret: CahSecretState = {
    ...secret,
    whiteDeck: nextWhiteDeck,
    rawSubmissions: rawSubs,
    packetAuthors,
  };

  return {
    publicState: {
      ...pub,
      phase: 'JUDGING',
      packets,
      turnEndsAt: null,
      pausedRemainingMs: null,
      logs: [
        makeLog(`${packets.length} combinação(ões) na mesa! Hora do Juiz revelar e julgar.`, 'info'),
        ...(pub.logs || []),
      ].slice(0, 20),
    },
    privateByPlayer: {},
    secretState: nextSecret,
  };
}

export function applySubmitWhiteCards(
  pub: CahPublicState,
  secret: CahSecretState,
  uid: string,
  cardIds: string[],
  houseRules: Record<string, unknown>
): CahSnapshot {
  if (pub.phase !== 'SUBMIT_WHITE' || uid === pub.judgeId) {
    return { publicState: pub, privateByPlayer: {}, secretState: secret };
  }
  const pickCount = pub.blackCard?.pick || 1;
  const hand = secret.hands?.[uid] || [];
  if (secret.rawSubmissions?.[uid]?.length) {
    return { publicState: pub, privateByPlayer: {}, secretState: secret };
  }

  const selected: CahCardItem[] = [];
  cardIds.forEach((cid) => {
    const found = hand.find((c) => c.id === cid);
    if (found && !selected.some((s) => s.id === found.id)) {
      selected.push(found);
    }
  });
  if (selected.length !== pickCount) {
    return { publicState: pub, privateByPlayer: {}, secretState: secret };
  }

  const nextHand = hand.filter((c) => !selected.some((s) => s.id === c.id));
  const nextHands = { ...secret.hands, [uid]: nextHand };
  const nextRawSubs = { ...secret.rawSubmissions, [uid]: selected };
  const submittedPlayerIds = Object.keys(nextRawSubs).filter((id) => id !== RANDO_UID);

  const nextSecret: CahSecretState = {
    ...secret,
    hands: nextHands,
    rawSubmissions: nextRawSubs,
  };

  const nextPub: CahPublicState = {
    ...pub,
    submittedPlayerIds,
  };

  const requiredHumans = pub.playerOrder.filter((id) => id !== pub.judgeId);
  const allDone = requiredHumans.every((id) => submittedPlayerIds.includes(id));

  if (allDone) {
    const judged = finalizeToJudging(nextPub, nextSecret, houseRules);
    return {
      publicState: judged.publicState,
      privateByPlayer: {
        [uid]: {
          hand: nextHand,
          blackChoices: null,
          submittedCardIds: selected.map((c) => c.id),
        },
      },
      secretState: judged.secretState,
    };
  }

  return {
    publicState: nextPub,
    privateByPlayer: {
      [uid]: {
        hand: nextHand,
        blackChoices: null,
        submittedCardIds: selected.map((c) => c.id),
      },
    },
    secretState: nextSecret,
  };
}

export function applyForceJudging(
  pub: CahPublicState,
  secret: CahSecretState,
  houseRules: Record<string, unknown>
): CahSnapshot {
  if (pub.phase !== 'SUBMIT_WHITE') {
    return { publicState: pub, privateByPlayer: {}, secretState: secret };
  }
  return finalizeToJudging(pub, secret, houseRules);
}

export function applyRevealPacket(
  pub: CahPublicState,
  packetId: string,
  revealAll = false
): CahPublicState {
  if (pub.phase !== 'JUDGING') return pub;
  return {
    ...pub,
    packets: pub.packets.map((p) =>
      revealAll || p.packetId === packetId ? { ...p, revealed: true } : p
    ),
  };
}

export function applyPickWinnerCah(
  pub: CahPublicState,
  secret: CahSecretState,
  packetId: string,
  playersMap: Record<string, HubRoomPlayer>
): CahPublicState {
  if (pub.phase !== 'JUDGING' || !pub.blackCard) return pub;
  const pkt = pub.packets.find((p) => p.packetId === packetId);
  if (!pkt) return pub;

  const winnerId = secret.packetAuthors[packetId] || '';
  const winnerName =
    winnerId === RANDO_UID
      ? '🤖 Rando Cardrissian'
      : playersMap[winnerId]?.name || 'Jogador';

  const nextScores = { ...pub.scores };
  if (winnerId) nextScores[winnerId] = (nextScores[winnerId] || 0) + 1;

  const revealedPackets = pub.packets.map((p) => {
    const aId = secret.packetAuthors[p.packetId] || '';
    return {
      ...p,
      revealed: true,
      authorId: aId,
      authorName: aId === RANDO_UID ? '🤖 Rando' : playersMap[aId]?.name || 'Jogador',
    };
  });

  return {
    ...pub,
    phase: 'ROUND_WINNER',
    packets: revealedPackets,
    scores: nextScores,
    lastWinner: {
      packetId,
      winnerId,
      winnerName,
      cards: pkt.cards,
      blackCard: pub.blackCard,
    },
    logs: [
      makeLog(`🏆 ${winnerName} venceu a rodada ${pub.round} (+1 carta preta)!`, 'success'),
      ...(pub.logs || []),
    ].slice(0, 20),
  };
}

export function applyNextRoundCah(
  pub: CahPublicState,
  secret: CahSecretState,
  houseRules: Record<string, unknown>,
  playersMap: Record<string, HubRoomPlayer>,
  serverOffset: number
): CahSnapshot {
  const reached = Object.values(pub.scores).some((s) => s >= pub.pointsToWin);
  if (reached) {
    return {
      publicState: {
        ...pub,
        phase: 'FINISHED',
        turnEndsAt: null,
        pausedRemainingMs: null,
      },
      privateByPlayer: {},
      secretState: secret,
    };
  }

  let nextWhiteDeck = [...secret.whiteDeck];
  let nextBlackDeck = [...secret.blackDeck];
  const nextHands: Record<string, CahCardItem[]> = {};

  pub.playerOrder.forEach((uid) => {
    const currentHand = [...(secret.hands?.[uid] || [])];
    const missing = Math.max(0, pub.handSize - currentHand.length);
    if (missing > 0) {
      const dealt = drawWhiteCards(nextWhiteDeck, missing, houseRules);
      currentHand.push(...dealt.drawn);
      nextWhiteDeck = dealt.nextDeck;
    }
    nextHands[uid] = currentHand;
  });

  const nextJudgeIndex = (pub.judgeIndex + 1) % Math.max(1, pub.playerOrder.length);
  const nextJudgeId = pub.playerOrder[nextJudgeIndex] || pub.judgeId;
  const nextJudgeName = playersMap[nextJudgeId]?.name || 'Juiz';

  let blackChoices: CahCardItem[] = [];
  let blackCard: CahCardItem | null = null;
  let phase: CahPhase = 'JUDGE_PICK_BLACK';

  if (pub.judgePicksBlack) {
    const bc = drawBlackCards(nextBlackDeck, 3, houseRules);
    blackChoices = bc.drawn;
    nextBlackDeck = bc.nextDeck;
    phase = 'JUDGE_PICK_BLACK';
  } else {
    const bc = drawBlackCards(nextBlackDeck, 1, houseRules);
    blackCard = bc.drawn[0] || null;
    nextBlackDeck = bc.nextDeck;
    phase = 'SUBMIT_WHITE';
  }

  const nextPub: CahPublicState = {
    ...pub,
    phase,
    round: pub.round + 1,
    judgeIndex: nextJudgeIndex,
    judgeId: nextJudgeId,
    blackCard,
    submittedPlayerIds: [],
    packets: [],
    lastWinner: null,
    turnEndsAt: pub.turnSeconds > 0 ? Date.now() + serverOffset + pub.turnSeconds * 1000 : null,
    pausedRemainingMs: null,
    logs: [
      makeLog(`Rodada ${pub.round + 1}: ${nextJudgeName} é o novo Juiz!`, 'info'),
      ...(pub.logs || []),
    ].slice(0, 20),
  };

  return {
    publicState: nextPub,
    privateByPlayer: buildPrivateMap(pub.playerOrder, nextJudgeId, nextHands, blackChoices, {}),
    secretState: {
      blackDeck: nextBlackDeck,
      whiteDeck: nextWhiteDeck,
      hands: nextHands,
      blackChoices,
      rawSubmissions: {},
      packetAuthors: {},
    },
  };
}
