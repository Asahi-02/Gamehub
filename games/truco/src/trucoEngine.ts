import {
  createStandardDeck,
  formatCardShort,
  shuffleItems,
  type ActionLogItem,
  type CardRank,
  type GameStateSnapshot,
  type HubRoomPlayer,
  type HubTeam,
  type PlayingCard,
} from '@hub/game-sdk';

export type TrucoVariant = 'paulista' | 'mineiro';
export type TrucoPhase =
  | 'MAO_DE_11_DECIDE'
  | 'PLAYING'
  | 'TRUCO_RESPONSE'
  | 'HAND_RESULT'
  | 'FINISHED';

export interface TrucoTrickPlay {
  playerId: string;
  teamId: string;
  card: PlayingCard;
  faceDown: boolean;
  power: number;
}

export interface TrucoPublicState {
  matchId: string;
  handNumber: number;
  variant: TrucoVariant;
  targetPoints: number;
  ironHandEnabled: boolean;
  phase: TrucoPhase;
  teams: HubTeam[];
  playerOrder: string[];
  playerTeams: Record<string, string>;
  scores: Record<string, number>;
  vira: PlayingCard | null;
  manilhaRank: CardRank | null;
  isIronHand: boolean;
  maoDe11TeamId: string | null;
  stake: number;
  lastTrucoByTeamId: string | null;
  pendingTruco: {
    requesterId: string;
    requesterTeamId: string;
    targetTeamId: string;
    newStake: number;
  } | null;
  trickIndex: number; // 0, 1, 2
  trickWinners: Array<string | 'TIE' | null>;
  currentPlays: TrucoTrickPlay[];
  activePlayerId: string;
  handStarterIndex: number;
  handCounts: Record<string, number>;
  lastHandSummary: string | null;
  log: ActionLogItem[];
}

export interface TrucoPrivateState {
  hand: PlayingCard[];
}

export interface TrucoSecretState {
  hands: Record<string, PlayingCard[]>;
}

const BASE_ORDER: CardRank[] = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3'];
const SUIT_POWER: Record<string, number> = {
  diamonds: 100, // Ouros (mole)
  spades: 101,   // Espadas (espadilha)
  hearts: 102,   // Copas (copeta)
  clubs: 103,    // Paus (zap)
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
  ].slice(0, 20);
}

export function getNextManilhaRank(vira: PlayingCard): CardRank {
  const idx = BASE_ORDER.indexOf(vira.rank);
  return BASE_ORDER[(idx + 1) % BASE_ORDER.length];
}

export function getTrucoCardPower(
  card: PlayingCard,
  variant: TrucoVariant,
  vira: PlayingCard | null
): number {
  if (variant === 'mineiro') {
    if (card.rank === '4' && card.suit === 'clubs') return 103;    // Zap
    if (card.rank === '7' && card.suit === 'hearts') return 102;   // 7 Copas
    if (card.rank === 'A' && card.suit === 'spades') return 101;   // Espadilha
    if (card.rank === '7' && card.suit === 'diamonds') return 100; // 7 Ouros
  } else if (vira) {
    const manilha = getNextManilhaRank(vira);
    if (card.rank === manilha) return SUIT_POWER[card.suit] ?? 100;
  }
  return BASE_ORDER.indexOf(card.rank) + 1;
}

export function getNextTrucoStake(curr: number, variant: TrucoVariant): number | null {
  const ladder = variant === 'mineiro' ? [2, 4, 6, 9, 12] : [1, 3, 6, 9, 12];
  const idx = ladder.indexOf(curr);
  if (idx === -1) return ladder.find((v) => v > curr) ?? null;
  return idx + 1 < ladder.length ? ladder[idx + 1] : null;
}

function buildPrivateMap(hands: Record<string, PlayingCard[]>): Record<string, TrucoPrivateState> {
  const map: Record<string, TrucoPrivateState> = {};
  Object.entries(hands).forEach(([uid, h]) => {
    map[uid] = { hand: [...h] };
  });
  return map;
}

function otherTeam(pub: TrucoPublicState, teamId: string): string {
  return pub.teams.find((t) => t.id !== teamId)?.id || teamId;
}

function dealTrucoHand(
  matchId: string,
  handNumber: number,
  variant: TrucoVariant,
  targetPoints: number,
  ironHandEnabled: boolean,
  teams: HubTeam[],
  playerOrder: string[],
  playerTeams: Record<string, string>,
  scores: Record<string, number>,
  handStarterIndex: number,
  prevLog: ActionLogItem[]
): GameStateSnapshot<TrucoPublicState, TrucoPrivateState, TrucoSecretState> {
  const deck = shuffleItems(createStandardDeck({ excludeRanks: ['8', '9', '10'] }));
  const hands: Record<string, PlayingCard[]> = {};
  const handCounts: Record<string, number> = {};
  playerOrder.forEach((uid) => {
    const h = deck.splice(0, 3);
    hands[uid] = h;
    handCounts[uid] = h.length;
  });

  const vira = variant === 'paulista' ? deck.pop() || null : null;
  const manilhaRank = vira ? getNextManilhaRank(vira) : null;

  const s1 = scores[teams[0].id] || 0;
  const s2 = scores[teams[1].id] || 0;
  const isEleven = targetPoints === 12;
  const isIronHand = Boolean(isEleven && ironHandEnabled && s1 === 11 && s2 === 11);
  const maoDe11TeamId =
    isEleven && !isIronHand
      ? s1 === 11
        ? teams[0].id
        : s2 === 11
        ? teams[1].id
        : null
      : null;

  const initialStake = variant === 'mineiro' ? 2 : 1;
  const starterId = playerOrder[handStarterIndex % playerOrder.length];

  const pub: TrucoPublicState = {
    matchId,
    handNumber,
    variant,
    targetPoints,
    ironHandEnabled,
    phase: maoDe11TeamId ? 'MAO_DE_11_DECIDE' : 'PLAYING',
    teams,
    playerOrder,
    playerTeams,
    scores,
    vira,
    manilhaRank,
    isIronHand,
    maoDe11TeamId,
    stake: isIronHand ? 1 : initialStake,
    lastTrucoByTeamId: null,
    pendingTruco: null,
    trickIndex: 0,
    trickWinners: [null, null, null],
    currentPlays: [],
    activePlayerId: starterId,
    handStarterIndex: handStarterIndex % playerOrder.length,
    handCounts,
    lastHandSummary: null,
    log: pushLog(
      prevLog,
      isIronHand
        ? `Mão de Ferro (11×11)! Todos jogam às cegas!`
        : maoDe11TeamId
        ? `Mão de 11 para ${teams.find((t) => t.id === maoDe11TeamId)?.name}!`
        : `Mão ${handNumber} iniciada${vira ? ` · Vira ${formatCardShort(vira)} (manilha ${manilhaRank})` : ' (Truco Mineiro)'}.`,
      isIronHand || maoDe11TeamId ? 'warning' : 'info'
    ),
  };

  return {
    publicState: pub,
    privateByPlayer: buildPrivateMap(hands),
    secretState: { hands },
  };
}

export function createTrucoMatch(
  players: HubRoomPlayer[],
  teams: HubTeam[],
  houseRules: Record<string, unknown>
): GameStateSnapshot<TrucoPublicState, TrucoPrivateState, TrucoSecretState> {
  const active = players.filter((p) => p.role !== 'spectator').slice(0, 4);
  const variant = (houseRules.variant === 'mineiro' ? 'mineiro' : 'paulista') as TrucoVariant;
  const targetPoints = Number(houseRules.targetPoints || 12);
  const ironHandEnabled =
    houseRules.ironHandEnabled === undefined ? true : Boolean(houseRules.ironHandEnabled);

  const t1: HubTeam = teams[0] || { id: 'team_1', name: 'Equipe Esmeralda', color: '#10B981' };
  const t2: HubTeam = teams[1] || { id: 'team_2', name: 'Equipe Roxo', color: '#7C3AED' };

  const playerTeams: Record<string, string> = {};
  let playerOrder: string[];

  if (active.length >= 4) {
    playerOrder = [active[0].id, active[1].id, active[2].id, active[3].id];
    playerTeams[active[0].id] = t1.id;
    playerTeams[active[1].id] = t2.id;
    playerTeams[active[2].id] = t1.id;
    playerTeams[active[3].id] = t2.id;
  } else {
    playerOrder = active.slice(0, 2).map((p) => p.id);
    if (playerOrder[0]) playerTeams[playerOrder[0]] = t1.id;
    if (playerOrder[1]) playerTeams[playerOrder[1]] = t2.id;
  }

  return dealTrucoHand(
    `trc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    1,
    variant,
    targetPoints,
    ironHandEnabled,
    [t1, t2],
    playerOrder,
    playerTeams,
    { [t1.id]: 0, [t2.id]: 0 },
    0,
    []
  );
}

function awardHand(
  pub: TrucoPublicState,
  secret: TrucoSecretState,
  winnerTeamId: string,
  points: number,
  reason: string
) {
  const nextScores = {
    ...pub.scores,
    [winnerTeamId]: Math.min(pub.targetPoints, (pub.scores[winnerTeamId] || 0) + points),
  };
  const finished = nextScores[winnerTeamId] >= pub.targetPoints;
  return {
    publicState: {
      ...pub,
      phase: (finished ? 'FINISHED' : 'HAND_RESULT') as TrucoPhase,
      scores: nextScores,
      pendingTruco: null,
      lastHandSummary: reason,
      log: pushLog(pub.log, reason, 'success'),
    },
    secretState: secret,
    privateByPlayer: buildPrivateMap(secret.hands),
  };
}

function resolveHandWinnerFromTricks(
  winners: Array<string | 'TIE' | null>,
  t1: string,
  t2: string
): string | null {
  const w0 = winners[0];
  const w1 = winners[1];
  const w2 = winners[2];
  if (!w0 || !w1) return null;

  if (w0 === 'TIE' && w1 === 'TIE') {
    if (!w2) return null;
    return w2 === 'TIE' ? t1 : w2;
  }
  if (w0 === 'TIE') return w1;
  if (w1 === 'TIE') return w0;
  if (w0 === w1) return w0;
  if (!w2) return null;
  if (w2 === 'TIE') return w0; // Quem fez a primeira leva!
  return w2;
}

export function applyPlayTrucoCard(
  pub: TrucoPublicState,
  secret: TrucoSecretState,
  uid: string,
  cardId: string,
  faceDown: boolean,
  playersMap: Record<string, HubRoomPlayer>
) {
  if (pub.phase !== 'PLAYING' || pub.activePlayerId !== uid) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  const myHand = [...(secret.hands[uid] || [])];
  const idx = myHand.findIndex((c) => c.id === cardId);
  if (idx === -1) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  const [card] = myHand.splice(idx, 1);
  const actualFaceDown = Boolean(faceDown && pub.trickIndex > 0);
  const power = actualFaceDown ? -1 : getTrucoCardPower(card, pub.variant, pub.vira);
  const teamId = pub.playerTeams[uid];

  const nextHands = { ...secret.hands, [uid]: myHand };
  const nextCounts = { ...pub.handCounts, [uid]: myHand.length };
  const nextPlays: TrucoTrickPlay[] = [
    ...pub.currentPlays,
    { playerId: uid, teamId, card, faceDown: actualFaceDown, power },
  ];
  const pName = playersMap[uid]?.name || 'Jogador';
  let log = pushLog(
    pub.log,
    `${pName} jogou ${actualFaceDown ? 'carta coberta (virada)' : formatCardShort(card)}.`
  );

  // Trick complete?
  if (nextPlays.length >= pub.playerOrder.length) {
    let bestPower = -999;
    nextPlays.forEach((pl) => {
      if (pl.power > bestPower) bestPower = pl.power;
    });
    const bestPlays = nextPlays.filter((pl) => pl.power === bestPower);
    const winningTeams = Array.from(new Set(bestPlays.map((pl) => pl.teamId)));
    const trickResult: string | 'TIE' = winningTeams.length === 1 ? winningTeams[0] : 'TIE';

    const nextWinners = [...pub.trickWinners];
    nextWinners[pub.trickIndex] = trickResult;
    const tName =
      trickResult === 'TIE'
        ? 'Empatou (cangou)!'
        : `${pub.teams.find((t) => t.id === trickResult)?.name} levou a vaza ${pub.trickIndex + 1}!`;
    log = pushLog(log, tName, trickResult === 'TIE' ? 'warning' : 'info');

    const handWinner = resolveHandWinnerFromTricks(
      nextWinners,
      pub.teams[0].id,
      pub.teams[1].id
    );

    const nextPub: TrucoPublicState = {
      ...pub,
      currentPlays: nextPlays,
      trickWinners: nextWinners,
      handCounts: nextCounts,
      log,
    };

    if (handWinner) {
      const wName = pub.teams.find((t) => t.id === handWinner)?.name || 'Equipe';
      return awardHand(
        nextPub,
        { hands: nextHands },
        handWinner,
        pub.stake,
        `${wName} venceu a mão e somou +${pub.stake} pt${pub.stake > 1 ? 's' : ''}!`
      );
    }

    const nextTrickStarter = bestPlays[0]?.playerId || pub.playerOrder[0];
    return {
      publicState: {
        ...nextPub,
        trickIndex: Math.min(2, pub.trickIndex + 1),
        currentPlays: [],
        activePlayerId: nextTrickStarter,
      },
      secretState: { hands: nextHands },
      privateByPlayer: buildPrivateMap(nextHands),
    };
  }

  const nextPlayerIdx = (pub.playerOrder.indexOf(uid) + 1) % pub.playerOrder.length;
  return {
    publicState: {
      ...pub,
      currentPlays: nextPlays,
      handCounts: nextCounts,
      activePlayerId: pub.playerOrder[nextPlayerIdx],
      log,
    },
    secretState: { hands: nextHands },
    privateByPlayer: buildPrivateMap(nextHands),
  };
}

export function applyCallTruco(
  pub: TrucoPublicState,
  secret: TrucoSecretState,
  uid: string,
  playersMap: Record<string, HubRoomPlayer>
) {
  if (pub.phase !== 'PLAYING' || pub.isIronHand || pub.maoDe11TeamId) {
    return { publicState: pub, secretState: secret };
  }
  const myTeam = pub.playerTeams[uid];
  if (pub.lastTrucoByTeamId === myTeam) return { publicState: pub, secretState: secret };
  const nextStake = getNextTrucoStake(pub.stake, pub.variant);
  if (!nextStake) return { publicState: pub, secretState: secret };
  const targetTeamId = otherTeam(pub, myTeam);
  const pName = playersMap[uid]?.name || 'Jogador';

  return {
    publicState: {
      ...pub,
      phase: 'TRUCO_RESPONSE' as TrucoPhase,
      pendingTruco: {
        requesterId: uid,
        requesterTeamId: myTeam,
        targetTeamId,
        newStake: nextStake,
      },
      log: pushLog(pub.log, `${pName} pediu ${nextStake === 3 || nextStake === 4 ? 'TRUCO' : `VALENDO ${nextStake}`}!`, 'warning'),
    },
    secretState: secret,
  };
}

export function applyRespondTruco(
  pub: TrucoPublicState,
  secret: TrucoSecretState,
  uid: string,
  decision: 'ACCEPT' | 'FOLD' | 'RAISE',
  playersMap: Record<string, HubRoomPlayer>
) {
  if (pub.phase !== 'TRUCO_RESPONSE' || !pub.pendingTruco) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  const myTeam = pub.playerTeams[uid];
  if (myTeam !== pub.pendingTruco.targetTeamId) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  const pName = playersMap[uid]?.name || 'Jogador';

  if (decision === 'FOLD') {
    const winnerTeam = pub.pendingTruco.requesterTeamId;
    const wName = pub.teams.find((t) => t.id === winnerTeam)?.name || 'Equipe';
    return awardHand(
      pub,
      secret,
      winnerTeam,
      pub.stake,
      `${pName} correu! ${wName} levou +${pub.stake} pt${pub.stake > 1 ? 's' : ''}.`
    );
  }

  if (decision === 'ACCEPT') {
    return {
      publicState: {
        ...pub,
        phase: 'PLAYING' as TrucoPhase,
        stake: pub.pendingTruco.newStake,
        lastTrucoByTeamId: pub.pendingTruco.requesterTeamId,
        pendingTruco: null,
        log: pushLog(pub.log, `${pName} aceitou! Mão agora vale ${pub.pendingTruco.newStake} pts.`, 'success'),
      },
      secretState: secret,
      privateByPlayer: buildPrivateMap(secret.hands),
    };
  }

  // RAISE
  const nextRaise = getNextTrucoStake(pub.pendingTruco.newStake, pub.variant);
  if (!nextRaise) {
    return applyRespondTruco(pub, secret, uid, 'ACCEPT', playersMap);
  }
  return {
    publicState: {
      ...pub,
      stake: pub.pendingTruco.newStake,
      lastTrucoByTeamId: pub.pendingTruco.requesterTeamId,
      pendingTruco: {
        requesterId: uid,
        requesterTeamId: myTeam,
        targetTeamId: otherTeam(pub, myTeam),
        newStake: nextRaise,
      },
      log: pushLog(pub.log, `${pName} AUMENTOU para ${nextRaise}!!`, 'warning'),
    },
    secretState: secret,
    privateByPlayer: buildPrivateMap(secret.hands),
  };
}

export function applyMaoDe11Decision(
  pub: TrucoPublicState,
  secret: TrucoSecretState,
  uid: string,
  play: boolean
) {
  if (pub.phase !== 'MAO_DE_11_DECIDE' || !pub.maoDe11TeamId) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  if (pub.playerTeams[uid] !== pub.maoDe11TeamId) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  if (!play) {
    const opp = otherTeam(pub, pub.maoDe11TeamId);
    const oName = pub.teams.find((t) => t.id === opp)?.name || 'Adversário';
    return awardHand(pub, secret, opp, 1, `Correu da Mão de 11! ${oName} ganhou +1 pt.`);
  }
  return {
    publicState: {
      ...pub,
      phase: 'PLAYING' as TrucoPhase,
      stake: 3,
      log: pushLog(pub.log, 'Aceitaram jogar a Mão de 11 valendo 3 pontos!', 'warning'),
    },
    secretState: secret,
    privateByPlayer: buildPrivateMap(secret.hands),
  };
}

export function applyNextTrucoHand(pub: TrucoPublicState) {
  return dealTrucoHand(
    pub.matchId,
    pub.handNumber + 1,
    pub.variant,
    pub.targetPoints,
    pub.ironHandEnabled,
    pub.teams,
    pub.playerOrder,
    pub.playerTeams,
    pub.scores,
    (pub.handStarterIndex + 1) % pub.playerOrder.length,
    pub.log
  );
}
