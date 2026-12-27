import {
  shuffleItems,
  type ActionLogItem,
  type GameStateSnapshot,
  type HubRoomPlayer,
} from '@hub/game-sdk';

export type SkullSuit = 'yellow' | 'purple' | 'green' | 'black';
export type SkullSpecial =
  | 'escape'
  | 'pirate'
  | 'mermaid'
  | 'skull_king'
  | 'tigress'
  | 'kraken'
  | 'white_whale';

export interface SkullCard {
  id: string;
  kind: 'suit' | 'special';
  suit?: SkullSuit;
  value?: number; // 1..14
  special?: SkullSpecial;
  label: string;
}

export interface SkullTrickPlay {
  playerId: string;
  card: SkullCard;
  tigressMode?: 'pirate' | 'escape';
}

export type SkullPhase = 'BIDDING' | 'PLAYING' | 'ROUND_RESULT' | 'FINISHED';

export interface SkullRoundScoreDelta {
  bid: number;
  won: number;
  bonus: number;
  delta: number;
}

export interface SkullPublicState {
  matchId: string;
  round: number;
  totalRounds: number;
  phase: SkullPhase;
  playerOrder: string[];
  leaderIndex: number;
  activePlayerId: string;
  krakenEnabled: boolean;
  whiteWhaleEnabled: boolean;
  bidsSubmittedIds: string[];
  bidsRevealed: Record<string, number> | null;
  tricksWon: Record<string, number>;
  bonusesThisRound: Record<string, number>;
  currentPlays: SkullTrickPlay[];
  trickNumber: number;
  scores: Record<string, number>;
  roundDeltas: Record<string, SkullRoundScoreDelta> | null;
  lastTrickBanner: string | null;
  log: ActionLogItem[];
}

export interface SkullPrivateState {
  hand: SkullCard[];
  myBid: number | null;
}

export interface SkullSecretState {
  hands: Record<string, SkullCard[]>;
  bids: Record<string, number>;
}

const SUIT_LABEL: Record<SkullSuit, string> = {
  yellow: 'Papagaio',
  purple: 'Mapa',
  green: 'Baú',
  black: 'Jolly',
};

const SPECIAL_LABEL: Record<SkullSpecial, string> = {
  escape: 'Fuga',
  pirate: 'Pirata',
  mermaid: 'Sereia',
  skull_king: 'Rei Caveira',
  tigress: 'Tigresa',
  kraken: 'Kraken',
  white_whale: 'Baleia',
};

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
  ].slice(0, 22);
}

export function createSkullKingDeck(krakenEnabled: boolean, whiteWhaleEnabled: boolean): SkullCard[] {
  const deck: SkullCard[] = [];
  (['yellow', 'purple', 'green', 'black'] as SkullSuit[]).forEach((suit) => {
    for (let v = 1; v <= 14; v++) {
      deck.push({
        id: `sk_${suit}_${v}`,
        kind: 'suit',
        suit,
        value: v,
        label: `${v} ${SUIT_LABEL[suit]}`,
      });
    }
  });
  for (let i = 1; i <= 5; i++) {
    deck.push({ id: `sk_escape_${i}`, kind: 'special', special: 'escape', label: SPECIAL_LABEL.escape });
    deck.push({ id: `sk_pirate_${i}`, kind: 'special', special: 'pirate', label: SPECIAL_LABEL.pirate });
  }
  for (let i = 1; i <= 2; i++) {
    deck.push({ id: `sk_mermaid_${i}`, kind: 'special', special: 'mermaid', label: SPECIAL_LABEL.mermaid });
  }
  deck.push({ id: 'sk_king', kind: 'special', special: 'skull_king', label: SPECIAL_LABEL.skull_king });
  deck.push({ id: 'sk_tigress', kind: 'special', special: 'tigress', label: SPECIAL_LABEL.tigress });
  if (krakenEnabled) {
    deck.push({ id: 'sk_kraken', kind: 'special', special: 'kraken', label: SPECIAL_LABEL.kraken });
  }
  if (whiteWhaleEnabled) {
    deck.push({ id: 'sk_whale', kind: 'special', special: 'white_whale', label: SPECIAL_LABEL.white_whale });
  }
  return deck;
}

function effectiveSpecial(play: SkullTrickPlay): SkullSpecial | null {
  if (play.card.kind !== 'special' || !play.card.special) return null;
  if (play.card.special === 'tigress') return play.tigressMode === 'escape' ? 'escape' : 'pirate';
  return play.card.special;
}

function getLeadSuit(plays: SkullTrickPlay[]): SkullSuit | null {
  for (const pl of plays) {
    if (pl.card.kind === 'suit' && pl.card.suit) return pl.card.suit;
    const eff = effectiveSpecial(pl);
    if (eff && eff !== 'escape') return null; // non-escape special led -> no lead suit
  }
  return null;
}

export function getLegalSkullKingCardIds(hand: SkullCard[], currentPlays: SkullTrickPlay[]): string[] {
  const leadSuit = getLeadSuit(currentPlays);
  if (!leadSuit) return hand.map((c) => c.id);
  const hasLead = hand.some((c) => c.kind === 'suit' && c.suit === leadSuit);
  if (!hasLead) return hand.map((c) => c.id);
  return hand
    .filter((c) => c.kind === 'special' || c.suit === leadSuit)
    .map((c) => c.id);
}

export function resolveSkullKingTrick(plays: SkullTrickPlay[]): {
  winnerId: string | null;
  nextLeaderId: string;
  bonus: number;
  summary: string;
} {
  if (plays.length === 0) return { winnerId: null, nextLeaderId: '', bonus: 0, summary: '' };

  let lastKrakenIdx = -1;
  let lastWhaleIdx = -1;
  plays.forEach((p, idx) => {
    if (p.card.special === 'kraken') lastKrakenIdx = idx;
    if (p.card.special === 'white_whale') lastWhaleIdx = idx;
  });

  // Resolve standard winner (used normally or as fallback leader for Kraken)
  const resolveStandard = () => {
    const skPlay = plays.find((p) => effectiveSpecial(p) === 'skull_king');
    const pirates = plays.filter((p) => effectiveSpecial(p) === 'pirate');
    const mermaids = plays.filter((p) => effectiveSpecial(p) === 'mermaid');

    if (skPlay && mermaids.length > 0) {
      return { winnerId: mermaids[0].playerId, bonus: 50, summary: 'Sereia derrotou o Rei Caveira! (+50 bônus)' };
    }
    if (skPlay) {
      return {
        winnerId: skPlay.playerId,
        bonus: pirates.length * 30,
        summary: pirates.length > 0
          ? `Rei Caveira venceu e capturou ${pirates.length} Pirata(s)! (+${pirates.length * 30})`
          : 'Rei Caveira levou a vaza!',
      };
    }
    if (pirates.length > 0) {
      return {
        winnerId: pirates[0].playerId,
        bonus: mermaids.length * 20,
        summary: mermaids.length > 0
          ? `Pirata venceu e capturou ${mermaids.length} Sereia(s)! (+${mermaids.length * 20})`
          : 'Pirata levou a vaza!',
      };
    }
    if (mermaids.length > 0) {
      return { winnerId: mermaids[0].playerId, bonus: 0, summary: 'Sereia levou a vaza!' };
    }

    const blacks = plays.filter((p) => p.card.kind === 'suit' && p.card.suit === 'black');
    if (blacks.length > 0) {
      const best = blacks.reduce((a, b) => ((b.card.value || 0) > (a.card.value || 0) ? b : a));
      return { winnerId: best.playerId, bonus: 0, summary: `Trunfo ${best.card.label} levou a vaza!` };
    }

    const leadSuit = getLeadSuit(plays);
    if (leadSuit) {
      const matching = plays.filter((p) => p.card.kind === 'suit' && p.card.suit === leadSuit);
      if (matching.length > 0) {
        const best = matching.reduce((a, b) => ((b.card.value || 0) > (a.card.value || 0) ? b : a));
        return { winnerId: best.playerId, bonus: 0, summary: `${best.card.label} levou a vaza!` };
      }
    }

    // All Escapes: first played wins
    return { winnerId: plays[0].playerId, bonus: 0, summary: 'Só Fugas! A primeira levou a vaza.' };
  };

  if (lastKrakenIdx > lastWhaleIdx) {
    const std = resolveStandard();
    return {
      winnerId: null,
      nextLeaderId: std.winnerId || plays[0].playerId,
      bonus: 0,
      summary: 'KRAKEN! A vaza foi destruída e ninguém pontua.',
    };
  }

  if (lastWhaleIdx > lastKrakenIdx) {
    const numbered = plays.filter((p) => p.card.kind === 'suit');
    if (numbered.length === 0) {
      return {
        winnerId: null,
        nextLeaderId: plays[0].playerId,
        bonus: 0,
        summary: 'Baleia Branca anulou todas as especiais! Ninguém levou.',
      };
    }
    const best = numbered.reduce((a, b) => ((b.card.value || 0) > (a.card.value || 0) ? b : a));
    return {
      winnerId: best.playerId,
      nextLeaderId: best.playerId,
      bonus: 0,
      summary: `Baleia Branca! Maior número (${best.card.label}) levou a vaza.`,
    };
  }

  const res = resolveStandard();
  return { ...res, nextLeaderId: res.winnerId || plays[0].playerId };
}

function buildPrivateMap(secret: SkullSecretState): Record<string, SkullPrivateState> {
  const map: Record<string, SkullPrivateState> = {};
  Object.entries(secret.hands).forEach(([uid, h]) => {
    map[uid] = {
      hand: [...h],
      myBid: secret.bids[uid] !== undefined ? secret.bids[uid] : null,
    };
  });
  return map;
}

function dealSkullRound(
  matchId: string,
  round: number,
  totalRounds: number,
  playerOrder: string[],
  leaderIndex: number,
  scores: Record<string, number>,
  krakenEnabled: boolean,
  whiteWhaleEnabled: boolean,
  prevLog: ActionLogItem[]
): GameStateSnapshot<SkullPublicState, SkullPrivateState, SkullSecretState> {
  const deck = shuffleItems(createSkullKingDeck(krakenEnabled, whiteWhaleEnabled));
  const hands: Record<string, SkullCard[]> = {};
  const tricksWon: Record<string, number> = {};
  const bonusesThisRound: Record<string, number> = {};
  const safeCards = Math.max(1, Math.min(round, Math.floor(deck.length / Math.max(1, playerOrder.length))));

  playerOrder.forEach((uid) => {
    hands[uid] = deck.splice(0, safeCards);
    tricksWon[uid] = 0;
    bonusesThisRound[uid] = 0;
  });

  const secret: SkullSecretState = { hands, bids: {} };
  const pub: SkullPublicState = {
    matchId,
    round,
    totalRounds,
    phase: 'BIDDING',
    playerOrder,
    leaderIndex: leaderIndex % playerOrder.length,
    activePlayerId: playerOrder[leaderIndex % playerOrder.length],
    krakenEnabled,
    whiteWhaleEnabled,
    bidsSubmittedIds: [],
    bidsRevealed: null,
    tricksWon,
    bonusesThisRound,
    currentPlays: [],
    trickNumber: 1,
    scores,
    roundDeltas: null,
    lastTrickBanner: null,
    log: pushLog(prevLog, `Rodada ${round}/${totalRounds}: cada pirata recebeu ${safeCards} carta(s). Faça sua aposta secreta!`),
  };

  return { publicState: pub, privateByPlayer: buildPrivateMap(secret), secretState: secret };
}

export function createSkullKingMatch(
  players: HubRoomPlayer[],
  houseRules: Record<string, unknown>
): GameStateSnapshot<SkullPublicState, SkullPrivateState, SkullSecretState> {
  const active = shuffleItems(players.filter((p) => p.role !== 'spectator').slice(0, 8).map((p) => p.id));
  const totalRounds = Number(houseRules.totalRounds || 10);
  const krakenEnabled = houseRules.krakenEnabled === undefined ? true : Boolean(houseRules.krakenEnabled);
  const whiteWhaleEnabled = houseRules.whiteWhaleEnabled === undefined ? true : Boolean(houseRules.whiteWhaleEnabled);
  const scores: Record<string, number> = {};
  active.forEach((id) => { scores[id] = 0; });

  return dealSkullRound(
    `sk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    1,
    totalRounds,
    active,
    0,
    scores,
    krakenEnabled,
    whiteWhaleEnabled,
    []
  );
}

export function applySkullBid(
  pub: SkullPublicState,
  secret: SkullSecretState,
  uid: string,
  bid: number
) {
  if (pub.phase !== 'BIDDING' || !pub.playerOrder.includes(uid)) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret) };
  }
  const safeBid = Math.max(0, Math.min(pub.round, Math.floor(bid)));
  const bids = { ...secret.bids, [uid]: safeBid };
  const submitted = Array.from(new Set([...pub.bidsSubmittedIds, uid]));
  const nextSec = { ...secret, bids };
  const allDone = submitted.length >= pub.playerOrder.length;

  return {
    publicState: {
      ...pub,
      bidsSubmittedIds: submitted,
      bidsRevealed: allDone ? { ...bids } : null,
      phase: (allDone ? 'PLAYING' : 'BIDDING') as SkullPhase,
      log: allDone ? pushLog(pub.log, 'Todas as apostas reveladas! Boa sorte nas vazas.', 'warning') : pub.log,
    },
    secretState: nextSec,
    privateByPlayer: buildPrivateMap(nextSec),
  };
}

export function applySkullPlayCard(
  pub: SkullPublicState,
  secret: SkullSecretState,
  uid: string,
  cardId: string,
  tigressMode: 'pirate' | 'escape' | undefined,
  playersMap: Record<string, HubRoomPlayer>
) {
  if (pub.phase !== 'PLAYING' || pub.activePlayerId !== uid) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret) };
  }
  const hand = [...(secret.hands[uid] || [])];
  const legal = getLegalSkullKingCardIds(hand, pub.currentPlays);
  if (!legal.includes(cardId)) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret) };
  }
  const idx = hand.findIndex((c) => c.id === cardId);
  if (idx === -1) return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret) };

  const [card] = hand.splice(idx, 1);
  const nextHands = { ...secret.hands, [uid]: hand };
  const nextPlays: SkullTrickPlay[] = [...pub.currentPlays, { playerId: uid, card, tigressMode }];
  const pName = playersMap[uid]?.name || 'Pirata';
  let log = pushLog(pub.log, `${pName} jogou ${card.label}${card.special === 'tigress' ? ` (${tigressMode === 'escape' ? 'Fuga' : 'Pirata'})` : ''}.`);
  const nextSec = { ...secret, hands: nextHands };

  if (nextPlays.length < pub.playerOrder.length) {
    const nextIdx = (pub.playerOrder.indexOf(uid) + 1) % pub.playerOrder.length;
    return {
      publicState: { ...pub, currentPlays: nextPlays, activePlayerId: pub.playerOrder[nextIdx], log },
      secretState: nextSec,
      privateByPlayer: buildPrivateMap(nextSec),
    };
  }

  // Trick complete
  const trick = resolveSkullKingTrick(nextPlays);
  const tricksWon = { ...pub.tricksWon };
  const bonusesThisRound = { ...pub.bonusesThisRound };
  if (trick.winnerId) {
    tricksWon[trick.winnerId] = (tricksWon[trick.winnerId] || 0) + 1;
    bonusesThisRound[trick.winnerId] = (bonusesThisRound[trick.winnerId] || 0) + trick.bonus;
  }
  const wName = trick.winnerId ? playersMap[trick.winnerId]?.name || 'Pirata' : 'Ninguém';
  const banner = `${wName}: ${trick.summary}`;
  log = pushLog(log, banner, 'success');

  const roundDone = pub.playerOrder.every((id) => (nextHands[id] || []).length === 0);
  if (!roundDone) {
    return {
      publicState: {
        ...pub,
        currentPlays: [],
        tricksWon,
        bonusesThisRound,
        trickNumber: pub.trickNumber + 1,
        activePlayerId: trick.nextLeaderId || pub.playerOrder[0],
        lastTrickBanner: banner,
        log,
      },
      secretState: nextSec,
      privateByPlayer: buildPrivateMap(nextSec),
    };
  }

  // Score the round
  const nextScores = { ...pub.scores };
  const roundDeltas: Record<string, SkullRoundScoreDelta> = {};
  pub.playerOrder.forEach((id) => {
    const bid = secret.bids[id] ?? 0;
    const won = tricksWon[id] || 0;
    const bonus = bonusesThisRound[id] || 0;
    let delta = 0;
    if (bid === 0) {
      delta = won === 0 ? 10 * pub.round : -10 * pub.round;
    } else {
      delta = won === bid ? 20 * bid + bonus : -10 * Math.abs(bid - won);
    }
    nextScores[id] = (nextScores[id] || 0) + delta;
    roundDeltas[id] = { bid, won, bonus, delta };
  });

  const finished = pub.round >= pub.totalRounds;
  return {
    publicState: {
      ...pub,
      phase: (finished ? 'FINISHED' : 'ROUND_RESULT') as SkullPhase,
      currentPlays: nextPlays,
      tricksWon,
      bonusesThisRound,
      scores: nextScores,
      roundDeltas,
      lastTrickBanner: banner,
      log: pushLog(log, `Fim da rodada ${pub.round}! Pontuação calculada.`, 'success'),
    },
    secretState: nextSec,
    privateByPlayer: buildPrivateMap(nextSec),
  };
}

export function applyNextSkullRound(pub: SkullPublicState) {
  return dealSkullRound(
    pub.matchId,
    pub.round + 1,
    pub.totalRounds,
    pub.playerOrder,
    (pub.leaderIndex + 1) % pub.playerOrder.length,
    pub.scores,
    pub.krakenEnabled,
    pub.whiteWhaleEnabled,
    pub.log
  );
}
