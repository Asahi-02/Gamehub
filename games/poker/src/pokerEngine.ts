import {
  createStandardDeck,
  shuffleItems,
  type ActionLogItem,
  type GameStateSnapshot,
  type HubRoomPlayer,
  type PlayingCard,
} from '@hub/game-sdk';
import {
  comparePokerHands,
  computePokerSidePots,
  evaluateBestPokerHand,
} from './pokerEvaluator';

export type PokerPhase =
  | 'PRE_FLOP'
  | 'FLOP'
  | 'TURN'
  | 'RIVER'
  | 'SHOWDOWN'
  | 'FINISHED';

export interface PokerPlayerPublic {
  id: string;
  chips: number;
  betThisStreet: number;
  totalContributed: number;
  folded: boolean;
  allIn: boolean;
  eliminated: boolean;
  roleBadge?: 'D' | 'SB' | 'BB' | null;
}

export interface PokerPublicState {
  matchId: string;
  handNumber: number;
  phase: PokerPhase;
  playerOrder: string[];
  dealerIndex: number;
  activePlayerId: string;
  players: Record<string, PokerPlayerPublic>;
  communityCards: PlayingCard[];
  pot: number;
  currentBet: number;
  minRaise: number;
  smallBlind: number;
  bigBlind: number;
  baseSmallBlind: number;
  blindEscalationHands: number;
  startingChips: number;
  actedThisStreet: string[];
  showdownHands: Record<string, { cards: PlayingCard[]; label: string }> | null;
  showdownSummary: string | null;
  winnersIds: string[];
  turnSeconds: number;
  turnEndsAt: number | null;
  pausedRemainingMs: number | null;
  log: ActionLogItem[];
}

export interface PokerPrivateState {
  holeCards: PlayingCard[];
}

export interface PokerSecretState {
  deck: PlayingCard[];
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
  ].slice(0, 22);
}

function buildPrivateMap(hands: Record<string, PlayingCard[]>): Record<string, PokerPrivateState> {
  const map: Record<string, PokerPrivateState> = {};
  Object.entries(hands).forEach(([uid, cards]) => {
    map[uid] = { holeCards: [...cards] };
  });
  return map;
}

function aliveIds(pub: PokerPublicState): string[] {
  return pub.playerOrder.filter((id) => !pub.players[id]?.eliminated);
}

function nonFoldedIds(pub: PokerPublicState): string[] {
  return pub.playerOrder.filter((id) => !pub.players[id]?.eliminated && !pub.players[id]?.folded);
}

function nextActiveSeat(pub: PokerPublicState, fromId: string): string {
  const idx = pub.playerOrder.indexOf(fromId);
  for (let i = 1; i <= pub.playerOrder.length; i++) {
    const cand = pub.playerOrder[(idx + i) % pub.playerOrder.length];
    const cp = pub.players[cand];
    if (cp && !cp.eliminated && !cp.folded && !cp.allIn) return cand;
  }
  return fromId;
}

function calcDeadline(turnSeconds: number, serverOffset: number): number | null {
  if (!turnSeconds || turnSeconds <= 0) return null;
  return Date.now() + serverOffset + turnSeconds * 1000;
}

function setupHand(
  matchId: string,
  handNumber: number,
  playerOrder: string[],
  chipsById: Record<string, number>,
  dealerIndex: number,
  baseSmallBlind: number,
  blindEscalationHands: number,
  startingChips: number,
  turnSeconds: number,
  serverOffset: number,
  prevLog: ActionLogItem[]
): GameStateSnapshot<PokerPublicState, PokerPrivateState, PokerSecretState> {
  const alive = playerOrder.filter((id) => (chipsById[id] || 0) > 0);
  if (alive.length <= 1) {
    const players: Record<string, PokerPlayerPublic> = {};
    playerOrder.forEach((id) => {
      players[id] = {
        id,
        chips: chipsById[id] || 0,
        betThisStreet: 0,
        totalContributed: 0,
        folded: false,
        allIn: false,
        eliminated: (chipsById[id] || 0) <= 0,
        roleBadge: null,
      };
    });
    return {
      publicState: {
        matchId,
        handNumber,
        phase: 'FINISHED',
        playerOrder,
        dealerIndex,
        activePlayerId: alive[0] || playerOrder[0],
        players,
        communityCards: [],
        pot: 0,
        currentBet: 0,
        minRaise: baseSmallBlind * 2,
        smallBlind: baseSmallBlind,
        bigBlind: baseSmallBlind * 2,
        baseSmallBlind,
        blindEscalationHands,
        startingChips,
        actedThisStreet: [],
        showdownHands: null,
        showdownSummary: 'Torneio finalizado!',
        winnersIds: alive,
        turnSeconds,
        turnEndsAt: null,
        pausedRemainingMs: null,
        log: pushLog(prevLog, 'Fim de jogo! Todas as fichas têm dono.', 'success'),
      },
      privateByPlayer: {},
      secretState: { deck: [], hands: {} },
    };
  }

  const level =
    blindEscalationHands > 0 ? Math.floor((handNumber - 1) / blindEscalationHands) : 0;
  const smallBlind = baseSmallBlind * Math.pow(2, Math.min(4, level));
  const bigBlind = smallBlind * 2;

  const deck = shuffleItems(createStandardDeck());
  const hands: Record<string, PlayingCard[]> = {};
  const players: Record<string, PokerPlayerPublic> = {};

  playerOrder.forEach((id) => {
    const chips = chipsById[id] || 0;
    const elim = chips <= 0;
    hands[id] = elim ? [] : [deck.pop()!, deck.pop()!];
    players[id] = {
      id,
      chips,
      betThisStreet: 0,
      totalContributed: 0,
      folded: elim,
      allIn: false,
      eliminated: elim,
      roleBadge: null,
    };
  });

  // Assign D / SB / BB among alive players
  const safeDealer = alive[dealerIndex % alive.length];
  const dPos = alive.indexOf(safeDealer);
  const sbId = alive.length === 2 ? safeDealer : alive[(dPos + 1) % alive.length];
  const bbId = alive.length === 2 ? alive[(dPos + 1) % alive.length] : alive[(dPos + 2) % alive.length];
  const utgId = alive.length === 2 ? safeDealer : alive[(dPos + 3) % alive.length];

  players[safeDealer].roleBadge = 'D';
  if (sbId !== safeDealer) players[sbId].roleBadge = 'SB';
  players[bbId].roleBadge = 'BB';

  const postBlind = (id: string, amount: number) => {
    const p = players[id];
    const paid = Math.min(p.chips, amount);
    p.chips -= paid;
    p.betThisStreet = paid;
    p.totalContributed = paid;
    if (p.chips === 0) p.allIn = true;
    return paid;
  };

  const sbPaid = postBlind(sbId, smallBlind);
  const bbPaid = postBlind(bbId, bigBlind);
  const pot = sbPaid + bbPaid;

  const pub: PokerPublicState = {
    matchId,
    handNumber,
    phase: 'PRE_FLOP',
    playerOrder,
    dealerIndex: dPos,
    activePlayerId: players[utgId]?.allIn ? nextActiveSeat({ playerOrder, players } as PokerPublicState, utgId) : utgId,
    players,
    communityCards: [],
    pot,
    currentBet: Math.max(sbPaid, bbPaid),
    minRaise: bigBlind,
    smallBlind,
    bigBlind,
    baseSmallBlind,
    blindEscalationHands,
    startingChips,
    actedThisStreet: [],
    showdownHands: null,
    showdownSummary: null,
    winnersIds: [],
    turnSeconds,
    turnEndsAt: calcDeadline(turnSeconds, serverOffset),
    pausedRemainingMs: null,
    log: pushLog(prevLog, `Mão ${handNumber} iniciada · Blinds ${smallBlind}/${bigBlind}.`, 'info'),
  };

  return {
    publicState: pub,
    privateByPlayer: buildPrivateMap(hands),
    secretState: { deck, hands },
  };
}

export function createPokerMatch(
  players: HubRoomPlayer[],
  houseRules: Record<string, unknown>,
  serverOffset: number
): GameStateSnapshot<PokerPublicState, PokerPrivateState, PokerSecretState> {
  const ordered = shuffleItems(players.filter((p) => p.role !== 'spectator').slice(0, 8).map((p) => p.id));
  const startingChips = Number(houseRules.startingChips || 1000);
  const smallBlind = Number(houseRules.smallBlind || 10);
  const blindEscalationHands = Number(houseRules.blindEscalationHands ?? 5);
  const turnSeconds = Number(houseRules.turnSeconds || 0);

  const chipsById: Record<string, number> = {};
  ordered.forEach((id) => {
    chipsById[id] = startingChips;
  });

  return setupHand(
    `pkr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    1,
    ordered,
    chipsById,
    0,
    smallBlind,
    blindEscalationHands,
    startingChips,
    turnSeconds,
    serverOffset,
    []
  );
}

function finishShowdown(
  pub: PokerPublicState,
  secret: PokerSecretState,
  playersMap: Record<string, HubRoomPlayer>
) {
  const remaining = nonFoldedIds(pub);
  const deck = [...secret.deck];
  let community = [...pub.communityCards];
  while (remaining.length > 1 && community.length < 5 && deck.length > 0) {
    community.push(deck.pop()!);
  }

  const nextPlayers = { ...pub.players };
  Object.keys(nextPlayers).forEach((id) => {
    nextPlayers[id] = { ...nextPlayers[id] };
  });

  if (remaining.length === 1) {
    const winId = remaining[0];
    nextPlayers[winId].chips += pub.pot;
    const wName = playersMap[winId]?.name || 'Jogador';
    return {
      publicState: {
        ...pub,
        phase: 'SHOWDOWN' as PokerPhase,
        players: nextPlayers,
        communityCards: community,
        showdownHands: null,
        showdownSummary: `${wName} levou o pote de ${pub.pot} fichas (todos correram)!`,
        winnersIds: [winId],
        turnEndsAt: null,
        log: pushLog(pub.log, `${wName} levou ${pub.pot} fichas (desistências).`, 'success'),
      },
      secretState: { ...secret, deck },
      privateByPlayer: buildPrivateMap(secret.hands),
    };
  }

  const contribs: Record<string, number> = {};
  pub.playerOrder.forEach((id) => {
    contribs[id] = nextPlayers[id]?.totalContributed || 0;
  });
  const sidePots = computePokerSidePots(contribs, remaining);

  const evals: Record<string, ReturnType<typeof evaluateBestPokerHand>> = {};
  const showdownHands: Record<string, { cards: PlayingCard[]; label: string }> = {};
  remaining.forEach((id) => {
    const hand = secret.hands[id] || [];
    const ev = evaluateBestPokerHand([...hand, ...community]);
    evals[id] = ev;
    showdownHands[id] = { cards: hand, label: ev.label };
  });

  const winnerSet = new Set<string>();
  const summaryParts: string[] = [];

  sidePots.forEach((sp, pIdx) => {
    let best = evals[sp.eligibleIds[0]];
    sp.eligibleIds.forEach((id) => {
      if (comparePokerHands(evals[id], best) > 0) best = evals[id];
    });
    const potWinners = sp.eligibleIds.filter((id) => comparePokerHands(evals[id], best) === 0);
    const share = Math.floor(sp.amount / potWinners.length);
    let rem = sp.amount % potWinners.length;
    potWinners.forEach((wid) => {
      nextPlayers[wid].chips += share + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
      winnerSet.add(wid);
    });
    const wNames = potWinners.map((wid) => playersMap[wid]?.name || 'Jogador').join(' & ');
    summaryParts.push(
      `${pIdx === 0 ? 'Pote' : `Pote Lateral ${pIdx}`} (${sp.amount}): ${wNames} (${best.label})`
    );
  });

  const summary = summaryParts.join(' · ');
  return {
    publicState: {
      ...pub,
      phase: 'SHOWDOWN' as PokerPhase,
      players: nextPlayers,
      communityCards: community,
      showdownHands,
      showdownSummary: summary,
      winnersIds: Array.from(winnerSet),
      turnEndsAt: null,
      log: pushLog(pub.log, `Showdown: ${summary}`, 'success'),
    },
    secretState: { ...secret, deck },
    privateByPlayer: buildPrivateMap(secret.hands),
  };
}

function advanceStreetOrNext(
  pub: PokerPublicState,
  secret: PokerSecretState,
  playersMap: Record<string, HubRoomPlayer>,
  serverOffset: number
) {
  const remaining = nonFoldedIds(pub);
  if (remaining.length <= 1) {
    return finishShowdown(pub, secret, playersMap);
  }

  const canAct = remaining.filter((id) => !pub.players[id]?.allIn);
  const allMatched = canAct.every(
    (id) =>
      pub.actedThisStreet.includes(id) &&
      pub.players[id].betThisStreet === pub.currentBet
  );

  if (!allMatched) {
    return {
      publicState: {
        ...pub,
        activePlayerId: nextActiveSeat(pub, pub.activePlayerId),
        turnEndsAt: calcDeadline(pub.turnSeconds, serverOffset),
      },
      secretState: secret,
      privateByPlayer: buildPrivateMap(secret.hands),
    };
  }

  // Advance street
  const deck = [...secret.deck];
  const community = [...pub.communityCards];
  let nextPhase: PokerPhase = pub.phase;
  if (pub.phase === 'PRE_FLOP') {
    nextPhase = 'FLOP';
    community.push(deck.pop()!, deck.pop()!, deck.pop()!);
  } else if (pub.phase === 'FLOP') {
    nextPhase = 'TURN';
    community.push(deck.pop()!);
  } else if (pub.phase === 'TURN') {
    nextPhase = 'RIVER';
    community.push(deck.pop()!);
  } else {
    return finishShowdown(pub, { ...secret, deck }, playersMap);
  }

  const nextPlayers = { ...pub.players };
  Object.keys(nextPlayers).forEach((id) => {
    nextPlayers[id] = { ...nextPlayers[id], betThisStreet: 0 };
  });

  if (canAct.length <= 1) {
    // Everyone else All-in → run straight to showdown
    return finishShowdown(
      { ...pub, phase: nextPhase, players: nextPlayers, communityCards: community, currentBet: 0, actedThisStreet: [] },
      { ...secret, deck },
      playersMap
    );
  }

  const alive = aliveIds(pub);
  const dealerId = alive[pub.dealerIndex % alive.length] || alive[0];
  const starter = nextActiveSeat({ ...pub, players: nextPlayers }, dealerId);

  return {
    publicState: {
      ...pub,
      phase: nextPhase,
      players: nextPlayers,
      communityCards: community,
      currentBet: 0,
      minRaise: pub.bigBlind,
      actedThisStreet: [],
      activePlayerId: starter,
      turnEndsAt: calcDeadline(pub.turnSeconds, serverOffset),
      log: pushLog(pub.log, `Abrindo ${nextPhase}!`, 'info'),
    },
    secretState: { ...secret, deck },
    privateByPlayer: buildPrivateMap(secret.hands),
  };
}

export function applyPokerAction(
  pub: PokerPublicState,
  secret: PokerSecretState,
  uid: string,
  actionType: 'FOLD' | 'CHECK_OR_CALL' | 'RAISE' | 'ALL_IN',
  totalBet: number | undefined,
  playersMap: Record<string, HubRoomPlayer>,
  serverOffset: number
) {
  if (
    pub.phase === 'SHOWDOWN' ||
    pub.phase === 'FINISHED' ||
    pub.activePlayerId !== uid
  ) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  const p = { ...pub.players[uid] };
  if (!p || p.eliminated || p.folded || p.allIn) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }

  const nextPlayers = { ...pub.players };
  let pot = pub.pot;
  let currentBet = pub.currentBet;
  let minRaise = pub.minRaise;
  let acted = Array.from(new Set([...pub.actedThisStreet, uid]));
  const pName = playersMap[uid]?.name || 'Jogador';
  let logText = '';

  if (actionType === 'FOLD') {
    p.folded = true;
    logText = `${pName} correu (Fold).`;
  } else if (actionType === 'CHECK_OR_CALL') {
    const toCall = Math.max(0, currentBet - p.betThisStreet);
    const paid = Math.min(p.chips, toCall);
    p.chips -= paid;
    p.betThisStreet += paid;
    p.totalContributed += paid;
    pot += paid;
    if (p.chips === 0) p.allIn = true;
    logText = toCall === 0 ? `${pName} deu Mesa (Check).` : `${pName} pagou ${paid}.`;
  } else if (actionType === 'ALL_IN' || actionType === 'RAISE') {
    const maxTotal = p.betThisStreet + p.chips;
    const desired =
      actionType === 'ALL_IN'
        ? maxTotal
        : Math.min(maxTotal, Math.max(currentBet + minRaise, Number(totalBet || currentBet + minRaise)));
    const added = Math.max(0, desired - p.betThisStreet);
    p.chips -= added;
    p.betThisStreet += added;
    p.totalContributed += added;
    pot += added;
    if (p.chips === 0) p.allIn = true;
    if (p.betThisStreet > currentBet) {
      const raiseDelta = p.betThisStreet - currentBet;
      if (raiseDelta >= minRaise) minRaise = raiseDelta;
      currentBet = p.betThisStreet;
      acted = [uid]; // Re-open action for everyone else!
    }
    logText =
      actionType === 'ALL_IN'
        ? `${pName} foi ALL-IN (${p.betThisStreet})!`
        : `${pName} aumentou para ${p.betThisStreet}.`;
  }

  nextPlayers[uid] = p;
  return advanceStreetOrNext(
    {
      ...pub,
      players: nextPlayers,
      pot,
      currentBet,
      minRaise,
      actedThisStreet: acted,
      log: pushLog(pub.log, logText, actionType === 'ALL_IN' ? 'warning' : 'info'),
    },
    secret,
    playersMap,
    serverOffset
  );
}

export function applyNextPokerHand(pub: PokerPublicState, serverOffset: number) {
  const chipsById: Record<string, number> = {};
  pub.playerOrder.forEach((id) => {
    chipsById[id] = pub.players[id]?.chips || 0;
  });
  return setupHand(
    pub.matchId,
    pub.handNumber + 1,
    pub.playerOrder,
    chipsById,
    pub.dealerIndex + 1,
    pub.baseSmallBlind,
    pub.blindEscalationHands,
    pub.startingChips,
    pub.turnSeconds,
    serverOffset,
    pub.log
  );
}
