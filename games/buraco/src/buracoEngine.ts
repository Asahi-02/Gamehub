import {
  createStandardDeck,
  formatCardShort,
  getRankValue,
  shuffleItems,
  sortPlayingCards,
  type ActionLogItem,
  type GameStateSnapshot,
  type HubRoomPlayer,
  type HubTeam,
  type PlayingCard,
} from '@hub/game-sdk';

export type BuracoVariant = 'aberto' | 'fechado' | 'tranca';
export type BuracoPhase = 'PLAYING' | 'ROUND_RESULT' | 'FINISHED';
export type BuracoTurnStep = 'DRAW' | 'MELD_OR_DISCARD';

export interface BuracoMeld {
  id: string;
  kind: 'sequence' | 'set';
  cards: PlayingCard[];
  isClean: boolean;
  isCanastra: boolean;
}

export interface BuracoPublicState {
  matchId: string;
  round: number;
  variant: BuracoVariant;
  targetPoints: number;
  phase: BuracoPhase;
  turnStep: BuracoTurnStep;
  teams: HubTeam[];
  playerOrder: string[];
  playerTeams: Record<string, string>;
  activePlayerId: string;
  stockCount: number;
  discardPile: PlayingCard[];
  trashLocked: boolean;
  mortosRemaining: number;
  teamTookMorto: Record<string, boolean>;
  meldsByTeam: Record<string, BuracoMeld[]>;
  handCounts: Record<string, number>;
  scores: Record<string, number>;
  lastRoundSummary: string | null;
  lastError: string | null;
  log: ActionLogItem[];
}

export interface BuracoPrivateState {
  hand: PlayingCard[];
}

export interface BuracoSecretState {
  stock: PlayingCard[];
  mortos: PlayingCard[][];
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

export function getBuracoCardPoints(card: PlayingCard): number {
  if (card.rank === '2') return 10;
  if (card.rank === 'A') return 15;
  if (['8', '9', '10', 'J', 'Q', 'K'].includes(card.rank)) return 10;
  return 5;
}

function isBlackThree(card: PlayingCard): boolean {
  return card.rank === '3' && (card.suit === 'spades' || card.suit === 'clubs');
}

function checkSequenceRun(
  cards: PlayingCard[],
  aceHigh: boolean
): { ok: boolean; isClean: boolean; ordered: PlayingCard[] } {
  const nonTwos = cards.filter((c) => c.rank !== '2');
  const twos = cards.filter((c) => c.rank === '2');
  if (nonTwos.length === 0) return { ok: false, isClean: false, ordered: cards };
  const targetSuit = nonTwos[0].suit;
  if (!nonTwos.every((c) => c.suit === targetSuit)) {
    return { ok: false, isClean: false, ordered: cards };
  }

  // Natural 2 of same suit can fill its own rank (value 2)
  const suitTwos = twos.filter((c) => c.suit === targetSuit);
  const wildTwos = twos.filter((c) => c.suit !== targetSuit);
  if (wildTwos.length > 1) return { ok: false, isClean: false, ordered: cards };

  const tryFit = (treatSuitTwoAsNatural: boolean): { ok: boolean; isClean: boolean; ordered: PlayingCard[] } => {
    const locals = treatSuitTwoAsNatural ? [...nonTwos, ...suitTwos] : [...nonTwos];
    const wildPool = treatSuitTwoAsNatural ? [...wildTwos] : [...twos];
    if (wildPool.length > 1) return { ok: false, isClean: false, ordered: cards };

    const vals = locals.map((c) => getRankValue(c.rank, aceHigh));
    if (new Set(vals).size !== vals.length) return { ok: false, isClean: false, ordered: cards };

    const pairs = locals
      .map((c) => ({ c, v: getRankValue(c.rank, aceHigh) }))
      .sort((a, b) => a.v - b.v);

    let gaps = 0;
    for (let i = 1; i < pairs.length; i++) {
      gaps += pairs[i].v - pairs[i - 1].v - 1;
    }
    if (gaps > wildPool.length) return { ok: false, isClean: false, ordered: cards };

    const ordered: PlayingCard[] = [];
    let wUsed = 0;
    for (let i = 0; i < pairs.length; i++) {
      if (i > 0) {
        const diff = pairs[i].v - pairs[i - 1].v - 1;
        for (let g = 0; g < diff; g++) {
          if (wUsed < wildPool.length) ordered.push(wildPool[wUsed++]);
        }
      }
      ordered.push(pairs[i].c);
    }
    while (wUsed < wildPool.length) ordered.push(wildPool[wUsed++]);

    return { ok: true, isClean: wildPool.length === 0, ordered };
  };

  const naturalAttempt = tryFit(true);
  if (naturalAttempt.ok) return naturalAttempt;
  return tryFit(false);
}

export function validateBuracoMeld(
  cards: PlayingCard[],
  variant: BuracoVariant
): { valid: boolean; kind?: 'sequence' | 'set'; isClean?: boolean; isCanastra?: boolean; ordered?: PlayingCard[]; reason?: string } {
  if (cards.length < 3) {
    return { valid: false, reason: 'Um jogo precisa de pelo menos 3 cartas.' };
  }

  // Try sequence (Ace-low then Ace-high)
  const seqLow = checkSequenceRun(cards, false);
  const seqHigh = checkSequenceRun(cards, true);
  if (seqLow.ok || seqHigh.ok) {
    const chosen = seqLow.ok && (!seqHigh.ok || seqLow.isClean) ? seqLow : seqHigh;
    return {
      valid: true,
      kind: 'sequence',
      isClean: chosen.isClean,
      isCanastra: cards.length >= 7,
      ordered: chosen.ordered,
    };
  }

  // Try set (trinca / lavadeira) allowed in aberto and tranca
  if (variant !== 'fechado') {
    const nonTwos = cards.filter((c) => c.rank !== '2');
    const twos = cards.filter((c) => c.rank === '2');
    if (nonTwos.length >= 2 && twos.length <= 1) {
      const rank = nonTwos[0].rank;
      if (nonTwos.every((c) => c.rank === rank)) {
        return {
          valid: true,
          kind: 'set',
          isClean: twos.length === 0,
          isCanastra: cards.length >= 7,
          ordered: [...nonTwos, ...twos],
        };
      }
    }
  }

  return {
    valid: false,
    reason:
      variant === 'fechado'
        ? 'No Buraco Fechado, apenas sequências do mesmo naipe são permitidas (máx. 1 curinga 2).'
        : 'Selecione uma sequência do mesmo naipe ou trinca do mesmo valor (máx. 1 curinga 2).',
  };
}

function buildPrivateMap(hands: Record<string, PlayingCard[]>): Record<string, BuracoPrivateState> {
  const map: Record<string, BuracoPrivateState> = {};
  Object.entries(hands).forEach(([uid, h]) => {
    map[uid] = { hand: sortPlayingCards(h, 'suit', false) };
  });
  return map;
}

function buildHandCounts(hands: Record<string, PlayingCard[]>): Record<string, number> {
  const out: Record<string, number> = {};
  Object.entries(hands).forEach(([uid, h]) => {
    out[uid] = h.length;
  });
  return out;
}

function dealBuracoRound(
  matchId: string,
  round: number,
  variant: BuracoVariant,
  targetPoints: number,
  teams: HubTeam[],
  playerOrder: string[],
  playerTeams: Record<string, string>,
  scores: Record<string, number>,
  prevLog: ActionLogItem[]
): GameStateSnapshot<BuracoPublicState, BuracoPrivateState, BuracoSecretState> {
  const deck = shuffleItems(createStandardDeck({ deckCount: 2, includeJokers: false }));
  const hands: Record<string, PlayingCard[]> = {};
  playerOrder.forEach((uid) => {
    hands[uid] = sortPlayingCards(deck.splice(0, 11), 'suit', false);
  });
  const mortos: PlayingCard[][] = [deck.splice(0, 11), deck.splice(0, 11)];
  const firstDiscard = deck.pop()!;

  const pub: BuracoPublicState = {
    matchId,
    round,
    variant,
    targetPoints,
    phase: 'PLAYING',
    turnStep: 'DRAW',
    teams,
    playerOrder,
    playerTeams,
    activePlayerId: playerOrder[0],
    stockCount: deck.length,
    discardPile: [firstDiscard],
    trashLocked: variant === 'tranca' && isBlackThree(firstDiscard),
    mortosRemaining: mortos.length,
    teamTookMorto: { [teams[0].id]: false, [teams[1].id]: false },
    meldsByTeam: { [teams[0].id]: [], [teams[1].id]: [] },
    handCounts: buildHandCounts(hands),
    scores,
    lastRoundSummary: null,
    lastError: null,
    log: pushLog(
      prevLog,
      `Rodada ${round} (${variant.toUpperCase()}) iniciada! 11 cartas cada + 2 mortos.`,
      'info'
    ),
  };

  return {
    publicState: pub,
    privateByPlayer: buildPrivateMap(hands),
    secretState: { stock: deck, mortos, hands },
  };
}

export function createBuracoMatch(
  players: HubRoomPlayer[],
  teams: HubTeam[],
  houseRules: Record<string, unknown>
): GameStateSnapshot<BuracoPublicState, BuracoPrivateState, BuracoSecretState> {
  const active = players.filter((p) => p.role !== 'spectator').slice(0, 4);
  const variant = (['aberto', 'fechado', 'tranca'].includes(String(houseRules.variant))
    ? String(houseRules.variant)
    : 'aberto') as BuracoVariant;
  const targetPoints = Number(houseRules.targetPoints || 1500);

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

  return dealBuracoRound(
    `brc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    1,
    variant,
    targetPoints,
    [t1, t2],
    playerOrder,
    playerTeams,
    { [t1.id]: 0, [t2.id]: 0 },
    []
  );
}

function finalizeBuracoRound(
  pub: BuracoPublicState,
  secret: BuracoSecretState,
  batidaTeamId: string | null
) {
  const nextScores = { ...pub.scores };
  const parts: string[] = [];

  pub.teams.forEach((team) => {
    const melds = pub.meldsByTeam[team.id] || [];
    let meldPts = 0;
    let canastraBonus = 0;
    melds.forEach((m) => {
      meldPts += m.cards.reduce((s, c) => s + getBuracoCardPoints(c), 0);
      if (m.isCanastra) canastraBonus += m.isClean ? 200 : 100;
    });
    const handPenalty = pub.playerOrder
      .filter((uid) => pub.playerTeams[uid] === team.id)
      .reduce((s, uid) => s + (secret.hands[uid] || []).reduce((hs, c) => hs + getBuracoCardPoints(c), 0), 0);
    const batidaBonus = batidaTeamId === team.id ? 100 : 0;
    const mortoPenalty = pub.teamTookMorto[team.id] ? 0 : 100;
    const totalDelta = meldPts + canastraBonus + batidaBonus - handPenalty - mortoPenalty;
    nextScores[team.id] = (nextScores[team.id] || 0) + totalDelta;
    parts.push(`${team.name}: ${totalDelta >= 0 ? '+' : ''}${totalDelta} pts`);
  });

  const maxScore = Math.max(...Object.values(nextScores));
  const finished = pub.targetPoints <= 1 || maxScore >= pub.targetPoints;
  const summary = `Fim da rodada! ${parts.join(' · ')}`;

  return {
    publicState: {
      ...pub,
      phase: (finished ? 'FINISHED' : 'ROUND_RESULT') as BuracoPhase,
      scores: nextScores,
      lastRoundSummary: summary,
      lastError: null,
      log: pushLog(pub.log, summary, 'success'),
    },
    secretState: secret,
    privateByPlayer: buildPrivateMap(secret.hands),
  };
}

function maybeGiveMorto(
  pub: BuracoPublicState,
  secret: BuracoSecretState,
  uid: string
): { pub: BuracoPublicState; secret: BuracoSecretState; ended: boolean } {
  const hand = secret.hands[uid] || [];
  if (hand.length > 0) return { pub, secret, ended: false };
  const teamId = pub.playerTeams[uid];

  if (!pub.teamTookMorto[teamId] && secret.mortos.length > 0) {
    const mortos = [...secret.mortos];
    const morto = mortos.pop()!;
    const hands = { ...secret.hands, [uid]: sortPlayingCards(morto, 'suit', false) };
    return {
      pub: {
        ...pub,
        mortosRemaining: mortos.length,
        teamTookMorto: { ...pub.teamTookMorto, [teamId]: true },
        handCounts: buildHandCounts(hands),
        log: pushLog(pub.log, `Pegou o Morto! (+11 cartas)`, 'success'),
      },
      secret: { ...secret, mortos, hands },
      ended: false,
    };
  }

  const hasCanastra = (pub.meldsByTeam[teamId] || []).some((m) => m.isCanastra);
  if (hasCanastra) {
    return { pub, secret, ended: true };
  }
  return { pub, secret, ended: false };
}

export function applyBuracoDrawStock(
  pub: BuracoPublicState,
  secret: BuracoSecretState,
  uid: string,
  senderName: string
) {
  if (pub.phase !== 'PLAYING' || pub.activePlayerId !== uid || pub.turnStep !== 'DRAW') {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  const stock = [...secret.stock];
  if (stock.length === 0) {
    return finalizeBuracoRound(pub, secret, null);
  }
  const card = stock.pop()!;
  const hands = { ...secret.hands, [uid]: sortPlayingCards([...(secret.hands[uid] || []), card], 'suit', false) };
  return {
    publicState: {
      ...pub,
      turnStep: 'MELD_OR_DISCARD' as BuracoTurnStep,
      stockCount: stock.length,
      handCounts: buildHandCounts(hands),
      lastError: null,
      log: pushLog(pub.log, `${senderName} comprou 1 carta do monte.`),
    },
    secretState: { ...secret, stock, hands },
    privateByPlayer: buildPrivateMap(hands),
  };
}

export function applyBuracoDrawDiscard(
  pub: BuracoPublicState,
  secret: BuracoSecretState,
  uid: string,
  senderName: string
) {
  if (pub.phase !== 'PLAYING' || pub.activePlayerId !== uid || pub.turnStep !== 'DRAW') {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  if (pub.discardPile.length === 0) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  if (pub.trashLocked) {
    return {
      publicState: { ...pub, lastError: 'Lixo trancado por um 3 preto! Compre do monte.' },
      secretState: secret,
      privateByPlayer: buildPrivateMap(secret.hands),
    };
  }
  const pile = [...pub.discardPile];
  const hands = {
    ...secret.hands,
    [uid]: sortPlayingCards([...(secret.hands[uid] || []), ...pile], 'suit', false),
  };
  return {
    publicState: {
      ...pub,
      turnStep: 'MELD_OR_DISCARD' as BuracoTurnStep,
      discardPile: [],
      trashLocked: false,
      handCounts: buildHandCounts(hands),
      lastError: null,
      log: pushLog(pub.log, `${senderName} comprou o lixo (${pile.length} carta(s))!`, 'warning'),
    },
    secretState: { ...secret, hands },
    privateByPlayer: buildPrivateMap(hands),
  };
}

export function applyBuracoCreateMeld(
  pub: BuracoPublicState,
  secret: BuracoSecretState,
  uid: string,
  cardIds: string[],
  senderName: string
) {
  if (pub.phase !== 'PLAYING' || pub.activePlayerId !== uid || pub.turnStep !== 'MELD_OR_DISCARD') {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  const myHand = [...(secret.hands[uid] || [])];
  const selected = myHand.filter((c) => cardIds.includes(c.id));
  const check = validateBuracoMeld(selected, pub.variant);
  if (!check.valid || !check.kind || !check.ordered) {
    return {
      publicState: { ...pub, lastError: check.reason || 'Jogo inválido.' },
      secretState: secret,
      privateByPlayer: buildPrivateMap(secret.hands),
    };
  }
  const remaining = myHand.filter((c) => !cardIds.includes(c.id));
  const teamId = pub.playerTeams[uid];
  const newMeld: BuracoMeld = {
    id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    kind: check.kind,
    cards: check.ordered,
    isClean: Boolean(check.isClean),
    isCanastra: Boolean(check.isCanastra),
  };
  const nextMelds = {
    ...pub.meldsByTeam,
    [teamId]: [...(pub.meldsByTeam[teamId] || []), newMeld],
  };
  const nextSecret = { ...secret, hands: { ...secret.hands, [uid]: remaining } };
  const nextPub: BuracoPublicState = {
    ...pub,
    meldsByTeam: nextMelds,
    handCounts: buildHandCounts(nextSecret.hands),
    lastError: null,
    log: pushLog(
      pub.log,
      `${senderName} baixou ${check.isCanastra ? (check.isClean ? 'CANASTRA LIMPA!' : 'CANASTRA SUJA!') : `um jogo de ${check.ordered.length} cartas.`}`,
      check.isCanastra ? 'success' : 'info'
    ),
  };
  const mortoRes = maybeGiveMorto(nextPub, nextSecret, uid);
  if (mortoRes.ended) return finalizeBuracoRound(mortoRes.pub, mortoRes.secret, teamId);
  return {
    publicState: mortoRes.pub,
    secretState: mortoRes.secret,
    privateByPlayer: buildPrivateMap(mortoRes.secret.hands),
  };
}

export function applyBuracoExtendMeld(
  pub: BuracoPublicState,
  secret: BuracoSecretState,
  uid: string,
  meldId: string,
  cardIds: string[],
  senderName: string
) {
  if (pub.phase !== 'PLAYING' || pub.activePlayerId !== uid || pub.turnStep !== 'MELD_OR_DISCARD') {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  const teamId = pub.playerTeams[uid];
  const teamMelds = [...(pub.meldsByTeam[teamId] || [])];
  const mIdx = teamMelds.findIndex((m) => m.id === meldId);
  if (mIdx === -1) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  const myHand = [...(secret.hands[uid] || [])];
  const selected = myHand.filter((c) => cardIds.includes(c.id));
  if (selected.length === 0) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  const combined = [...teamMelds[mIdx].cards, ...selected];
  const check = validateBuracoMeld(combined, pub.variant);
  if (!check.valid || !check.ordered) {
    return {
      publicState: { ...pub, lastError: check.reason || 'Não encaixa neste jogo.' },
      secretState: secret,
      privateByPlayer: buildPrivateMap(secret.hands),
    };
  }
  teamMelds[mIdx] = {
    ...teamMelds[mIdx],
    cards: check.ordered,
    isClean: Boolean(check.isClean),
    isCanastra: Boolean(check.isCanastra),
  };
  const remaining = myHand.filter((c) => !cardIds.includes(c.id));
  const nextSecret = { ...secret, hands: { ...secret.hands, [uid]: remaining } };
  const nextPub: BuracoPublicState = {
    ...pub,
    meldsByTeam: { ...pub.meldsByTeam, [teamId]: teamMelds },
    handCounts: buildHandCounts(nextSecret.hands),
    lastError: null,
    log: pushLog(
      pub.log,
      `${senderName} adicionou ${selected.length} carta(s)${check.isCanastra && !pub.meldsByTeam[teamId][mIdx].isCanastra ? ' e FECHOU CANASTRA!' : '.'}`,
      check.isCanastra ? 'success' : 'info'
    ),
  };
  const mortoRes = maybeGiveMorto(nextPub, nextSecret, uid);
  if (mortoRes.ended) return finalizeBuracoRound(mortoRes.pub, mortoRes.secret, teamId);
  return {
    publicState: mortoRes.pub,
    secretState: mortoRes.secret,
    privateByPlayer: buildPrivateMap(mortoRes.secret.hands),
  };
}

export function applyBuracoDiscard(
  pub: BuracoPublicState,
  secret: BuracoSecretState,
  uid: string,
  cardId: string,
  senderName: string
) {
  if (pub.phase !== 'PLAYING' || pub.activePlayerId !== uid || pub.turnStep !== 'MELD_OR_DISCARD') {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  const myHand = [...(secret.hands[uid] || [])];
  const idx = myHand.findIndex((c) => c.id === cardId);
  if (idx === -1) {
    return { publicState: pub, secretState: secret, privateByPlayer: buildPrivateMap(secret.hands) };
  }
  const [discarded] = myHand.splice(idx, 1);
  const nextDiscard = [...pub.discardPile, discarded];
  const locked = pub.variant === 'tranca' && isBlackThree(discarded);
  const nextSecret = { ...secret, hands: { ...secret.hands, [uid]: myHand } };
  const nextIdx = (pub.playerOrder.indexOf(uid) + 1) % pub.playerOrder.length;

  const nextPub: BuracoPublicState = {
    ...pub,
    discardPile: nextDiscard,
    trashLocked: locked,
    turnStep: 'DRAW',
    activePlayerId: pub.playerOrder[nextIdx],
    handCounts: buildHandCounts(nextSecret.hands),
    lastError: null,
    log: pushLog(
      pub.log,
      `${senderName} descartou ${formatCardShort(discarded)}${locked ? ' (TRANCOU O LIXO!)' : '.'}`,
      locked ? 'warning' : 'info'
    ),
  };

  const teamId = pub.playerTeams[uid];
  const mortoRes = maybeGiveMorto(nextPub, nextSecret, uid);
  if (mortoRes.ended) return finalizeBuracoRound(mortoRes.pub, mortoRes.secret, teamId);
  return {
    publicState: mortoRes.pub,
    secretState: mortoRes.secret,
    privateByPlayer: buildPrivateMap(mortoRes.secret.hands),
  };
}

export function applyNextBuracoRound(pub: BuracoPublicState) {
  return dealBuracoRound(
    pub.matchId,
    pub.round + 1,
    pub.variant,
    pub.targetPoints,
    pub.teams,
    pub.playerOrder,
    pub.playerTeams,
    pub.scores,
    pub.log
  );
}
