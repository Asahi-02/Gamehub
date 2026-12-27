import {
  shuffleItems,
  type ActionLogItem,
  type GameStateSnapshot,
  type HubRoomPlayer,
} from '@hub/game-sdk';

export type SHRole = 'liberal' | 'fascist' | 'hitler';
export type SHPolicy = 'liberal' | 'fascist';
export type SHPower = 'none' | 'investigate' | 'special_election' | 'peek' | 'execution';

export type SHPhase =
  | 'NOMINATE_CHANCELLOR'
  | 'ELECTION_VOTE'
  | 'PRES_DISCARD'
  | 'CHANC_ENACT'
  | 'VETO_DECISION'
  | 'POWER_PEEK'
  | 'POWER_INVESTIGATE'
  | 'POWER_SPECIAL_ELECTION'
  | 'POWER_EXECUTION'
  | 'FINISHED';

export interface SHPublicState {
  matchId: string;
  phase: SHPhase;
  playerOrder: string[];
  executedIds: string[];
  presidentId: string;
  chancellorCandidateId: string | null;
  chancellorId: string | null;
  lastPresidentId: string | null;
  lastChancellorId: string | null;
  returnToPresidentId: string | null;
  liberalPolicies: number;
  fascistPolicies: number;
  electionTracker: number;
  deckCount: number;
  discardCount: number;
  votedIds: string[];
  lastVotes: Record<string, 'JA' | 'NEIN'> | null;
  vetoProposed: boolean;
  winnerFaction: 'liberal' | 'fascist' | null;
  winReason: string | null;
  revealedRoles: Record<string, SHRole> | null;
  boardPowers: SHPower[];
  log: ActionLogItem[];
}

export interface SHPrivateState {
  role: SHRole;
  knownFascists: string[];
  knownHitlerId: string | null;
  presHand: SHPolicy[] | null;
  chancHand: SHPolicy[] | null;
  peekCards: SHPolicy[] | null;
  investigatedResult: { playerId: string; party: 'liberal' | 'fascist' } | null;
}

export interface SHSecretState {
  roles: Record<string, SHRole>;
  deck: SHPolicy[];
  discard: SHPolicy[];
  presHand: SHPolicy[];
  chancHand: SHPolicy[];
  votes: Record<string, 'JA' | 'NEIN'>;
  peekCards: SHPolicy[];
  investigations: Record<string, { playerId: string; party: 'liberal' | 'fascist' }>;
}

const ROLE_COUNTS: Record<number, { liberals: number; fascists: number }> = {
  5: { liberals: 3, fascists: 1 },
  6: { liberals: 4, fascists: 1 },
  7: { liberals: 4, fascists: 2 },
  8: { liberals: 5, fascists: 2 },
  9: { liberals: 5, fascists: 3 },
  10: { liberals: 6, fascists: 3 },
};

export function getFascistBoardPowers(playerCount: number): SHPower[] {
  if (playerCount <= 6) {
    return ['none', 'none', 'peek', 'execution', 'execution', 'none'];
  }
  if (playerCount <= 8) {
    return ['none', 'investigate', 'special_election', 'execution', 'execution', 'none'];
  }
  return ['investigate', 'investigate', 'special_election', 'execution', 'execution', 'none'];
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
  ].slice(0, 26);
}

function createPolicyDeck(): SHPolicy[] {
  const deck: SHPolicy[] = [];
  for (let i = 0; i < 6; i++) deck.push('liberal');
  for (let i = 0; i < 11; i++) deck.push('fascist');
  return shuffleItems(deck);
}

function ensureDeck(secret: SHSecretState, needed: number): SHSecretState {
  if (secret.deck.length >= needed) return secret;
  const reshuffled = shuffleItems([...secret.deck, ...secret.discard]);
  return { ...secret, deck: reshuffled, discard: [] };
}

function aliveIds(pub: SHPublicState): string[] {
  return pub.playerOrder.filter((id) => !pub.executedIds.includes(id));
}

function nextPresidentId(pub: SHPublicState, currentId: string): string {
  const base = pub.returnToPresidentId || currentId;
  const idx = pub.playerOrder.indexOf(base);
  for (let i = 1; i <= pub.playerOrder.length; i++) {
    const cand = pub.playerOrder[(idx + i) % pub.playerOrder.length];
    if (!pub.executedIds.includes(cand)) return cand;
  }
  return base;
}

export function getEligibleChancellorIds(pub: SHPublicState): string[] {
  const alive = aliveIds(pub);
  const restrictPres = alive.length > 5;
  return alive.filter((id) => {
    if (id === pub.presidentId) return false;
    if (id === pub.lastChancellorId) return false;
    if (restrictPres && id === pub.lastPresidentId) return false;
    return true;
  });
}

function buildPrivateMap(pub: SHPublicState, secret: SHSecretState): Record<string, SHPrivateState> {
  const total = pub.playerOrder.length;
  const fascists = pub.playerOrder.filter((id) => secret.roles[id] === 'fascist');
  const hitlerId = pub.playerOrder.find((id) => secret.roles[id] === 'hitler') || null;
  const map: Record<string, SHPrivateState> = {};

  pub.playerOrder.forEach((uid) => {
    const role = secret.roles[uid] || 'liberal';
    const seesTeam = role === 'fascist' || (role === 'hitler' && total <= 6);
    map[uid] = {
      role,
      knownFascists: seesTeam ? fascists.filter((id) => id !== uid) : [],
      knownHitlerId: seesTeam && role === 'fascist' ? hitlerId : null,
      presHand: pub.phase === 'PRES_DISCARD' && pub.presidentId === uid ? secret.presHand : null,
      chancHand:
        (pub.phase === 'CHANC_ENACT' || pub.phase === 'VETO_DECISION') && pub.chancellorId === uid
          ? secret.chancHand
          : null,
      peekCards: pub.phase === 'POWER_PEEK' && pub.presidentId === uid ? secret.peekCards : null,
      investigatedResult: secret.investigations[uid] || null,
    };
  });
  return map;
}

function syncSH(pub: SHPublicState, secret: SHSecretState, logText?: string, tone: ActionLogItem['tone'] = 'info') {
  const nextPub: SHPublicState = {
    ...pub,
    deckCount: secret.deck.length,
    discardCount: secret.discard.length,
    log: logText ? pushLog(pub.log, logText, tone) : pub.log,
  };
  return {
    publicState: nextPub,
    secretState: secret,
    privateByPlayer: buildPrivateMap(nextPub, secret),
  };
}

function finishGame(pub: SHPublicState, secret: SHSecretState, faction: 'liberal' | 'fascist', reason: string) {
  return syncSH(
    {
      ...pub,
      phase: 'FINISHED',
      winnerFaction: faction,
      winReason: reason,
      revealedRoles: { ...secret.roles },
    },
    secret,
    reason,
    'success'
  );
}

export function createSecretHitlerMatch(
  players: HubRoomPlayer[]
): GameStateSnapshot<SHPublicState, SHPrivateState, SHSecretState> {
  const ordered = shuffleItems(players.filter((p) => p.role !== 'spectator').slice(0, 10).map((p) => p.id));
  const count = Math.max(5, Math.min(10, ordered.length));
  const rc = ROLE_COUNTS[count] || ROLE_COUNTS[5];
  const rolePool: SHRole[] = ['hitler'];
  for (let i = 0; i < rc.fascists; i++) rolePool.push('fascist');
  while (rolePool.length < ordered.length) rolePool.push('liberal');
  const shuffledRoles = shuffleItems(rolePool);
  const roles: Record<string, SHRole> = {};
  ordered.forEach((id, i) => { roles[id] = shuffledRoles[i]; });

  const secret: SHSecretState = {
    roles,
    deck: createPolicyDeck(),
    discard: [],
    presHand: [],
    chancHand: [],
    votes: {},
    peekCards: [],
    investigations: {},
  };

  const pub: SHPublicState = {
    matchId: `sh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    phase: 'NOMINATE_CHANCELLOR',
    playerOrder: ordered,
    executedIds: [],
    presidentId: ordered[0],
    chancellorCandidateId: null,
    chancellorId: null,
    lastPresidentId: null,
    lastChancellorId: null,
    returnToPresidentId: null,
    liberalPolicies: 0,
    fascistPolicies: 0,
    electionTracker: 0,
    deckCount: secret.deck.length,
    discardCount: 0,
    votedIds: [],
    lastVotes: null,
    vetoProposed: false,
    winnerFaction: null,
    winReason: null,
    revealedRoles: null,
    boardPowers: getFascistBoardPowers(ordered.length),
    log: [],
  };

  return syncSH(pub, secret, `Secret Hitler iniciado (${ordered.length} jogadores)! O Presidente nomeia o Chanceler.`, 'info');
}

function enactPolicy(
  pub: SHPublicState,
  secret: SHSecretState,
  policy: SHPolicy,
  fromChaos: boolean
) {
  let liberal = pub.liberalPolicies + (policy === 'liberal' ? 1 : 0);
  let fascist = pub.fascistPolicies + (policy === 'fascist' ? 1 : 0);
  const nextPub: SHPublicState = {
    ...pub,
    liberalPolicies: liberal,
    fascistPolicies: fascist,
    electionTracker: 0,
    vetoProposed: false,
  };
  const nextSec: SHSecretState = { ...secret, presHand: [], chancHand: [] };

  if (liberal >= 5) {
    return finishGame(nextPub, nextSec, 'liberal', 'Liberais aprovaram 5 leis e venceram!');
  }
  if (fascist >= 6) {
    return finishGame(nextPub, nextSec, 'fascist', 'Fascistas aprovaram 6 leis e venceram!');
  }

  if (!fromChaos && policy === 'fascist') {
    const power = pub.boardPowers[fascist - 1] || 'none';
    if (power === 'peek') {
      const s = ensureDeck(nextSec, 3);
      return syncSH(
        { ...nextPub, phase: 'POWER_PEEK' },
        { ...s, peekCards: s.deck.slice(0, 3) },
        'Poder Presidencial: o Presidente espia as 3 próximas leis!',
        'warning'
      );
    }
    if (power === 'investigate') {
      return syncSH({ ...nextPub, phase: 'POWER_INVESTIGATE' }, nextSec, 'Poder Presidencial: Investigar Lealdade!', 'warning');
    }
    if (power === 'special_election') {
      return syncSH({ ...nextPub, phase: 'POWER_SPECIAL_ELECTION' }, nextSec, 'Poder Presidencial: Eleição Especial!', 'warning');
    }
    if (power === 'execution') {
      return syncSH({ ...nextPub, phase: 'POWER_EXECUTION' }, nextSec, 'Poder Presidencial: EXECUÇÃO!', 'danger');
    }
  }

  return syncSH(
    {
      ...nextPub,
      phase: 'NOMINATE_CHANCELLOR',
      presidentId: nextPresidentId(nextPub, pub.presidentId),
      returnToPresidentId: null,
      chancellorCandidateId: null,
      chancellorId: null,
    },
    nextSec,
    fromChaos
      ? `Caos! Lei ${policy.toUpperCase()} aprovada diretamente do topo do monte.`
      : `Lei ${policy.toUpperCase()} aprovada!`,
    policy === 'liberal' ? 'success' : 'warning'
  );
}

export function applyNominateChancellor(
  pub: SHPublicState,
  secret: SHSecretState,
  actorId: string,
  targetId: string,
  playersMap: Record<string, HubRoomPlayer>
) {
  if (pub.phase !== 'NOMINATE_CHANCELLOR' || pub.presidentId !== actorId) return syncSH(pub, secret);
  if (!getEligibleChancellorIds(pub).includes(targetId)) return syncSH(pub, secret);
  return syncSH(
    {
      ...pub,
      phase: 'ELECTION_VOTE',
      chancellorCandidateId: targetId,
      votedIds: [],
      lastVotes: null,
    },
    { ...secret, votes: {} },
    `${playersMap[actorId]?.name || 'Presidente'} nomeou ${playersMap[targetId]?.name || 'Chanceler'}. Votem Ja! ou Nein!`,
    'info'
  );
}

export function applyCastSHVote(
  pub: SHPublicState,
  secret: SHSecretState,
  voterId: string,
  vote: 'JA' | 'NEIN',
  playersMap: Record<string, HubRoomPlayer>,
  force = false
) {
  if (pub.phase !== 'ELECTION_VOTE') return syncSH(pub, secret);
  const alive = aliveIds(pub);
  const nextVotes = force ? { ...secret.votes } : { ...secret.votes, [voterId]: vote };
  const votedIds = Array.from(new Set(Object.keys(nextVotes)));
  const allVoted = force || alive.every((id) => votedIds.includes(id));

  if (!allVoted) {
    return syncSH({ ...pub, votedIds }, { ...secret, votes: nextVotes });
  }

  let ja = 0;
  let nein = 0;
  alive.forEach((id) => {
    if (nextVotes[id] === 'JA') ja += 1;
    else nein += 1;
  });

  if (ja > nein && pub.chancellorCandidateId) {
    const chancId = pub.chancellorCandidateId;
    if (pub.fascistPolicies >= 3 && secret.roles[chancId] === 'hitler') {
      return finishGame(
        { ...pub, lastVotes: nextVotes, chancellorId: chancId },
        { ...secret, votes: nextVotes },
        'fascist',
        `Hitler (${playersMap[chancId]?.name}) foi eleito Chanceler com 3+ leis fascistas! Vitória Fascista!`
      );
    }
    const s = ensureDeck({ ...secret, votes: nextVotes }, 3);
    const deck = [...s.deck];
    const presHand = deck.splice(0, 3);
    return syncSH(
      {
        ...pub,
        phase: 'PRES_DISCARD',
        chancellorId: chancId,
        lastPresidentId: pub.presidentId,
        lastChancellorId: chancId,
        electionTracker: 0,
        votedIds,
        lastVotes: nextVotes,
      },
      { ...s, deck, presHand, chancHand: [] },
      `Governo ELEITO (${ja}×${nein})! Presidente analisa 3 leis em segredo.`,
      'success'
    );
  }

  // Election failed
  const nextTracker = pub.electionTracker + 1;
  if (nextTracker >= 3) {
    const s = ensureDeck({ ...secret, votes: nextVotes }, 1);
    const deck = [...s.deck];
    const top = deck.shift()!;
    return enactPolicy(
      { ...pub, lastVotes: nextVotes, lastPresidentId: null, lastChancellorId: null, votedIds },
      { ...s, deck },
      top,
      true
    );
  }

  return syncSH(
    {
      ...pub,
      phase: 'NOMINATE_CHANCELLOR',
      electionTracker: nextTracker,
      presidentId: nextPresidentId(pub, pub.presidentId),
      returnToPresidentId: null,
      chancellorCandidateId: null,
      votedIds,
      lastVotes: nextVotes,
    },
    { ...secret, votes: nextVotes },
    `Governo REJEITADO (${ja}×${nein})! Rastreador de eleições: ${nextTracker}/3.`,
    'warning'
  );
}

export function applyPresDiscard(pub: SHPublicState, secret: SHSecretState, uid: string, discardIdx: number) {
  if (pub.phase !== 'PRES_DISCARD' || pub.presidentId !== uid) return syncSH(pub, secret);
  const hand = [...secret.presHand];
  if (discardIdx < 0 || discardIdx >= hand.length) return syncSH(pub, secret);
  const [discarded] = hand.splice(discardIdx, 1);
  return syncSH(
    { ...pub, phase: 'CHANC_ENACT' },
    { ...secret, presHand: [], chancHand: hand, discard: [...secret.discard, discarded] },
    'O Presidente descartou 1 lei e passou 2 ao Chanceler.',
    'info'
  );
}

export function applyChancEnact(pub: SHPublicState, secret: SHSecretState, uid: string, keepIdx: number) {
  if (pub.phase !== 'CHANC_ENACT' || pub.chancellorId !== uid) return syncSH(pub, secret);
  const hand = [...secret.chancHand];
  if (keepIdx < 0 || keepIdx >= hand.length) return syncSH(pub, secret);
  const [kept] = hand.splice(keepIdx, 1);
  return enactPolicy(pub, { ...secret, discard: [...secret.discard, ...hand] }, kept, false);
}

export function applyProposeVeto(pub: SHPublicState, secret: SHSecretState, uid: string) {
  if (pub.phase !== 'CHANC_ENACT' || pub.chancellorId !== uid || pub.fascistPolicies < 5) {
    return syncSH(pub, secret);
  }
  return syncSH({ ...pub, phase: 'VETO_DECISION', vetoProposed: true }, secret, 'O Chanceler propôs VETO! Aguardando o Presidente.', 'warning');
}

export function applyDecideVeto(pub: SHPublicState, secret: SHSecretState, uid: string, accept: boolean) {
  if (pub.phase !== 'VETO_DECISION' || pub.presidentId !== uid) return syncSH(pub, secret);
  if (!accept) {
    return syncSH({ ...pub, phase: 'CHANC_ENACT', vetoProposed: false }, secret, 'Presidente recusou o Veto! Chanceler deve aprovar 1 lei.');
  }
  const nextTracker = pub.electionTracker + 1;
  const nextSec = { ...secret, discard: [...secret.discard, ...secret.chancHand], chancHand: [] };
  if (nextTracker >= 3) {
    const s = ensureDeck(nextSec, 1);
    const deck = [...s.deck];
    const top = deck.shift()!;
    return enactPolicy({ ...pub, vetoProposed: false }, { ...s, deck }, top, true);
  }
  return syncSH(
    {
      ...pub,
      phase: 'NOMINATE_CHANCELLOR',
      electionTracker: nextTracker,
      presidentId: nextPresidentId(pub, pub.presidentId),
      returnToPresidentId: null,
      chancellorCandidateId: null,
      chancellorId: null,
      vetoProposed: false,
    },
    nextSec,
    `Veto aceito! Rastreador de eleições: ${nextTracker}/3.`,
    'warning'
  );
}

export function applyFinishPeek(pub: SHPublicState, secret: SHSecretState, uid: string) {
  if (pub.phase !== 'POWER_PEEK' || pub.presidentId !== uid) return syncSH(pub, secret);
  return syncSH(
    {
      ...pub,
      phase: 'NOMINATE_CHANCELLOR',
      presidentId: nextPresidentId(pub, pub.presidentId),
      returnToPresidentId: null,
      chancellorCandidateId: null,
      chancellorId: null,
    },
    { ...secret, peekCards: [] },
    'Presidente viu as próximas 3 leis.'
  );
}

export function applyInvestigate(
  pub: SHPublicState,
  secret: SHSecretState,
  uid: string,
  targetId: string,
  playersMap: Record<string, HubRoomPlayer>
) {
  if (pub.phase !== 'POWER_INVESTIGATE' || pub.presidentId !== uid || targetId === uid) return syncSH(pub, secret);
  const party: 'liberal' | 'fascist' = secret.roles[targetId] === 'liberal' ? 'liberal' : 'fascist';
  return syncSH(
    {
      ...pub,
      phase: 'NOMINATE_CHANCELLOR',
      presidentId: nextPresidentId(pub, pub.presidentId),
      returnToPresidentId: null,
      chancellorCandidateId: null,
      chancellorId: null,
    },
    { ...secret, investigations: { ...secret.investigations, [uid]: { playerId: targetId, party } } },
    `Presidente investigou a filiação partidária de ${playersMap[targetId]?.name || 'jogador'}!`,
    'warning'
  );
}

export function applySpecialElection(
  pub: SHPublicState,
  secret: SHSecretState,
  uid: string,
  targetId: string,
  playersMap: Record<string, HubRoomPlayer>
) {
  if (pub.phase !== 'POWER_SPECIAL_ELECTION' || pub.presidentId !== uid || targetId === uid) return syncSH(pub, secret);
  return syncSH(
    {
      ...pub,
      phase: 'NOMINATE_CHANCELLOR',
      returnToPresidentId: pub.returnToPresidentId || pub.presidentId,
      presidentId: targetId,
      chancellorCandidateId: null,
      chancellorId: null,
    },
    secret,
    `Eleição Especial! ${playersMap[targetId]?.name || 'Jogador'} é o próximo Presidente.`,
    'warning'
  );
}

export function applyExecute(
  pub: SHPublicState,
  secret: SHSecretState,
  uid: string,
  targetId: string,
  playersMap: Record<string, HubRoomPlayer>
) {
  if (pub.phase !== 'POWER_EXECUTION' || pub.presidentId !== uid || targetId === uid) return syncSH(pub, secret);
  const nextExecuted = Array.from(new Set([...pub.executedIds, targetId]));
  if (secret.roles[targetId] === 'hitler') {
    return finishGame(
      { ...pub, executedIds: nextExecuted },
      secret,
      'liberal',
      `Hitler (${playersMap[targetId]?.name}) foi EXECUTADO! Vitória dos Liberais!`
    );
  }
  return syncSH(
    {
      ...pub,
      executedIds: nextExecuted,
      phase: 'NOMINATE_CHANCELLOR',
      presidentId: nextPresidentId({ ...pub, executedIds: nextExecuted }, pub.presidentId),
      returnToPresidentId: null,
      chancellorCandidateId: null,
      chancellorId: null,
    },
    secret,
    `${playersMap[targetId]?.name || 'Jogador'} foi executado(a)!`,
    'danger'
  );
}
