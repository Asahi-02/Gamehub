export type CardSuit = 'spades' | 'hearts' | 'diamonds' | 'clubs' | 'joker';

export type CardRank =
  | 'A'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K'
  | 'JOKER';

export interface PlayingCard {
  id: string;
  suit: CardSuit;
  rank: CardRank;
  deckIndex?: number;
}

export interface DominoTile {
  id: string;
  a: number;
  b: number;
}

export const SUIT_META: Record<CardSuit, { symbol: string; name: string; isRed: boolean; order: number }> = {
  spades: { symbol: '♠', name: 'Espadas', isRed: false, order: 0 },
  hearts: { symbol: '♥', name: 'Copas', isRed: true, order: 1 },
  diamonds: { symbol: '♦', name: 'Ouros', isRed: true, order: 2 },
  clubs: { symbol: '♣', name: 'Paus', isRed: false, order: 3 },
  joker: { symbol: '★', name: 'Coringa', isRed: true, order: 4 },
};

export const STANDARD_SUITS: CardSuit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

export const STANDARD_RANKS: CardRank[] = [
  'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K',
];

export function getRankValue(rank: CardRank, aceHigh = false): number {
  switch (rank) {
    case 'A':
      return aceHigh ? 14 : 1;
    case 'J':
      return 11;
    case 'Q':
      return 12;
    case 'K':
      return 13;
    case 'JOKER':
      return 15;
    default:
      return Number(rank) || 0;
  }
}

export function shuffleItems<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createStandardDeck(opts?: {
  deckCount?: number;
  includeJokers?: boolean;
  excludeRanks?: CardRank[];
}): PlayingCard[] {
  const deckCount = Math.max(1, Math.min(4, opts?.deckCount ?? 1));
  const includeJokers = Boolean(opts?.includeJokers);
  const excluded = new Set(opts?.excludeRanks || []);
  const cards: PlayingCard[] = [];

  for (let d = 0; d < deckCount; d++) {
    for (const suit of STANDARD_SUITS) {
      for (const rank of STANDARD_RANKS) {
        if (excluded.has(rank)) continue;
        cards.push({
          id: `c_${d}_${suit}_${rank}`,
          suit,
          rank,
          deckIndex: d,
        });
      }
    }
    if (includeJokers) {
      cards.push({ id: `c_${d}_joker_1`, suit: 'joker', rank: 'JOKER', deckIndex: d });
      cards.push({ id: `c_${d}_joker_2`, suit: 'joker', rank: 'JOKER', deckIndex: d });
    }
  }
  return cards;
}

export function sortPlayingCards(
  cards: PlayingCard[],
  mode: 'suit' | 'rank' = 'suit',
  aceHigh = false
): PlayingCard[] {
  return [...cards].sort((a, b) => {
    if (mode === 'rank') {
      const rv = getRankValue(a.rank, aceHigh) - getRankValue(b.rank, aceHigh);
      if (rv !== 0) return rv;
      return SUIT_META[a.suit].order - SUIT_META[b.suit].order;
    }
    const sv = SUIT_META[a.suit].order - SUIT_META[b.suit].order;
    if (sv !== 0) return sv;
    return getRankValue(a.rank, aceHigh) - getRankValue(b.rank, aceHigh);
  });
}

export function formatCardShort(card: PlayingCard): string {
  if (card.suit === 'joker' || card.rank === 'JOKER') return '★';
  return `${card.rank}${SUIT_META[card.suit].symbol}`;
}

export function createDominoSet(): DominoTile[] {
  const tiles: DominoTile[] = [];
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) {
      tiles.push({ id: `d_${a}_${b}`, a, b });
    }
  }
  return tiles;
}
