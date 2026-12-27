import type {
  ActionLogItem,
  GameStateSnapshot,
  HubRoomPlayer,
} from '@hub/game-sdk';

export interface PerudoBid {
  quantity: number;
  face: number; // 1..6
  bidderId: string;
}

export type PerudoPhase = 'BIDDING' | 'REVEAL' | 'FINISHED';

export interface PerudoRevealData {
  callerId: string;
  callType: 'DOUBT' | 'EXACT';
  bid: PerudoBid;
  allDice: Record<string, number[]>;
  matchingCount: number;
  loserId: string | null;
  gainedDiePlayerId: string | null;
  eliminatedPlayerId: string | null;
  summary: string;
}

export interface PerudoPublicState {
  matchId: string;
  round: number;
  phase: PerudoPhase;
  playerOrder: string[];
  aliveOrder: string[];
  activePlayerId: string;
  diceCounts: Record<string, number>;
  totalDiceOnTable: number;
  currentBid: PerudoBid | null;
  acesWild: boolean;
  isPalaficoRound: boolean;
  pendingPalaficoNext: boolean;
  palaficoUsedBy: Record<string, boolean>;
  palaficoEnabled: boolean;
  exactCallEnabled: boolean;
  startingDice: number;
  nextStarterId: string | null;
  revealData: PerudoRevealData | null;
  eliminationOrder: string[];
  turnSeconds: number;
  turnEndsAt: number | null;
  pausedRemainingMs: number | null;
  log: ActionLogItem[];
}

export interface PerudoPrivateState {
  dice: number[];
}

export interface PerudoSecretState {
  hands: Record<string, number[]>;
}

function rollDice(count: number): number[] {
  return Array.from({ length: Math.max(0, count) }, () => 1 + Math.floor(Math.random() * 6)).sort(
    (a, b) => a - b
  );
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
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

function nextDeadline(turnSeconds: number, serverOffset: number): number | null {
  if (!turnSeconds || turnSeconds <= 0) return null;
  return Date.now() + serverOffset + turnSeconds * 1000;
}

export interface BidValidationOpts {
  totalDice: number;
  acesWild: boolean;
  isPalafico: boolean;
  bidderDiceCount: number;
}

export function isValidPerudoBid(
  prev: PerudoBid | null,
  nextQty: number,
  nextFace: number,
  opts: BidValidationOpts
): { valid: boolean; reason?: string } {
  if (!Number.isInteger(nextQty) || nextQty < 1 || nextQty > Math.max(1, opts.totalDice)) {
    return { valid: false, reason: `Quantidade deve ficar entre 1 e ${opts.totalDice}.` };
  }
  if (!Number.isInteger(nextFace) || nextFace < 1 || nextFace > 6) {
    return { valid: false, reason: 'Face inválida.' };
  }

  const wildActive = opts.acesWild && !opts.isPalafico;

  if (!prev) {
    if (wildActive && nextFace === 1) {
      return { valid: false, reason: 'Não pode abrir a rodada apostando em Ás (1) quando é curinga!' };
    }
    return { valid: true };
  }

  if (wildActive) {
    if (prev.face !== 1 && nextFace !== 1) {
      if (nextQty > prev.quantity || (nextQty === prev.quantity && nextFace > prev.face)) {
        return { valid: true };
      }
      return { valid: false, reason: 'Aumente a quantidade ou escolha uma face maior.' };
    }
    if (prev.face !== 1 && nextFace === 1) {
      const minAces = Math.ceil(prev.quantity / 2);
      if (nextQty >= minAces) return { valid: true };
      return { valid: false, reason: `Para mudar para Ás (1), aposte pelo menos ${minAces}x.` };
    }
    if (prev.face === 1 && nextFace === 1) {
      if (nextQty > prev.quantity) return { valid: true };
      return { valid: false, reason: 'Aumente a quantidade de Ases.' };
    }
    // prev.face === 1 && nextFace !== 1
    const minNonAce = prev.quantity * 2 + 1;
    if (nextQty >= minNonAce) return { valid: true };
    return { valid: false, reason: `Para sair do Ás (1), aposte pelo menos ${minNonAce}x.` };
  }

  // Non-wild or Palafico round
  if (opts.isPalafico && opts.bidderDiceCount > 1 && nextFace !== prev.face) {
    return {
      valid: false,
      reason: 'Na rodada Palafico, só quem tem 1 dado pode mudar a face!',
    };
  }
  if (nextQty > prev.quantity || (nextQty === prev.quantity && nextFace > prev.face)) {
    return { valid: true };
  }
  return { valid: false, reason: 'Aumente a quantidade ou escolha uma face maior.' };
}

export function getMinimumValidBid(
  prev: PerudoBid | null,
  opts: BidValidationOpts
): { quantity: number; face: number } {
  const wildActive = opts.acesWild && !opts.isPalafico;
  if (!prev) {
    return { quantity: 1, face: wildActive ? 2 : 1 };
  }
  if (opts.isPalafico && opts.bidderDiceCount > 1) {
    return { quantity: Math.min(opts.totalDice, prev.quantity + 1), face: prev.face };
  }
  if (prev.face < 6) {
    return { quantity: prev.quantity, face: prev.face + 1 };
  }
  return { quantity: Math.min(opts.totalDice, prev.quantity + 1), face: wildActive ? 2 : 1 };
}

export function countMatchingDice(
  allDice: Record<string, number[]>,
  bidFace: number,
  acesWild: boolean,
  isPalafico: boolean
): number {
  const wildActive = acesWild && !isPalafico && bidFace !== 1;
  let total = 0;
  Object.values(allDice || {}).forEach((hand) => {
    hand.forEach((d) => {
      if (d === bidFace || (wildActive && d === 1)) total += 1;
    });
  });
  return total;
}

export function createPerudoMatch(
  players: HubRoomPlayer[],
  houseRules: Record<string, unknown>,
  serverOffset: number
): GameStateSnapshot<PerudoPublicState, PerudoPrivateState, PerudoSecretState> {
  const active = shuffle(players.filter((p) => p.role !== 'spectator').map((p) => p.id));
  const startingDice = Math.max(2, Math.min(6, Number(houseRules.startingDice || 5)));
  const acesWild = houseRules.acesWild === undefined ? true : Boolean(houseRules.acesWild);
  const palaficoEnabled =
    houseRules.palaficoEnabled === undefined ? true : Boolean(houseRules.palaficoEnabled);
  const exactCallEnabled = Boolean(houseRules.exactCallEnabled);
  const turnSeconds = Number(houseRules.turnSeconds || 0);

  const diceCounts: Record<string, number> = {};
  const hands: Record<string, number[]> = {};
  const privateByPlayer: Record<string, PerudoPrivateState> = {};

  active.forEach((uid) => {
    diceCounts[uid] = startingDice;
    const hand = rollDice(startingDice);
    hands[uid] = hand;
    privateByPlayer[uid] = { dice: hand };
  });

  const publicState: PerudoPublicState = {
    matchId: `prd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    round: 1,
    phase: 'BIDDING',
    playerOrder: active,
    aliveOrder: active,
    activePlayerId: active[0],
    diceCounts,
    totalDiceOnTable: active.length * startingDice,
    currentBid: null,
    acesWild,
    isPalaficoRound: false,
    pendingPalaficoNext: false,
    palaficoUsedBy: {},
    palaficoEnabled,
    exactCallEnabled,
    startingDice,
    nextStarterId: null,
    revealData: null,
    eliminationOrder: [],
    turnSeconds,
    turnEndsAt: nextDeadline(turnSeconds, serverOffset),
    pausedRemainingMs: null,
    log: pushLog(
      [],
      `Rodada 1 começou! ${active.length * startingDice} dados na mesa${acesWild ? ' (Ás = curinga)' : ''}.`,
      'info'
    ),
  };

  return {
    publicState,
    privateByPlayer,
    secretState: { hands },
  };
}

export function applyPlaceBid(
  pub: PerudoPublicState,
  playerId: string,
  quantity: number,
  face: number,
  playerName: string,
  serverOffset: number
): PerudoPublicState {
  if (pub.phase !== 'BIDDING' || pub.activePlayerId !== playerId) return pub;
  const check = isValidPerudoBid(pub.currentBid, quantity, face, {
    totalDice: pub.totalDiceOnTable,
    acesWild: pub.acesWild,
    isPalafico: pub.isPalaficoRound,
    bidderDiceCount: pub.diceCounts[playerId] || 0,
  });
  if (!check.valid) return pub;

  const currIdx = pub.aliveOrder.indexOf(playerId);
  const nextActiveId = pub.aliveOrder[(currIdx + 1) % pub.aliveOrder.length];

  return {
    ...pub,
    currentBid: { quantity, face, bidderId: playerId },
    activePlayerId: nextActiveId,
    turnEndsAt: nextDeadline(pub.turnSeconds, serverOffset),
    pausedRemainingMs: null,
    log: pushLog(
      pub.log,
      `${playerName} apostou ${quantity}× face ${face}${face === 1 && pub.acesWild && !pub.isPalaficoRound ? ' (Ás)' : ''}.`,
      'info'
    ),
  };
}

export function applyCallDoubtOrExact(
  pub: PerudoPublicState,
  secret: PerudoSecretState,
  callerId: string,
  callType: 'DOUBT' | 'EXACT',
  playersMap: Record<string, HubRoomPlayer>
): PerudoPublicState {
  if (pub.phase !== 'BIDDING' || !pub.currentBid || pub.activePlayerId !== callerId) return pub;
  if (callType === 'EXACT' && !pub.exactCallEnabled) return pub;

  const bid = pub.currentBid;
  const callerName = playersMap[callerId]?.name || 'Jogador';
  const bidderName = playersMap[bid.bidderId]?.name || 'Jogador';
  const matchingCount = countMatchingDice(
    secret.hands,
    bid.face,
    pub.acesWild,
    pub.isPalaficoRound
  );

  const nextCounts = { ...pub.diceCounts };
  const nextPalaficoUsed = { ...pub.palaficoUsedBy };
  let loserId: string | null = null;
  let gainedDiePlayerId: string | null = null;
  let summary = '';

  if (callType === 'DOUBT') {
    if (matchingCount >= bid.quantity) {
      loserId = callerId;
      summary = `${callerName} duvidou, mas havia ${matchingCount}× face ${bid.face}! ${callerName} perde 1 dado.`;
    } else {
      loserId = bid.bidderId;
      summary = `${callerName} pegou o blefe! Só havia ${matchingCount}× face ${bid.face}. ${bidderName} perde 1 dado.`;
    }
    if (loserId) {
      nextCounts[loserId] = Math.max(0, (nextCounts[loserId] || 0) - 1);
    }
  } else {
    // EXACT call
    if (matchingCount === bid.quantity) {
      if ((nextCounts[callerId] || 0) < pub.startingDice) {
        nextCounts[callerId] = (nextCounts[callerId] || 0) + 1;
        gainedDiePlayerId = callerId;
        summary = `EXATO! Havia exatamente ${matchingCount}× face ${bid.face}! ${callerName} ganhou +1 dado.`;
      } else {
        summary = `EXATO! Havia exatamente ${matchingCount}× face ${bid.face}! ${callerName} já estava no máximo.`;
      }
    } else {
      loserId = callerId;
      nextCounts[callerId] = Math.max(0, (nextCounts[callerId] || 0) - 1);
      summary = `${callerName} pediu EXATO, mas havia ${matchingCount}× face ${bid.face}. ${callerName} perde 1 dado.`;
    }
  }

  let eliminatedPlayerId: string | null = null;
  const nextElim = [...pub.eliminationOrder];
  const nextAlive = pub.aliveOrder.filter((id) => {
    if (nextCounts[id] <= 0) {
      if (!nextElim.includes(id)) {
        nextElim.push(id);
        eliminatedPlayerId = id;
      }
      return false;
    }
    return true;
  });

  // Trigger Palafico next round if loser just reached 1 die for the first time
  let pendingPalaficoNext = false;
  if (
    pub.palaficoEnabled &&
    loserId &&
    nextCounts[loserId] === 1 &&
    !nextPalaficoUsed[loserId] &&
    nextAlive.length > 2
  ) {
    pendingPalaficoNext = true;
    nextPalaficoUsed[loserId] = true;
  }

  const nextStarterId =
    loserId && nextAlive.includes(loserId)
      ? loserId
      : nextAlive[0] || pub.aliveOrder[0];

  const totalDiceOnTable = Object.values(nextCounts).reduce((a, b) => a + b, 0);

  return {
    ...pub,
    phase: 'REVEAL',
    diceCounts: nextCounts,
    totalDiceOnTable,
    aliveOrder: nextAlive,
    eliminationOrder: nextElim,
    palaficoUsedBy: nextPalaficoUsed,
    pendingPalaficoNext,
    nextStarterId,
    revealData: {
      callerId,
      callType,
      bid,
      allDice: secret.hands,
      matchingCount,
      loserId,
      gainedDiePlayerId,
      eliminatedPlayerId,
      summary,
    },
    turnEndsAt: null,
    pausedRemainingMs: null,
    log: pushLog(pub.log, summary, callType === 'DOUBT' && loserId === bid.bidderId ? 'success' : 'warning'),
  };
}

export function applyNextPerudoRound(
  pub: PerudoPublicState,
  serverOffset: number
): GameStateSnapshot<PerudoPublicState, PerudoPrivateState, PerudoSecretState> {
  if (pub.aliveOrder.length <= 1) {
    return {
      publicState: {
        ...pub,
        phase: 'FINISHED',
        turnEndsAt: null,
        pausedRemainingMs: null,
        log: pushLog(pub.log, 'Partida encerrada! Temos um campeão de Perudo!', 'success'),
      },
      secretState: { hands: {} },
    };
  }

  const hands: Record<string, number[]> = {};
  const privateByPlayer: Record<string, PerudoPrivateState> = {};
  pub.aliveOrder.forEach((uid) => {
    const h = rollDice(pub.diceCounts[uid] || 0);
    hands[uid] = h;
    privateByPlayer[uid] = { dice: h };
  });

  const starterId =
    pub.nextStarterId && pub.aliveOrder.includes(pub.nextStarterId)
      ? pub.nextStarterId
      : pub.aliveOrder[0];
  const isPalafico = pub.pendingPalaficoNext;

  return {
    publicState: {
      ...pub,
      round: pub.round + 1,
      phase: 'BIDDING',
      activePlayerId: starterId,
      currentBid: null,
      isPalaficoRound: isPalafico,
      pendingPalaficoNext: false,
      revealData: null,
      turnEndsAt: nextDeadline(pub.turnSeconds, serverOffset),
      pausedRemainingMs: null,
      log: pushLog(
        pub.log,
        isPalafico
          ? `Rodada ${pub.round + 1} — PALAFICO! Ás não é curinga e só quem tem 1 dado troca a face.`
          : `Rodada ${pub.round + 1}: novos dados rolados (${pub.totalDiceOnTable} na mesa).`,
        isPalafico ? 'warning' : 'info'
      ),
    },
    privateByPlayer,
    secretState: { hands },
  };
}
