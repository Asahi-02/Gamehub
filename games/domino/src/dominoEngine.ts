import {
  createDominoSet,
  shuffleItems,
  type ActionLogItem,
  type DominoTile,
  type GameStateSnapshot,
  type HubRoomPlayer,
  type HubTeam,
} from '@hub/game-sdk';

export type DominoPhase = 'PLAYING' | 'ROUND_RESULT' | 'FINISHED';

export interface DominoRoundOutcome {
  winnerId: string | null;
  winnerTeamId: string | null;
  pointsAwarded: number;
  reason: string;
  locked: boolean;
  revealedHands: Record<string, DominoTile[]>;
}

export interface DominoPublicState {
  matchId: string;
  round: number;
  phase: DominoPhase;
  isTeams: boolean;
  teams: HubTeam[];
  playerTeams: Record<string, string>;
  playerOrder: string[];
  activePlayerId: string;
  board: DominoTile[];
  leftEnd: number | null;
  rightEnd: number | null;
  boneyardCount: number;
  boneyardEnabled: boolean;
  handCounts: Record<string, number>;
  consecutivePasses: number;
  scores: Record<string, number>; // keyed by teamId if isTeams else uid
  targetPoints: number;
  roundOutcome: DominoRoundOutcome | null;
  log: ActionLogItem[];
}

export interface DominoPrivateState {
  hand: DominoTile[];
}

export interface DominoSecretState {
  boneyard: DominoTile[];
  hands: Record<string, DominoTile[]>;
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

export function getPlayableSides(
  tile: DominoTile,
  leftEnd: number | null,
  rightEnd: number | null
): ('left' | 'right')[] {
  if (leftEnd === null || rightEnd === null) return ['left'];
  const sides: ('left' | 'right')[] = [];
  if (tile.a === leftEnd || tile.b === leftEnd) sides.push('left');
  if (leftEnd !== rightEnd && (tile.a === rightEnd || tile.b === rightEnd)) sides.push('right');
  return sides;
}

function pipSum(tiles: DominoTile[]): number {
  return tiles.reduce((sum, t) => sum + t.a + t.b, 0);
}

function findStartingPlayer(playerOrder: string[], hands: Record<string, DominoTile[]>): string {
  for (let d = 6; d >= 0; d--) {
    for (const uid of playerOrder) {
      if ((hands[uid] || []).some((t) => t.a === d && t.b === d)) return uid;
    }
  }
  return playerOrder[0];
}

function buildPrivateMap(hands: Record<string, DominoTile[]>): Record<string, DominoPrivateState> {
  const map: Record<string, DominoPrivateState> = {};
  Object.entries(hands).forEach(([uid, h]) => {
    map[uid] = { hand: [...h] };
  });
  return map;
}

function dealDominoRound(
  matchId: string,
  round: number,
  playerOrder: string[],
  isTeams: boolean,
  teams: HubTeam[],
  playerTeams: Record<string, string>,
  scores: Record<string, number>,
  boneyardEnabled: boolean,
  targetPoints: number,
  prevLog: ActionLogItem[],
  forcedStarterId?: string
): GameStateSnapshot<DominoPublicState, DominoPrivateState, DominoSecretState> {
  const deck = shuffleItems(createDominoSet());
  const hands: Record<string, DominoTile[]> = {};
  const handCounts: Record<string, number> = {};
  playerOrder.forEach((uid) => {
    const h = deck.splice(0, 7);
    hands[uid] = h;
    handCounts[uid] = h.length;
  });

  const starterId =
    forcedStarterId && playerOrder.includes(forcedStarterId)
      ? forcedStarterId
      : findStartingPlayer(playerOrder, hands);

  const publicState: DominoPublicState = {
    matchId,
    round,
    phase: 'PLAYING',
    isTeams,
    teams,
    playerTeams,
    playerOrder,
    activePlayerId: starterId,
    board: [],
    leftEnd: null,
    rightEnd: null,
    boneyardCount: deck.length,
    boneyardEnabled,
    handCounts,
    consecutivePasses: 0,
    scores,
    targetPoints,
    roundOutcome: null,
    log: pushLog(prevLog, `Rodada ${round} iniciada! 7 peças para cada jogador.`, 'info'),
  };

  return {
    publicState,
    privateByPlayer: buildPrivateMap(hands),
    secretState: { boneyard: deck, hands },
  };
}

export function createDominoMatch(
  players: HubRoomPlayer[],
  teams: HubTeam[],
  houseRules: Record<string, unknown>
): GameStateSnapshot<DominoPublicState, DominoPrivateState, DominoSecretState> {
  const active = players.filter((p) => p.role !== 'spectator').slice(0, 4);
  const modeRule = String(houseRules.mode || 'auto');
  const isTeams = (modeRule === 'teams' || (modeRule === 'auto' && active.length === 4)) && active.length === 4;
  const boneyardEnabled =
    houseRules.boneyardEnabled === undefined ? true : Boolean(houseRules.boneyardEnabled);
  const targetPoints = Number(houseRules.targetPoints || 50);

  const t1: HubTeam = teams[0] || { id: 'team_1', name: 'Dupla Esmeralda', color: '#10B981' };
  const t2: HubTeam = teams[1] || { id: 'team_2', name: 'Dupla Roxo', color: '#7C3AED' };
  const playerTeams: Record<string, string> = {};
  let playerOrder: string[];
  const scores: Record<string, number> = {};

  if (isTeams) {
    // Alternate team seating
    const g1 = active.filter((_, i) => i % 2 === 0);
    const g2 = active.filter((_, i) => i % 2 === 1);
    playerOrder = [g1[0].id, g2[0].id, g1[1].id, g2[1].id];
    g1.forEach((p) => (playerTeams[p.id] = t1.id));
    g2.forEach((p) => (playerTeams[p.id] = t2.id));
    scores[t1.id] = 0;
    scores[t2.id] = 0;
  } else {
    playerOrder = active.map((p) => p.id);
    active.forEach((p) => {
      scores[p.id] = 0;
    });
  }

  return dealDominoRound(
    `dom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    1,
    playerOrder,
    isTeams,
    isTeams ? [t1, t2] : [],
    playerTeams,
    scores,
    boneyardEnabled,
    targetPoints,
    []
  );
}

function finishRound(
  pub: DominoPublicState,
  secret: DominoSecretState,
  winnerId: string | null,
  locked: boolean,
  playersMap: Record<string, HubRoomPlayer>
) {
  let actualWinnerId = winnerId;
  if (locked) {
    let bestPips = Infinity;
    pub.playerOrder.forEach((uid) => {
      const sum = pipSum(secret.hands[uid] || []);
      if (sum < bestPips) {
        bestPips = sum;
        actualWinnerId = uid;
      }
    });
  }

  const winnerTeamId = actualWinnerId && pub.isTeams ? pub.playerTeams[actualWinnerId] : null;
  const winnerKey = winnerTeamId || actualWinnerId || '';
  const totalOpponentPips = pub.playerOrder
    .filter((uid) => (winnerTeamId ? pub.playerTeams[uid] !== winnerTeamId : uid !== actualWinnerId))
    .reduce((sum, uid) => sum + pipSum(secret.hands[uid] || []), 0);
  const pointsAwarded = pub.targetPoints <= 1 ? 1 : Math.max(1, totalOpponentPips);

  const nextScores = { ...pub.scores };
  if (winnerKey) nextScores[winnerKey] = (nextScores[winnerKey] || 0) + pointsAwarded;

  const wLabel = winnerTeamId
    ? pub.teams.find((t) => t.id === winnerTeamId)?.name || 'Dupla'
    : playersMap[actualWinnerId || '']?.name || 'Jogador';
  const reason = locked
    ? `Jogo trancado! ${wLabel} tinha menos pontos e somou +${pointsAwarded} pts.`
    : `${wLabel} bateu e somou +${pointsAwarded} pts!`;

  const reachedTarget = (nextScores[winnerKey] || 0) >= pub.targetPoints;

  return {
    publicState: {
      ...pub,
      phase: (reachedTarget ? 'FINISHED' : 'ROUND_RESULT') as DominoPhase,
      scores: nextScores,
      roundOutcome: {
        winnerId: actualWinnerId,
        winnerTeamId,
        pointsAwarded,
        reason,
        locked,
        revealedHands: secret.hands,
      },
      log: pushLog(pub.log, reason, 'success'),
    },
    secretState: secret,
    privateByPlayer: buildPrivateMap(secret.hands),
  };
}

export function applyPlayTile(
  pub: DominoPublicState,
  secret: DominoSecretState,
  uid: string,
  tileId: string,
  side: 'left' | 'right' | undefined,
  playersMap: Record<string, HubRoomPlayer>
) {
  if (pub.phase !== 'PLAYING' || pub.activePlayerId !== uid) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  const myHand = [...(secret.hands[uid] || [])];
  const idx = myHand.findIndex((t) => t.id === tileId);
  if (idx === -1) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  const tile = myHand[idx];
  const sides = getPlayableSides(tile, pub.leftEnd, pub.rightEnd);
  if (sides.length === 0) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  const chosenSide = side && sides.includes(side) ? side : sides[0];
  myHand.splice(idx, 1);

  let board = [...pub.board];
  let leftEnd = pub.leftEnd;
  let rightEnd = pub.rightEnd;

  if (board.length === 0) {
    board = [tile];
    leftEnd = tile.a;
    rightEnd = tile.b;
  } else if (chosenSide === 'left') {
    const oriented: DominoTile =
      tile.b === leftEnd ? tile : { id: tile.id, a: tile.b, b: tile.a };
    board = [oriented, ...board];
    leftEnd = oriented.a;
  } else {
    const oriented: DominoTile =
      tile.a === rightEnd ? tile : { id: tile.id, a: tile.b, b: tile.a };
    board = [...board, oriented];
    rightEnd = oriented.b;
  }

  const nextHands = { ...secret.hands, [uid]: myHand };
  const nextCounts = { ...pub.handCounts, [uid]: myHand.length };
  const pName = playersMap[uid]?.name || 'Jogador';
  const nextPubBase: DominoPublicState = {
    ...pub,
    board,
    leftEnd,
    rightEnd,
    handCounts: nextCounts,
    consecutivePasses: 0,
    log: pushLog(pub.log, `${pName} jogou [${tile.a}|${tile.b}].`, 'info'),
  };
  const nextSec: DominoSecretState = { ...secret, hands: nextHands };

  if (myHand.length === 0) {
    return finishRound(nextPubBase, nextSec, uid, false, playersMap);
  }

  const nextIdx = (pub.playerOrder.indexOf(uid) + 1) % pub.playerOrder.length;
  return {
    publicState: { ...nextPubBase, activePlayerId: pub.playerOrder[nextIdx] },
    secretState: nextSec,
    privateByPlayer: buildPrivateMap(nextHands),
  };
}

export function applyDrawBoneyard(
  pub: DominoPublicState,
  secret: DominoSecretState,
  uid: string,
  playersMap: Record<string, HubRoomPlayer>
) {
  if (pub.phase !== 'PLAYING' || pub.activePlayerId !== uid || !pub.boneyardEnabled) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  const boneyard = [...secret.boneyard];
  const drawn = boneyard.pop();
  if (!drawn) {
    return applyPassDomino(pub, secret, uid, playersMap);
  }
  const nextHands = { ...secret.hands, [uid]: [...(secret.hands[uid] || []), drawn] };
  const nextCounts = { ...pub.handCounts, [uid]: nextHands[uid].length };
  return {
    publicState: {
      ...pub,
      boneyardCount: boneyard.length,
      handCounts: nextCounts,
      log: pushLog(pub.log, `${playersMap[uid]?.name || 'Jogador'} comprou 1 peça do dorme.`),
    },
    secretState: { boneyard, hands: nextHands },
    privateByPlayer: buildPrivateMap(nextHands),
  };
}

export function applyPassDomino(
  pub: DominoPublicState,
  secret: DominoSecretState,
  uid: string,
  playersMap: Record<string, HubRoomPlayer>
) {
  if (pub.phase !== 'PLAYING' || pub.activePlayerId !== uid) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  const nextPasses = pub.consecutivePasses + 1;
  const pName = playersMap[uid]?.name || 'Jogador';
  const nextPubBase: DominoPublicState = {
    ...pub,
    consecutivePasses: nextPasses,
    log: pushLog(pub.log, `${pName} passou a vez.`, 'warning'),
  };
  if (nextPasses >= pub.playerOrder.length) {
    return finishRound(nextPubBase, secret, null, true, playersMap);
  }
  const nextIdx = (pub.playerOrder.indexOf(uid) + 1) % pub.playerOrder.length;
  return {
    publicState: { ...nextPubBase, activePlayerId: pub.playerOrder[nextIdx] },
    secretState: secret,
    privateByPlayer: buildPrivateMap(secret.hands),
  };
}

export function applyNextDominoRound(pub: DominoPublicState) {
  return dealDominoRound(
    pub.matchId,
    pub.round + 1,
    pub.playerOrder,
    pub.isTeams,
    pub.teams,
    pub.playerTeams,
    pub.scores,
    pub.boneyardEnabled,
    pub.targetPoints,
    pub.log,
    pub.roundOutcome?.winnerId || undefined
  );
}
