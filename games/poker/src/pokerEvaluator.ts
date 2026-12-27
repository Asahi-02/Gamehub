import { getRankValue, type PlayingCard } from '@hub/game-sdk';

export interface EvaluatedPokerHand {
  category: number; // 1 (High Card) .. 10 (Royal Flush)
  tiebreakers: number[];
  label: string;
}

export function comparePokerHands(a: EvaluatedPokerHand, b: EvaluatedPokerHand): number {
  if (a.category !== b.category) return a.category - b.category;
  const len = Math.max(a.tiebreakers.length, b.tiebreakers.length);
  for (let i = 0; i < len; i++) {
    const diff = (a.tiebreakers[i] || 0) - (b.tiebreakers[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function evalFive(cards: PlayingCard[]): EvaluatedPokerHand {
  const ranks = cards.map((c) => getRankValue(c.rank, true)).sort((a, b) => b - a);
  const suits = cards.map((c) => c.suit);
  const isFlush = suits.every((s) => s === suits[0]);

  const counts = new Map<number, number>();
  ranks.forEach((r) => counts.set(r, (counts.get(r) || 0) + 1));
  const groups = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || b[0] - a[0]);

  const unique = Array.from(new Set(ranks)).sort((a, b) => b - a);
  let straightHigh = 0;
  if (unique.length === 5) {
    if (unique[0] - unique[4] === 4) {
      straightHigh = unique[0];
    } else if (
      unique[0] === 14 &&
      unique[1] === 5 &&
      unique[2] === 4 &&
      unique[3] === 3 &&
      unique[4] === 2
    ) {
      straightHigh = 5; // Wheel A-2-3-4-5
    }
  }

  if (isFlush && straightHigh === 14) {
    return { category: 10, tiebreakers: [14], label: 'Royal Flush!' };
  }
  if (isFlush && straightHigh > 0) {
    return { category: 9, tiebreakers: [straightHigh], label: 'Straight Flush!' };
  }
  if (groups[0][1] === 4) {
    return { category: 8, tiebreakers: [groups[0][0], groups[1][0]], label: 'Quadra!' };
  }
  if (groups[0][1] === 3 && groups[1][1] === 2) {
    return { category: 7, tiebreakers: [groups[0][0], groups[1][0]], label: 'Full House!' };
  }
  if (isFlush) {
    return { category: 6, tiebreakers: ranks, label: 'Flush!' };
  }
  if (straightHigh > 0) {
    return { category: 5, tiebreakers: [straightHigh], label: 'Sequência!' };
  }
  if (groups[0][1] === 3) {
    return {
      category: 4,
      tiebreakers: [groups[0][0], ...groups.slice(1).map((g) => g[0])],
      label: 'Trinca',
    };
  }
  if (groups[0][1] === 2 && groups[1][1] === 2) {
    const pairRanks = [groups[0][0], groups[1][0]].sort((a, b) => b - a);
    return {
      category: 3,
      tiebreakers: [...pairRanks, groups[2][0]],
      label: 'Dois Pares',
    };
  }
  if (groups[0][1] === 2) {
    return {
      category: 2,
      tiebreakers: [groups[0][0], ...groups.slice(1).map((g) => g[0])],
      label: 'Um Par',
    };
  }
  return { category: 1, tiebreakers: ranks, label: 'Carta Alta' };
}

export function evaluateBestPokerHand(cards: PlayingCard[]): EvaluatedPokerHand {
  if (cards.length < 5) {
    const ranks = cards.map((c) => getRankValue(c.rank, true)).sort((a, b) => b - a);
    const hasPair = ranks.length >= 2 && new Set(ranks).size < ranks.length;
    return {
      category: hasPair ? 2 : 1,
      tiebreakers: ranks,
      label: hasPair ? 'Par na mão' : 'Carta Alta',
    };
  }

  let best: EvaluatedPokerHand | null = null;
  const n = cards.length;
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const h = evalFive([cards[a], cards[b], cards[c], cards[d], cards[e]]);
            if (!best || comparePokerHands(h, best) > 0) best = h;
          }
        }
      }
    }
  }
  return best || { category: 1, tiebreakers: [], label: 'Carta Alta' };
}

export function computePokerSidePots(
  totalContributions: Record<string, number>,
  notFoldedIds: string[]
): Array<{ amount: number; eligibleIds: string[] }> {
  const levels = Array.from(
    new Set(Object.values(totalContributions).filter((v) => v > 0))
  ).sort((a, b) => a - b);

  const pots: Array<{ amount: number; eligibleIds: string[] }> = [];
  let prevLevel = 0;

  for (const level of levels) {
    const slice = level - prevLevel;
    let potAmount = 0;
    const eligible: string[] = [];
    Object.entries(totalContributions).forEach(([uid, contrib]) => {
      if (contrib >= level) {
        potAmount += slice;
        if (notFoldedIds.includes(uid)) eligible.push(uid);
      }
    });
    if (potAmount > 0 && eligible.length > 0) {
      pots.push({ amount: potAmount, eligibleIds: eligible });
    } else if (potAmount > 0 && pots.length > 0) {
      pots[pots.length - 1].amount += potAmount;
    }
    prevLevel = level;
  }

  return pots;
}
