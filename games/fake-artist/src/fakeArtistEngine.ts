import {
  resolveActiveDeckItems,
  type ActionLogItem,
  type CustomDeckPack,
  type GameStateSnapshot,
  type HubRoomPlayer,
} from '@hub/game-sdk';
import defaultDeckRaw from './decks/default-ptbr.json';

export interface FakeArtistItem {
  id: string;
  theme: string;
  word: string;
  tags: string[];
  rating?: 'leve' | '18+';
}

export interface FakeArtistStroke {
  id: string;
  playerId: string;
  color: string;
  round: number;
  points: [number, number][];
}

export type FakeArtistPhase =
  | 'DRAWING'
  | 'VOTING'
  | 'FAKE_GUESS'
  | 'ROUND_RESULT'
  | 'FINISHED';

export interface FakeArtistRoundOutcome {
  fakeWon: boolean;
  reason: string;
  pointsAwarded: Record<string, number>;
}

export interface FakeArtistPublicState {
  matchId: string;
  matchRound: number;
  totalMatchRounds: number;
  drawingRound: number;
  maxDrawingRounds: number;
  phase: FakeArtistPhase;
  theme: string;
  playerOrder: string[];
  playerColors: Record<string, string>;
  activeDrawerIndex: number;
  strokes: FakeArtistStroke[];
  votedPlayerIds: string[];
  votesRevealed: Record<string, string> | null;
  accusedPlayerId: string | null;
  fakeArtistIdRevealed: string | null;
  secretWordRevealed: string | null;
  fakeGuessText: string | null;
  roundOutcome: FakeArtistRoundOutcome | null;
  scores: Record<string, number>;
  fakeGetsSecondChance: boolean;
  turnSeconds: number;
  turnEndsAt: number | null;
  pausedRemainingMs: number | null;
  log: ActionLogItem[];
}

export interface FakeArtistPrivateState {
  isFake: boolean;
  theme: string;
  secretWord: string | null;
}

export interface FakeArtistSecretState {
  fakeArtistId: string;
  secretWord: string;
  votes: Record<string, string>;
  usedWordIds: string[];
}

export const FAKE_ARTIST_COLORS = [
  '#EF4444', // vermelho
  '#3B82F6', // azul
  '#10B981', // esmeralda
  '#F59E0B', // âmbar
  '#8B5CF6', // roxo
  '#EC4899', // rosa
  '#06B6D4', // ciano
  '#F97316', // laranja
  '#84CC16', // lima
  '#6366F1', // índigo
];

export const BUILTIN_FAKE_ARTIST_PACK =
  defaultDeckRaw as unknown as CustomDeckPack<FakeArtistItem>;

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function normalizeText(s: string): string {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pushLog(
  list: ActionLogItem[],
  text: string,
  tone: ActionLogItem['tone'] = 'info'
): ActionLogItem[] {
  const entry: ActionLogItem = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    text,
    tone,
    timestamp: Date.now(),
  };
  return [entry, ...(list || [])].slice(0, 20);
}

function nextTurnDeadline(turnSeconds: number, serverOffset: number): number | null {
  if (!turnSeconds || turnSeconds <= 0) return null;
  return Date.now() + serverOffset + turnSeconds * 1000;
}

function pickWordPool(houseRules: Record<string, unknown>, usedIds: string[]): FakeArtistItem[] {
  const deckMode = String(houseRules.deckMode || 'all') as 'all' | 'builtin' | 'custom';
  const thematicTag = String(houseRules.thematicTag || 'todos');
  const merged = resolveActiveDeckItems<FakeArtistItem>('fake-artist', [BUILTIN_FAKE_ARTIST_PACK], {
    deckMode,
    thematicTag,
  });
  const base = merged.length > 0 ? merged : BUILTIN_FAKE_ARTIST_PACK.items;
  const fresh = base.filter((it) => !usedIds.includes(it.id));
  return shuffle(fresh.length > 0 ? fresh : base);
}

function buildRoundSnapshot(
  matchId: string,
  matchRound: number,
  playerOrder: string[],
  playerColors: Record<string, string>,
  scores: Record<string, number>,
  houseRules: Record<string, unknown>,
  usedWordIds: string[],
  serverOffset: number,
  prevLog: ActionLogItem[]
): GameStateSnapshot<FakeArtistPublicState, FakeArtistPrivateState, FakeArtistSecretState> {
  const totalMatchRounds = Number(houseRules.matchRounds || 3);
  const maxDrawingRounds = Number(houseRules.drawingRounds || 2);
  const fakeGetsSecondChance =
    houseRules.fakeGetsSecondChance === undefined ? true : Boolean(houseRules.fakeGetsSecondChance);
  const turnSeconds = Number(houseRules.turnSeconds || 0);

  const pool = pickWordPool(houseRules, usedWordIds);
  const chosen = pool[0];
  const rotatedOrder =
    matchRound === 1
      ? playerOrder
      : [...playerOrder.slice(1), playerOrder[0]];
  const fakeArtistId =
    rotatedOrder[Math.floor(Math.random() * rotatedOrder.length)] || rotatedOrder[0];

  const privateByPlayer: Record<string, FakeArtistPrivateState> = {};
  rotatedOrder.forEach((uid) => {
    const isFake = uid === fakeArtistId;
    privateByPlayer[uid] = {
      isFake,
      theme: chosen.theme,
      secretWord: isFake ? null : chosen.word,
    };
  });

  const publicState: FakeArtistPublicState = {
    matchId,
    matchRound,
    totalMatchRounds,
    drawingRound: 1,
    maxDrawingRounds,
    phase: 'DRAWING',
    theme: chosen.theme,
    playerOrder: rotatedOrder,
    playerColors,
    activeDrawerIndex: 0,
    strokes: [],
    votedPlayerIds: [],
    votesRevealed: null,
    accusedPlayerId: null,
    fakeArtistIdRevealed: null,
    secretWordRevealed: null,
    fakeGuessText: null,
    roundOutcome: null,
    scores,
    fakeGetsSecondChance,
    turnSeconds,
    turnEndsAt: nextTurnDeadline(turnSeconds, serverOffset),
    pausedRemainingMs: null,
    log: pushLog(
      prevLog,
      `Rodada ${matchRound}: tema "${chosen.theme}". Cada artista faz 1 traço por volta!`,
      'info'
    ),
  };

  return {
    publicState,
    privateByPlayer,
    secretState: {
      fakeArtistId,
      secretWord: chosen.word,
      votes: {},
      usedWordIds: [...usedWordIds, chosen.id],
    },
  };
}

export function createFakeArtistMatch(
  players: HubRoomPlayer[],
  houseRules: Record<string, unknown>,
  serverOffset: number
): GameStateSnapshot<FakeArtistPublicState, FakeArtistPrivateState, FakeArtistSecretState> {
  const ordered = shuffle(players.filter((p) => p.role !== 'spectator').map((p) => p.id));
  const playerColors: Record<string, string> = {};
  const scores: Record<string, number> = {};
  ordered.forEach((uid, idx) => {
    playerColors[uid] = FAKE_ARTIST_COLORS[idx % FAKE_ARTIST_COLORS.length];
    scores[uid] = 0;
  });

  return buildRoundSnapshot(
    `fa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    1,
    ordered,
    playerColors,
    scores,
    houseRules,
    [],
    serverOffset,
    []
  );
}

export function resampleStrokePoints(points: [number, number][], maxPoints = 90): [number, number][] {
  if (points.length <= maxPoints) return points;
  const out: [number, number][] = [];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i++) {
    const idx = Math.round(i * step);
    const p = points[Math.min(points.length - 1, idx)];
    out.push([Number(p[0].toFixed(3)), Number(p[1].toFixed(3))]);
  }
  return out;
}

export function applySubmitStroke(
  pub: FakeArtistPublicState,
  playerId: string,
  rawPoints: [number, number][],
  senderName: string,
  serverOffset: number
): FakeArtistPublicState {
  if (pub.phase !== 'DRAWING') return pub;
  const activeId = pub.playerOrder[pub.activeDrawerIndex];
  if (activeId !== playerId) return pub;
  const cleanPoints = resampleStrokePoints(
    rawPoints
      .filter((p) => Array.isArray(p) && p.length === 2)
      .map(([x, y]) => [
        Number(Math.max(0, Math.min(1, x)).toFixed(3)),
        Number(Math.max(0, Math.min(1, y)).toFixed(3)),
      ])
  );
  if (cleanPoints.length < 2) return pub;

  const stroke: FakeArtistStroke = {
    id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    playerId,
    color: pub.playerColors[playerId] || '#7C3AED',
    round: pub.drawingRound,
    points: cleanPoints,
  };

  let nextIdx = pub.activeDrawerIndex + 1;
  let nextDrawingRound = pub.drawingRound;
  let nextPhase: FakeArtistPhase = 'DRAWING';
  let log = pushLog(
    pub.log,
    `${senderName} fez o traço da volta ${pub.drawingRound}.`,
    'info'
  );

  if (nextIdx >= pub.playerOrder.length) {
    if (pub.drawingRound >= pub.maxDrawingRounds) {
      nextPhase = 'VOTING';
      nextIdx = 0;
      log = pushLog(log, 'Desenho concluído! Hora de votar no Artista Falso.', 'warning');
    } else {
      nextDrawingRound = pub.drawingRound + 1;
      nextIdx = 0;
      log = pushLog(log, `Iniciando volta de desenho ${nextDrawingRound}/${pub.maxDrawingRounds}!`, 'info');
    }
  }

  return {
    ...pub,
    strokes: [...(pub.strokes || []), stroke],
    activeDrawerIndex: nextIdx,
    drawingRound: nextDrawingRound,
    phase: nextPhase,
    turnEndsAt: nextTurnDeadline(pub.turnSeconds, serverOffset),
    pausedRemainingMs: null,
    log,
  };
}

export function resolveFakeArtistVoting(
  pub: FakeArtistPublicState,
  secret: FakeArtistSecretState,
  playersMap: Record<string, HubRoomPlayer>,
  serverOffset: number
): FakeArtistPublicState {
  const tally: Record<string, number> = {};
  Object.values(secret.votes || {}).forEach((targetId) => {
    tally[targetId] = (tally[targetId] || 0) + 1;
  });

  let maxVotes = 0;
  Object.values(tally).forEach((c) => {
    if (c > maxVotes) maxVotes = c;
  });

  const topTargets = Object.entries(tally)
    .filter(([, c]) => c === maxVotes && c > 0)
    .map(([id]) => id);

  const fakeCaught = topTargets.includes(secret.fakeArtistId);
  const accusedId = fakeCaught
    ? secret.fakeArtistId
    : topTargets[0] || null;
  const fakeName = playersMap[secret.fakeArtistId]?.name || 'Artista Falso';

  if (fakeCaught && pub.fakeGetsSecondChance) {
    return {
      ...pub,
      phase: 'FAKE_GUESS',
      votesRevealed: { ...(secret.votes || {}) },
      accusedPlayerId: accusedId,
      fakeArtistIdRevealed: secret.fakeArtistId,
      turnEndsAt: nextTurnDeadline(Math.max(pub.turnSeconds, 30), serverOffset),
      pausedRemainingMs: null,
      log: pushLog(
        pub.log,
        `${fakeName} foi descoberto! Última chance: adivinhar a palavra secreta.`,
        'warning'
      ),
    };
  }

  const nextScores = { ...pub.scores };
  const awarded: Record<string, number> = {};

  if (fakeCaught) {
    pub.playerOrder.forEach((id) => {
      if (id !== secret.fakeArtistId) {
        nextScores[id] = (nextScores[id] || 0) + 1;
        awarded[id] = 1;
      }
    });
  } else {
    nextScores[secret.fakeArtistId] = (nextScores[secret.fakeArtistId] || 0) + 2;
    awarded[secret.fakeArtistId] = 2;
  }

  const reason = fakeCaught
    ? `O grupo desmascarou ${fakeName}! (+1 pt para os Artistas)`
    : `${fakeName} enganou o grupo e escapou! (+2 pts para o Artista Falso)`;

  return {
    ...pub,
    phase: 'ROUND_RESULT',
    votesRevealed: { ...(secret.votes || {}) },
    accusedPlayerId: accusedId,
    fakeArtistIdRevealed: secret.fakeArtistId,
    secretWordRevealed: secret.secretWord,
    scores: nextScores,
    roundOutcome: {
      fakeWon: !fakeCaught,
      reason,
      pointsAwarded: awarded,
    },
    turnEndsAt: null,
    pausedRemainingMs: null,
    log: pushLog(pub.log, reason, fakeCaught ? 'success' : 'warning'),
  };
}

export function applyCastVote(
  pub: FakeArtistPublicState,
  secret: FakeArtistSecretState,
  voterId: string,
  targetId: string,
  playersMap: Record<string, HubRoomPlayer>,
  serverOffset: number
): { publicState: FakeArtistPublicState; secretState: FakeArtistSecretState } {
  if (pub.phase !== 'VOTING') return { publicState: pub, secretState: secret };
  if (!pub.playerOrder.includes(voterId) || !pub.playerOrder.includes(targetId)) {
    return { publicState: pub, secretState: secret };
  }
  const nextVotes = { ...(secret.votes || {}), [voterId]: targetId };
  const votedIds = Array.from(new Set([...(pub.votedPlayerIds || []), voterId]));
  const nextSecret: FakeArtistSecretState = { ...secret, votes: nextVotes };
  let nextPub: FakeArtistPublicState = {
    ...pub,
    votedPlayerIds: votedIds,
  };

  if (votedIds.length >= pub.playerOrder.length) {
    nextPub = resolveFakeArtistVoting(nextPub, nextSecret, playersMap, serverOffset);
  }
  return { publicState: nextPub, secretState: nextSecret };
}

export function applyFakeArtistGuess(
  pub: FakeArtistPublicState,
  secret: FakeArtistSecretState,
  guessText: string,
  playersMap: Record<string, HubRoomPlayer>,
  forceAccept = false
): FakeArtistPublicState {
  if (pub.phase !== 'FAKE_GUESS' && !forceAccept) return pub;
  const fakeName = playersMap[secret.fakeArtistId]?.name || 'Artista Falso';
  const cleanGuess = normalizeText(guessText);
  const cleanTarget = normalizeText(secret.secretWord);
  const matched =
    forceAccept ||
    (cleanGuess.length > 0 &&
      (cleanGuess === cleanTarget ||
        (cleanTarget.length >= 4 && cleanGuess.includes(cleanTarget)) ||
        (cleanGuess.length >= 4 && cleanTarget.includes(cleanGuess))));

  const nextScores = { ...pub.scores };
  const awarded: Record<string, number> = {};

  if (forceAccept && pub.roundOutcome && !pub.roundOutcome.fakeWon) {
    // Undo previous +1 awarded to artists and award +2 to fake
    Object.entries(pub.roundOutcome.pointsAwarded || {}).forEach(([id, pts]) => {
      nextScores[id] = Math.max(0, (nextScores[id] || 0) - pts);
    });
    nextScores[secret.fakeArtistId] = (nextScores[secret.fakeArtistId] || 0) + 2;
    awarded[secret.fakeArtistId] = 2;
  } else if (matched) {
    nextScores[secret.fakeArtistId] = (nextScores[secret.fakeArtistId] || 0) + 2;
    awarded[secret.fakeArtistId] = 2;
  } else {
    pub.playerOrder.forEach((id) => {
      if (id !== secret.fakeArtistId) {
        nextScores[id] = (nextScores[id] || 0) + 1;
        awarded[id] = 1;
      }
    });
  }

  const reason = matched
    ? `${fakeName} acertou a palavra "${secret.secretWord}" e roubou a rodada! (+2 pts)`
    : `${fakeName} chutou "${guessText || '—'}" e errou "${secret.secretWord}". (+1 pt para os Artistas)`;

  return {
    ...pub,
    phase: 'ROUND_RESULT',
    fakeArtistIdRevealed: secret.fakeArtistId,
    secretWordRevealed: secret.secretWord,
    fakeGuessText: guessText || pub.fakeGuessText,
    scores: nextScores,
    roundOutcome: {
      fakeWon: matched,
      reason,
      pointsAwarded: awarded,
    },
    turnEndsAt: null,
    pausedRemainingMs: null,
    log: pushLog(pub.log, reason, matched ? 'warning' : 'success'),
  };
}

export function applyNextFakeArtistRound(
  pub: FakeArtistPublicState,
  secret: FakeArtistSecretState,
  houseRules: Record<string, unknown>,
  serverOffset: number
): GameStateSnapshot<FakeArtistPublicState, FakeArtistPrivateState, FakeArtistSecretState> {
  if (pub.matchRound >= pub.totalMatchRounds) {
    return {
      publicState: {
        ...pub,
        phase: 'FINISHED',
        turnEndsAt: null,
        pausedRemainingMs: null,
        log: pushLog(pub.log, 'Partida finalizada! Confira o pódio.', 'success'),
      },
      secretState: secret,
    };
  }

  return buildRoundSnapshot(
    pub.matchId,
    pub.matchRound + 1,
    pub.playerOrder,
    pub.playerColors,
    pub.scores,
    houseRules,
    secret.usedWordIds || [],
    serverOffset,
    pub.log
  );
}
