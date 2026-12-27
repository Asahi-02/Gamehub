import type {
  ActionLogItem,
  GameStateSnapshot,
  HubRoomPlayer,
} from '@hub/game-sdk';

export type CoupRole = 'duke' | 'assassin' | 'captain' | 'ambassador' | 'contessa';

export type CoupActionType =
  | 'income'
  | 'foreign_aid'
  | 'coup'
  | 'tax'
  | 'assassinate'
  | 'steal'
  | 'exchange';

export type CoupPhase =
  | 'CHOOSE_ACTION'
  | 'RESPONSE_WINDOW'
  | 'BLOCK_WINDOW'
  | 'CHOOSE_LOSE_INFLUENCE'
  | 'EXCHANGE_CARDS'
  | 'FINISHED';

export interface CoupRoleMeta {
  id: CoupRole;
  name: string;
  color: string;
  badgeBg: string;
  actionLabel: string;
  blockLabel: string;
}

export const COUP_ROLES: Record<CoupRole, CoupRoleMeta> = {
  duke: {
    id: 'duke',
    name: 'Duque',
    color: '#A855F7',
    badgeBg: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/40',
    actionLabel: 'Taxa (+3 moedas)',
    blockLabel: 'Bloqueia Ajuda Externa',
  },
  assassin: {
    id: 'assassin',
    name: 'Assassino',
    color: '#1F2937',
    badgeBg: 'bg-zinc-800/15 text-zinc-900 dark:text-zinc-100 border-zinc-500/40',
    actionLabel: 'Assassinar (paga 3 moedas)',
    blockLabel: 'Não bloqueia',
  },
  captain: {
    id: 'captain',
    name: 'Capitão',
    color: '#0EA5E9',
    badgeBg: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/40',
    actionLabel: 'Roubar (+2 de um alvo)',
    blockLabel: 'Bloqueia Roubo',
  },
  ambassador: {
    id: 'ambassador',
    name: 'Embaixador',
    color: '#10B981',
    badgeBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40',
    actionLabel: 'Trocar cartas com o baralho',
    blockLabel: 'Bloqueia Roubo',
  },
  contessa: {
    id: 'contessa',
    name: 'Condessa',
    color: '#EC4899',
    badgeBg: 'bg-pink-500/15 text-pink-700 dark:text-pink-300 border-pink-500/40',
    actionLabel: 'Sem ação própria',
    blockLabel: 'Bloqueia Assassinato',
  },
};

export interface CoupActionMeta {
  type: CoupActionType;
  label: string;
  cost: number;
  needsTarget: boolean;
  claimedRole: CoupRole | null;
  blockRoles: CoupRole[];
  shortDesc: string;
}

export const COUP_ACTIONS: Record<CoupActionType, CoupActionMeta> = {
  income: {
    type: 'income',
    label: 'Renda (+1)',
    cost: 0,
    needsTarget: false,
    claimedRole: null,
    blockRoles: [],
    shortDesc: 'Pega 1 moeda. Incontestável.',
  },
  foreign_aid: {
    type: 'foreign_aid',
    label: 'Ajuda Externa (+2)',
    cost: 0,
    needsTarget: false,
    claimedRole: null,
    blockRoles: ['duke'],
    shortDesc: 'Pega 2 moedas. Duque pode bloquear.',
  },
  coup: {
    type: 'coup',
    label: 'Golpe de Estado (-7)',
    cost: 7,
    needsTarget: true,
    claimedRole: null,
    blockRoles: [],
    shortDesc: 'O alvo perde 1 carta. Incontestável.',
  },
  tax: {
    type: 'tax',
    label: 'Taxa (+3 · Duque)',
    cost: 0,
    needsTarget: false,
    claimedRole: 'duke',
    blockRoles: [],
    shortDesc: 'Alega Duque e pega 3 moedas.',
  },
  assassinate: {
    type: 'assassinate',
    label: 'Assassinar (-3 · Assassino)',
    cost: 3,
    needsTarget: true,
    claimedRole: 'assassin',
    blockRoles: ['contessa'],
    shortDesc: 'Alega Assassino; alvo perde 1 carta.',
  },
  steal: {
    type: 'steal',
    label: 'Roubar (+2 · Capitão)',
    cost: 0,
    needsTarget: true,
    claimedRole: 'captain',
    blockRoles: ['captain', 'ambassador'],
    shortDesc: 'Alega Capitão; rouba até 2 moedas.',
  },
  exchange: {
    type: 'exchange',
    label: 'Trocar (Embaixador)',
    cost: 0,
    needsTarget: false,
    claimedRole: 'ambassador',
    blockRoles: [],
    shortDesc: 'Compra 2 cartas e devolve 2.',
  },
};

export interface CoupPlayerPublic {
  id: string;
  coins: number;
  aliveCount: number;
  revealedCards: CoupRole[];
  eliminated: boolean;
}

export interface CoupPendingAction {
  actorId: string;
  type: CoupActionType;
  targetId?: string | null;
  claimedRole?: CoupRole | null;
  paidCoins: number;
}

export interface CoupLoseTask {
  playerId: string;
  reason: string;
  afterResolution: 'NEXT_TURN' | 'EXECUTE_ACTION' | 'CANCEL_ACTION';
}

export interface CoupPublicState {
  matchId: string;
  round: number;
  phase: CoupPhase;
  playerOrder: string[];
  activePlayerId: string;
  players: Record<string, CoupPlayerPublic>;
  deckCount: number;
  pendingAction: CoupPendingAction | null;
  pendingBlock: { blockerId: string; claimedRole: CoupRole } | null;
  passedPlayerIds: string[];
  loseInfluenceTask: CoupLoseTask | null;
  exchangePlayerId: string | null;
  lastEventBanner: string | null;
  challengeWindowSec: number;
  startingCoins: number;
  turnEndsAt: number | null;
  pausedRemainingMs: number | null;
  log: ActionLogItem[];
}

export interface CoupPrivateState {
  cards: CoupRole[];
  exchangePool?: CoupRole[] | null;
}

export interface CoupSecretState {
  deck: CoupRole[];
  hands: Record<string, CoupRole[]>;
  exchangePools?: Record<string, CoupRole[]>;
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
  ].slice(0, 24);
}

function nextWindowDeadline(sec: number, serverOffset: number): number | null {
  if (!sec || sec <= 0) return null;
  return Date.now() + serverOffset + sec * 1000;
}

function getAliveIds(pub: CoupPublicState): string[] {
  return pub.playerOrder.filter((id) => !pub.players[id]?.eliminated);
}

function advanceTurn(
  pub: CoupPublicState,
  secret: CoupSecretState,
  logText?: string,
  tone: ActionLogItem['tone'] = 'info'
): { publicState: CoupPublicState; secretState: CoupSecretState } {
  const alive = getAliveIds(pub);
  const nextLog = logText ? pushLog(pub.log, logText, tone) : pub.log;

  if (alive.length <= 1) {
    return {
      publicState: {
        ...pub,
        phase: 'FINISHED',
        pendingAction: null,
        pendingBlock: null,
        passedPlayerIds: [],
        loseInfluenceTask: null,
        exchangePlayerId: null,
        deckCount: secret.deck.length,
        turnEndsAt: null,
        pausedRemainingMs: null,
        log: pushLog(nextLog, 'Partida encerrada! Temos um sobrevivente no Coup!', 'success'),
      },
      secretState: secret,
    };
  }

  const currIdx = pub.playerOrder.indexOf(pub.activePlayerId);
  let nextId = pub.activePlayerId;
  for (let offset = 1; offset <= pub.playerOrder.length; offset++) {
    const cand = pub.playerOrder[(currIdx + offset) % pub.playerOrder.length];
    if (!pub.players[cand]?.eliminated) {
      nextId = cand;
      break;
    }
  }

  return {
    publicState: {
      ...pub,
      round: pub.round + 1,
      phase: 'CHOOSE_ACTION',
      activePlayerId: nextId,
      pendingAction: null,
      pendingBlock: null,
      passedPlayerIds: [],
      loseInfluenceTask: null,
      exchangePlayerId: null,
      deckCount: secret.deck.length,
      turnEndsAt: null,
      pausedRemainingMs: null,
      log: nextLog,
    },
    secretState: secret,
  };
}

function buildPrivateMap(secret: CoupSecretState): Record<string, CoupPrivateState> {
  const map: Record<string, CoupPrivateState> = {};
  Object.entries(secret.hands).forEach(([uid, cards]) => {
    map[uid] = {
      cards: [...cards],
      exchangePool: secret.exchangePools?.[uid] || null,
    };
  });
  return map;
}

function forceLoseInfluenceOrPick(
  pub: CoupPublicState,
  secret: CoupSecretState,
  playerId: string,
  reason: string,
  afterResolution: CoupLoseTask['afterResolution'],
  playersMap: Record<string, HubRoomPlayer>
): { publicState: CoupPublicState; secretState: CoupSecretState; privateByPlayer?: Record<string, CoupPrivateState> } {
  const hand = secret.hands[playerId] || [];
  if (hand.length <= 0) {
    if (afterResolution === 'EXECUTE_ACTION') {
      return executePendingAction(pub, secret, playersMap);
    }
    return advanceTurn(pub, secret);
  }
  if (hand.length === 1) {
    return applyChooseLoseInfluence(
      {
        ...pub,
        loseInfluenceTask: { playerId, reason, afterResolution },
      },
      secret,
      playerId,
      0,
      playersMap
    );
  }
  return {
    publicState: {
      ...pub,
      phase: 'CHOOSE_LOSE_INFLUENCE',
      loseInfluenceTask: { playerId, reason, afterResolution },
      lastEventBanner: reason,
      turnEndsAt: null,
      pausedRemainingMs: null,
      log: pushLog(pub.log, reason, 'warning'),
    },
    secretState: secret,
  };
}

function executePendingAction(
  pub: CoupPublicState,
  secret: CoupSecretState,
  playersMap: Record<string, HubRoomPlayer>
): { publicState: CoupPublicState; secretState: CoupSecretState; privateByPlayer?: Record<string, CoupPrivateState> } {
  const pending = pub.pendingAction;
  if (!pending) return advanceTurn(pub, secret);

  const actor = pub.players[pending.actorId];
  if (!actor || actor.eliminated) return advanceTurn(pub, secret);

  const actorName = playersMap[pending.actorId]?.name || 'Jogador';
  const targetId = pending.targetId || null;
  const target = targetId ? pub.players[targetId] : null;
  const targetName = targetId ? playersMap[targetId]?.name || 'Alvo' : '';

  const nextPlayers = { ...pub.players };
  let nextSecret = secret;

  switch (pending.type) {
    case 'foreign_aid':
      nextPlayers[pending.actorId] = { ...actor, coins: actor.coins + 2 };
      return advanceTurn(
        { ...pub, players: nextPlayers, lastEventBanner: `${actorName} recebeu +2 moedas (Ajuda Externa).` },
        nextSecret,
        `${actorName} recebeu +2 moedas de Ajuda Externa.`,
        'success'
      );

    case 'tax':
      nextPlayers[pending.actorId] = { ...actor, coins: actor.coins + 3 };
      return advanceTurn(
        { ...pub, players: nextPlayers, lastEventBanner: `${actorName} recebeu +3 moedas (Taxa).` },
        nextSecret,
        `${actorName} cobrou Taxa (+3 moedas).`,
        'success'
      );

    case 'steal': {
      if (!target || target.eliminated) return advanceTurn(pub, nextSecret);
      const stolen = Math.min(2, target.coins);
      nextPlayers[target.id] = { ...target, coins: target.coins - stolen };
      nextPlayers[actor.id] = { ...actor, coins: actor.coins + stolen };
      return advanceTurn(
        { ...pub, players: nextPlayers, lastEventBanner: `${actorName} roubou ${stolen} moeda(s) de ${targetName}.` },
        nextSecret,
        `${actorName} roubou ${stolen} moeda(s) de ${targetName}.`,
        'warning'
      );
    }

    case 'assassinate': {
      if (!target || target.eliminated) return advanceTurn(pub, nextSecret);
      return forceLoseInfluenceOrPick(
        pub,
        nextSecret,
        target.id,
        `${actorName} assassinou ${targetName}! Escolha 1 influência para perder.`,
        'NEXT_TURN',
        playersMap
      );
    }

    case 'exchange': {
      const deckCopy = [...secret.deck];
      const drawn: CoupRole[] = [];
      for (let i = 0; i < 2; i++) {
        const card = deckCopy.pop();
        if (card) drawn.push(card);
      }
      const myHand = secret.hands[actor.id] || [];
      const pool = [...myHand, ...drawn];
      nextSecret = {
        ...secret,
        deck: deckCopy,
        exchangePools: { ...(secret.exchangePools || {}), [actor.id]: pool },
      };
      return {
        publicState: {
          ...pub,
          phase: 'EXCHANGE_CARDS',
          exchangePlayerId: actor.id,
          deckCount: deckCopy.length,
          lastEventBanner: `${actorName} está trocando cartas com o baralho.`,
          turnEndsAt: null,
          log: pushLog(pub.log, `${actorName} abriu a troca do Embaixador.`, 'info'),
        },
        secretState: nextSecret,
        privateByPlayer: buildPrivateMap(nextSecret),
      };
    }

    default:
      return advanceTurn(pub, nextSecret);
  }
}

export function createCoupMatch(
  players: HubRoomPlayer[],
  houseRules: Record<string, unknown>,
  serverOffset: number
): GameStateSnapshot<CoupPublicState, CoupPrivateState, CoupSecretState> {
  const ordered = shuffle(players.filter((p) => p.role !== 'spectator').map((p) => p.id));
  const copiesPerRole = ordered.length >= 7 ? 4 : 3;
  const deckRoles: CoupRole[] = [];
  (['duke', 'assassin', 'captain', 'ambassador', 'contessa'] as CoupRole[]).forEach((r) => {
    for (let i = 0; i < copiesPerRole; i++) deckRoles.push(r);
  });
  const deck = shuffle(deckRoles);
  const startingCoins = Math.max(2, Math.min(4, Number(houseRules.startingCoins || 2)));
  const challengeWindowSec = Math.max(6, Math.min(30, Number(houseRules.challengeWindowSec || 12)));

  const hands: Record<string, CoupRole[]> = {};
  const pubPlayers: Record<string, CoupPlayerPublic> = {};
  ordered.forEach((uid) => {
    const c1 = deck.pop()!;
    const c2 = deck.pop()!;
    hands[uid] = [c1, c2];
    pubPlayers[uid] = {
      id: uid,
      coins: startingCoins,
      aliveCount: 2,
      revealedCards: [],
      eliminated: false,
    };
  });

  const secretState: CoupSecretState = { deck, hands, exchangePools: {} };
  const publicState: CoupPublicState = {
    matchId: `coup_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    round: 1,
    phase: 'CHOOSE_ACTION',
    playerOrder: ordered,
    activePlayerId: ordered[0],
    players: pubPlayers,
    deckCount: deck.length,
    pendingAction: null,
    pendingBlock: null,
    passedPlayerIds: [],
    loseInfluenceTask: null,
    exchangePlayerId: null,
    lastEventBanner: null,
    challengeWindowSec,
    startingCoins,
    turnEndsAt: null,
    pausedRemainingMs: null,
    log: pushLog([], `Coup iniciado! Cada jogador recebeu 2 influências e ${startingCoins} moedas.`, 'info'),
  };

  return {
    publicState,
    privateByPlayer: buildPrivateMap(secretState),
    secretState,
  };
}

export function applyDeclareAction(
  pub: CoupPublicState,
  secret: CoupSecretState,
  actorId: string,
  actionType: CoupActionType,
  targetId: string | null,
  playersMap: Record<string, HubRoomPlayer>,
  serverOffset: number
): { publicState: CoupPublicState; secretState: CoupSecretState; privateByPlayer?: Record<string, CoupPrivateState> } {
  if (pub.phase !== 'CHOOSE_ACTION' || pub.activePlayerId !== actorId) {
    return { publicState: pub, secretState: secret };
  }
  const actor = pub.players[actorId];
  const meta = COUP_ACTIONS[actionType];
  if (!actor || actor.eliminated || !meta) return { publicState: pub, secretState: secret };

  // Mandatory coup at 10+ coins
  if (actor.coins >= 10 && actionType !== 'coup') {
    return { publicState: pub, secretState: secret };
  }
  if (actor.coins < meta.cost) return { publicState: pub, secretState: secret };
  if (meta.needsTarget && (!targetId || targetId === actorId || pub.players[targetId]?.eliminated)) {
    return { publicState: pub, secretState: secret };
  }

  const actorName = playersMap[actorId]?.name || 'Jogador';
  const targetName = targetId ? playersMap[targetId]?.name || 'Alvo' : '';
  const nextPlayers = {
    ...pub.players,
    [actorId]: { ...actor, coins: actor.coins - meta.cost },
  };

  if (actionType === 'income') {
    nextPlayers[actorId] = { ...nextPlayers[actorId], coins: nextPlayers[actorId].coins + 1 };
    return advanceTurn(
      { ...pub, players: nextPlayers, lastEventBanner: `${actorName} pegou +1 moeda (Renda).` },
      secret,
      `${actorName} escolheu Renda (+1 moeda).`,
      'info'
    );
  }

  if (actionType === 'coup' && targetId) {
    return forceLoseInfluenceOrPick(
      { ...pub, players: nextPlayers },
      secret,
      targetId,
      `${actorName} aplicou Golpe de Estado em ${targetName}!`,
      'NEXT_TURN',
      playersMap
    );
  }

  const claimLabel = meta.claimedRole ? ` (alega ${COUP_ROLES[meta.claimedRole].name})` : '';
  const targetLabel = targetName ? ` contra ${targetName}` : '';

  return {
    publicState: {
      ...pub,
      players: nextPlayers,
      phase: 'RESPONSE_WINDOW',
      pendingAction: {
        actorId,
        type: actionType,
        targetId,
        claimedRole: meta.claimedRole,
        paidCoins: meta.cost,
      },
      pendingBlock: null,
      passedPlayerIds: [actorId],
      lastEventBanner: `${actorName}: ${meta.label}${targetLabel}${claimLabel}`,
      turnEndsAt: nextWindowDeadline(pub.challengeWindowSec, serverOffset),
      pausedRemainingMs: null,
      log: pushLog(pub.log, `${actorName} declarou ${meta.label}${targetLabel}${claimLabel}.`, 'info'),
    },
    secretState: secret,
  };
}

export function applyPassResponse(
  pub: CoupPublicState,
  secret: CoupSecretState,
  playerId: string,
  playersMap: Record<string, HubRoomPlayer>,
  forceResolve = false
): { publicState: CoupPublicState; secretState: CoupSecretState; privateByPlayer?: Record<string, CoupPrivateState> } {
  if (pub.phase !== 'RESPONSE_WINDOW' && pub.phase !== 'BLOCK_WINDOW') {
    return { publicState: pub, secretState: secret };
  }
  const aliveIds = getAliveIds(pub);
  const nextPassed = Array.from(new Set([...pub.passedPlayerIds, playerId]));
  const allPassed = forceResolve || aliveIds.every((id) => nextPassed.includes(id));

  if (!allPassed) {
    return {
      publicState: { ...pub, passedPlayerIds: nextPassed },
      secretState: secret,
    };
  }

  if (pub.phase === 'BLOCK_WINDOW') {
    const bName = pub.pendingBlock ? playersMap[pub.pendingBlock.blockerId]?.name || 'Alguém' : 'Alguém';
    return advanceTurn(
      { ...pub, lastEventBanner: `Bloqueio de ${bName} aceito! Ação cancelada.` },
      secret,
      `Ninguém contestou o bloqueio de ${bName}. Ação cancelada!`,
      'info'
    );
  }

  return executePendingAction(pub, secret, playersMap);
}

export function applyDeclareBlock(
  pub: CoupPublicState,
  secret: CoupSecretState,
  blockerId: string,
  claimedRole: CoupRole,
  playersMap: Record<string, HubRoomPlayer>,
  serverOffset: number
): CoupPublicState {
  if (pub.phase !== 'RESPONSE_WINDOW' || !pub.pendingAction) return pub;
  const meta = COUP_ACTIONS[pub.pendingAction.type];
  if (!meta.blockRoles.includes(claimedRole)) return pub;
  if (blockerId === pub.pendingAction.actorId || pub.players[blockerId]?.eliminated) return pub;
  if (
    (pub.pendingAction.type === 'assassinate' || pub.pendingAction.type === 'steal') &&
    pub.pendingAction.targetId !== blockerId
  ) {
    return pub;
  }

  const blockerName = playersMap[blockerId]?.name || 'Jogador';
  return {
    ...pub,
    phase: 'BLOCK_WINDOW',
    pendingBlock: { blockerId, claimedRole },
    passedPlayerIds: [blockerId],
    lastEventBanner: `${blockerName} bloqueou alegando ${COUP_ROLES[claimedRole].name}!`,
    turnEndsAt: nextWindowDeadline(pub.challengeWindowSec, serverOffset),
    pausedRemainingMs: null,
    log: pushLog(
      pub.log,
      `${blockerName} bloqueou ${meta.label} alegando ${COUP_ROLES[claimedRole].name}!`,
      'warning'
    ),
  };
}

export function applyChallenge(
  pub: CoupPublicState,
  secret: CoupSecretState,
  challengerId: string,
  playersMap: Record<string, HubRoomPlayer>
): { publicState: CoupPublicState; secretState: CoupSecretState; privateByPlayer?: Record<string, CoupPrivateState> } {
  if (pub.phase !== 'RESPONSE_WINDOW' && pub.phase !== 'BLOCK_WINDOW') {
    return { publicState: pub, secretState: secret };
  }
  if (pub.players[challengerId]?.eliminated) return { publicState: pub, secretState: secret };

  const isBlockChallenge = pub.phase === 'BLOCK_WINDOW';
  const accusedId = isBlockChallenge ? pub.pendingBlock?.blockerId : pub.pendingAction?.actorId;
  const claimedRole = isBlockChallenge ? pub.pendingBlock?.claimedRole : pub.pendingAction?.claimedRole;

  if (!accusedId || !claimedRole || accusedId === challengerId) {
    return { publicState: pub, secretState: secret };
  }

  const challengerName = playersMap[challengerId]?.name || 'Jogador';
  const accusedName = playersMap[accusedId]?.name || 'Jogador';
  const accusedHand = [...(secret.hands[accusedId] || [])];
  const proofIdx = accusedHand.indexOf(claimedRole);

  if (proofIdx !== -1) {
    // Accused PROVED the card! Swap it back into deck and draw a replacement
    const deckCopy = shuffle([...secret.deck, accusedHand[proofIdx]]);
    const replacement = deckCopy.pop()!;
    accusedHand[proofIdx] = replacement;
    const nextSecret: CoupSecretState = {
      ...secret,
      deck: deckCopy,
      hands: { ...secret.hands, [accusedId]: accusedHand },
    };
    const res = forceLoseInfluenceOrPick(
      { ...pub, deckCount: deckCopy.length },
      nextSecret,
      challengerId,
      `${accusedName} PROVOU ter ${COUP_ROLES[claimedRole].name}! ${challengerName} perde 1 influência.`,
      isBlockChallenge ? 'CANCEL_ACTION' : 'EXECUTE_ACTION',
      playersMap
    );
    return {
      ...res,
      privateByPlayer: buildPrivateMap(res.secretState),
    };
  }

  // Accused was BLUFFING!
  return forceLoseInfluenceOrPick(
    pub,
    secret,
    accusedId,
    `${challengerName} pegou o blefe de ${accusedName} (não tinha ${COUP_ROLES[claimedRole].name})!`,
    isBlockChallenge ? 'EXECUTE_ACTION' : 'CANCEL_ACTION',
    playersMap
  );
}

export function applyChooseLoseInfluence(
  pub: CoupPublicState,
  secret: CoupSecretState,
  playerId: string,
  cardIndex: number,
  playersMap: Record<string, HubRoomPlayer>
): { publicState: CoupPublicState; secretState: CoupSecretState; privateByPlayer?: Record<string, CoupPrivateState> } {
  const task = pub.loseInfluenceTask;
  if (!task || task.playerId !== playerId) return { publicState: pub, secretState: secret };
  const hand = [...(secret.hands[playerId] || [])];
  const idx = Math.max(0, Math.min(hand.length - 1, cardIndex));
  const lostCard = hand.splice(idx, 1)[0];
  if (!lostCard) return { publicState: pub, secretState: secret };

  const playerPub = pub.players[playerId];
  const nextPlayers = {
    ...pub.players,
    [playerId]: {
      ...playerPub,
      aliveCount: hand.length,
      revealedCards: [...(playerPub.revealedCards || []), lostCard],
      eliminated: hand.length <= 0,
    },
  };
  const nextSecret: CoupSecretState = {
    ...secret,
    hands: { ...secret.hands, [playerId]: hand },
  };
  const pName = playersMap[playerId]?.name || 'Jogador';
  const nextPubBase: CoupPublicState = {
    ...pub,
    players: nextPlayers,
    loseInfluenceTask: null,
    log: pushLog(
      pub.log,
      `${pName} perdeu ${COUP_ROLES[lostCard].name}${hand.length <= 0 ? ' e foi eliminado(a)!' : '.'}`,
      'warning'
    ),
  };

  if (getAliveIds(nextPubBase).length <= 1) {
    const fin = advanceTurn(nextPubBase, nextSecret);
    return { ...fin, privateByPlayer: buildPrivateMap(fin.secretState) };
  }

  if (task.afterResolution === 'EXECUTE_ACTION') {
    const ex = executePendingAction(nextPubBase, nextSecret, playersMap);
    return { ...ex, privateByPlayer: buildPrivateMap(ex.secretState) };
  }

  const adv = advanceTurn(nextPubBase, nextSecret);
  return { ...adv, privateByPlayer: buildPrivateMap(adv.secretState) };
}

export function applyFinishExchange(
  pub: CoupPublicState,
  secret: CoupSecretState,
  playerId: string,
  keptIndices: number[],
  playersMap: Record<string, HubRoomPlayer>
): { publicState: CoupPublicState; secretState: CoupSecretState; privateByPlayer?: Record<string, CoupPrivateState> } {
  if (pub.phase !== 'EXCHANGE_CARDS' || pub.exchangePlayerId !== playerId) {
    return { publicState: pub, secretState: secret };
  }
  const pool = secret.exchangePools?.[playerId] || [];
  const need = pub.players[playerId]?.aliveCount || 2;
  const uniqueIdx = Array.from(new Set(keptIndices)).filter((i) => i >= 0 && i < pool.length);
  if (uniqueIdx.length !== need) return { publicState: pub, secretState: secret };

  const kept: CoupRole[] = uniqueIdx.map((i) => pool[i]);
  const returned: CoupRole[] = pool.filter((_, i) => !uniqueIdx.includes(i));
  const nextDeck = shuffle([...secret.deck, ...returned]);
  const nextPools = { ...(secret.exchangePools || {}) };
  delete nextPools[playerId];

  const nextSecret: CoupSecretState = {
    ...secret,
    deck: nextDeck,
    hands: { ...secret.hands, [playerId]: kept },
    exchangePools: nextPools,
  };
  const pName = playersMap[playerId]?.name || 'Jogador';
  const adv = advanceTurn(
    { ...pub, deckCount: nextDeck.length },
    nextSecret,
    `${pName} concluiu a troca de cartas do Embaixador.`,
    'info'
  );
  return { ...adv, privateByPlayer: buildPrivateMap(adv.secretState) };
}
