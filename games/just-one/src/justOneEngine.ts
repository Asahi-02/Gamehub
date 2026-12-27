import {
  resolveActiveDeckItems,
  type ActionLogItem,
  type CustomDeckPack,
  type HubRoomPlayer,
} from '@hub/game-sdk';
import defaultDeckJson from './decks/default-ptbr.json';

export interface JustOneWordItem extends Record<string, unknown> {
  id: string;
  word: string;
  category: string;
  tags?: string[];
  rating?: 'leve' | '18+';
}

export const BUILTIN_JUST_ONE_PACK: CustomDeckPack<JustOneWordItem> = {
  ...(defaultDeckJson as unknown as CustomDeckPack<JustOneWordItem>),
  isDefault: true,
};

export type JustOnePhase =
  | 'WRITE_CLUES'
  | 'REVIEW_DUPLICATES'
  | 'GUESSING'
  | 'ROUND_RESULT'
  | 'FINISHED';

export interface SubmittedClue {
  slotId: string;
  authorId: string;
  authorName: string;
  text: string;
  cancelled: boolean;
  autoFlagReason?: string;
}

export interface JustOneRoundOutcome {
  status: 'CORRECT' | 'WRONG' | 'PASSED';
  guess: string;
  secretWord: string;
  penaltyCardLost: boolean;
  allClues: SubmittedClue[];
}

export interface JustOnePublicState {
  phase: JustOnePhase;
  round: number;
  totalCards: number;
  remainingCards: number;
  score: number;
  wrongCount: number;
  passedCount: number;
  wrongPenalty: boolean;
  autoCancelIdentical: boolean;
  turnSeconds: number;
  guesserId: string;
  guesserIndex: number;
  playerOrder: string[];
  requiredSlots: Array<{ slotId: string; authorId: string; authorName: string }>;
  submittedSlotIds: string[];
  category: string;
  visibleClues: Array<{ slotId: string; authorName: string; text: string }>;
  cancelledCount: number;
  lastOutcome: JustOneRoundOutcome | null;
  matchId: string;
  turnEndsAt: number | null;
  pausedRemainingMs: number | null;
  logs: ActionLogItem[];
}

export interface JustOnePrivateState {
  isGuesser: boolean;
  secretWord: string | null;
  category: string;
  mySlots: string[];
  reviewClues: SubmittedClue[] | null;
}

export interface JustOneSecretState {
  deck: JustOneWordItem[];
  currentCard: JustOneWordItem;
  clues: Record<string, SubmittedClue>;
}

export interface JustOneSnapshot {
  publicState: JustOnePublicState;
  privateByPlayer: Record<string, JustOnePrivateState>;
  secretState: JustOneSecretState;
}

function shuffle<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function normalizeComparisonWord(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

export function isMatchingGuess(guess: string, secretWord: string): boolean {
  const g = normalizeComparisonWord(guess);
  const s = normalizeComparisonWord(secretWord);
  if (!g || !s) return false;
  if (g === s) return true;
  if (s.length >= 6 && levenshtein(g, s) <= 1) return true;
  return false;
}

export function autoFlagDuplicateClues(
  cluesMap: Record<string, SubmittedClue>,
  secretWord: string,
  autoCancelIdentical: boolean
): Record<string, SubmittedClue> {
  const list = Object.values(cluesMap);
  const normSecret = normalizeComparisonWord(secretWord);
  const counts: Record<string, number> = {};
  list.forEach((c) => {
    const n = normalizeComparisonWord(c.text);
    if (n) counts[n] = (counts[n] || 0) + 1;
  });

  const out: Record<string, SubmittedClue> = {};
  list.forEach((c) => {
    const n = normalizeComparisonWord(c.text);
    if (!n) {
      out[c.slotId] = { ...c, cancelled: true, autoFlagReason: 'Vazia' };
    } else if (n === normSecret || (normSecret.length >= 4 && (n.includes(normSecret) || normSecret.includes(n)))) {
      out[c.slotId] = { ...c, cancelled: true, autoFlagReason: 'Igual/derivada da palavra!' };
    } else if (autoCancelIdentical && counts[n] > 1) {
      out[c.slotId] = { ...c, cancelled: true, autoFlagReason: 'Dica duplicada' };
    } else {
      out[c.slotId] = { ...c, cancelled: false, autoFlagReason: undefined };
    }
  });
  return out;
}

export function getJustOneScoreLabel(score: number, total: number): string {
  const ratio = total > 0 ? score / total : 0;
  if (ratio >= 1) return 'Perfeição Lendária! 🏆';
  if (ratio >= 0.85) return 'Sintonia Absurda! 🔥';
  if (ratio >= 0.68) return 'Mandaram Muito Bem!';
  if (ratio >= 0.5) return 'Bom Trabalho!';
  return 'Caos Divertido — tentem outra!';
}

function makeLog(text: string, tone: ActionLogItem['tone'] = 'info'): ActionLogItem {
  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    text,
    timestamp: Date.now(),
    tone,
  };
}

function buildRequiredSlots(
  players: HubRoomPlayer[],
  guesserId: string
): Array<{ slotId: string; authorId: string; authorName: string }> {
  const helpers = players.filter((p) => p.id !== guesserId);
  if (helpers.length === 1) {
    // 2-player variant: single helper submits 2 clues
    const h = helpers[0];
    return [
      { slotId: `${h.id}_1`, authorId: h.id, authorName: `${h.name} (1/2)` },
      { slotId: `${h.id}_2`, authorId: h.id, authorName: `${h.name} (2/2)` },
    ];
  }
  return helpers.map((h) => ({ slotId: h.id, authorId: h.id, authorName: h.name }));
}

function buildWritePrivateMap(
  players: HubRoomPlayer[],
  guesserId: string,
  card: JustOneWordItem,
  slots: Array<{ slotId: string; authorId: string; authorName: string }>
): Record<string, JustOnePrivateState> {
  const map: Record<string, JustOnePrivateState> = {};
  players.forEach((p) => {
    const isGuesser = p.id === guesserId;
    map[p.id] = {
      isGuesser,
      secretWord: isGuesser ? null : card.word,
      category: card.category,
      mySlots: slots.filter((s) => s.authorId === p.id).map((s) => s.slotId),
      reviewClues: null,
    };
  });
  return map;
}

export function buildReviewPrivateMap(
  players: HubRoomPlayer[],
  guesserId: string,
  card: JustOneWordItem,
  cluesMap: Record<string, SubmittedClue>
): Record<string, JustOnePrivateState> {
  const list = Object.values(cluesMap);
  const map: Record<string, JustOnePrivateState> = {};
  players.forEach((p) => {
    const isGuesser = p.id === guesserId;
    map[p.id] = {
      isGuesser,
      secretWord: isGuesser ? null : card.word,
      category: card.category,
      mySlots: [],
      reviewClues: isGuesser ? null : list,
    };
  });
  return map;
}

export function createJustOneMatch(
  players: HubRoomPlayer[],
  houseRules: Record<string, unknown>,
  serverOffset: number
): JustOneSnapshot {
  const totalCards = Number(houseRules.totalCards || 13);
  const wrongPenalty = houseRules.wrongPenalty !== false;
  const autoCancelIdentical = houseRules.autoCancelIdentical !== false;
  const turnSeconds = Number(houseRules.turnSeconds || 0);
  const thematicTag = String(houseRules.thematicTag || 'todos');
  const deckMode = (houseRules.deckMode || 'all') as 'all' | 'builtin' | 'custom';

  const pool = resolveActiveDeckItems<JustOneWordItem>('just-one', [BUILTIN_JUST_ONE_PACK], {
    deckMode,
    thematicTag,
    minFallbackCount: Math.min(8, totalCards),
  });
  const deck = shuffle(pool);
  const firstCard = deck.pop() || BUILTIN_JUST_ONE_PACK.items[0];
  const playerOrder = players.map((p) => p.id);
  const guesserId = playerOrder[0] || '';
  const slots = buildRequiredSlots(players, guesserId);

  const pub: JustOnePublicState = {
    phase: 'WRITE_CLUES',
    round: 1,
    totalCards,
    remainingCards: Math.max(0, totalCards - 1),
    score: 0,
    wrongCount: 0,
    passedCount: 0,
    wrongPenalty,
    autoCancelIdentical,
    turnSeconds,
    guesserId,
    guesserIndex: 0,
    playerOrder,
    requiredSlots: slots,
    submittedSlotIds: [],
    category: firstCard.category,
    visibleClues: [],
    cancelledCount: 0,
    lastOutcome: null,
    matchId: `jo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    turnEndsAt: turnSeconds > 0 ? Date.now() + serverOffset + turnSeconds * 1000 : null,
    pausedRemainingMs: null,
    logs: [
      makeLog(
        `Partida iniciada (${totalCards} cartas)! ${players[0]?.name || 'Jogador'} é o Adivinhador.`,
        'info'
      ),
    ],
  };

  return {
    publicState: pub,
    privateByPlayer: buildWritePrivateMap(players, guesserId, firstCard, slots),
    secretState: { deck, currentCard: firstCard, clues: {} },
  };
}

export function applySubmitClueJO(
  pub: JustOnePublicState,
  secret: JustOneSecretState,
  players: HubRoomPlayer[],
  slotId: string,
  text: string,
  authorId: string,
  serverOffset: number
): JustOneSnapshot {
  const slot = pub.requiredSlots.find((s) => s.slotId === slotId);
  if (!slot || pub.phase !== 'WRITE_CLUES') {
    return {
      publicState: pub,
      privateByPlayer: {},
      secretState: secret,
    };
  }

  // Enforce single word (first token)
  const firstWord = String(text || '').trim().split(/\s+/)[0] || '';
  if (!firstWord) {
    return { publicState: pub, privateByPlayer: {}, secretState: secret };
  }

  const nextClues: Record<string, SubmittedClue> = {
    ...(secret.clues || {}),
    [slotId]: {
      slotId,
      authorId,
      authorName: slot.authorName,
      text: firstWord,
      cancelled: false,
    },
  };

  const submittedSlotIds = Object.keys(nextClues);
  const allDone = pub.requiredSlots.every((s) => submittedSlotIds.includes(s.slotId));

  if (!allDone) {
    return {
      publicState: {
        ...pub,
        submittedSlotIds,
      },
      privateByPlayer: {},
      secretState: { ...secret, clues: nextClues },
    };
  }

  const flagged = autoFlagDuplicateClues(
    nextClues,
    secret.currentCard.word,
    pub.autoCancelIdentical
  );

  return {
    publicState: {
      ...pub,
      phase: 'REVIEW_DUPLICATES',
      submittedSlotIds,
      turnEndsAt: null,
      pausedRemainingMs: null,
      logs: [
        makeLog('Todas as dicas chegaram! Ajudantes, revisem duplicatas antes de revelar.', 'info'),
        ...(pub.logs || []),
      ].slice(0, 20),
    },
    privateByPlayer: buildReviewPrivateMap(players, pub.guesserId, secret.currentCard, flagged),
    secretState: { ...secret, clues: flagged },
  };
}

export function applyForceReviewJO(
  pub: JustOnePublicState,
  secret: JustOneSecretState,
  players: HubRoomPlayer[]
): JustOneSnapshot {
  const flagged = autoFlagDuplicateClues(
    secret.clues || {},
    secret.currentCard.word,
    pub.autoCancelIdentical
  );
  return {
    publicState: {
      ...pub,
      phase: 'REVIEW_DUPLICATES',
      turnEndsAt: null,
      pausedRemainingMs: null,
      logs: [makeLog('Revisão iniciada pelo anfitrião.', 'warning'), ...(pub.logs || [])].slice(
        0,
        20
      ),
    },
    privateByPlayer: buildReviewPrivateMap(players, pub.guesserId, secret.currentCard, flagged),
    secretState: { ...secret, clues: flagged },
  };
}

export function applyToggleCancelClueJO(
  pub: JustOnePublicState,
  secret: JustOneSecretState,
  players: HubRoomPlayer[],
  slotId: string
): JustOneSnapshot {
  const current = secret.clues?.[slotId];
  if (!current || pub.phase !== 'REVIEW_DUPLICATES') {
    return { publicState: pub, privateByPlayer: {}, secretState: secret };
  }
  const nextClues = {
    ...secret.clues,
    [slotId]: { ...current, cancelled: !current.cancelled },
  };
  return {
    publicState: pub,
    privateByPlayer: buildReviewPrivateMap(players, pub.guesserId, secret.currentCard, nextClues),
    secretState: { ...secret, clues: nextClues },
  };
}

export function applyConfirmCluesJO(
  pub: JustOnePublicState,
  secret: JustOneSecretState,
  serverOffset: number
): JustOnePublicState {
  if (pub.phase !== 'REVIEW_DUPLICATES') return pub;
  const list = Object.values(secret.clues || {});
  const valid = list
    .filter((c) => !c.cancelled)
    .map((c) => ({ slotId: c.slotId, authorName: c.authorName, text: c.text }));
  const cancelledCount = list.filter((c) => c.cancelled).length;

  return {
    ...pub,
    phase: 'GUESSING',
    visibleClues: valid,
    cancelledCount,
    turnEndsAt: pub.turnSeconds > 0 ? Date.now() + serverOffset + pub.turnSeconds * 1000 : null,
    pausedRemainingMs: null,
    logs: [
      makeLog(
        `${valid.length} dica(s) liberada(s) · ${cancelledCount} anulada(s). Hora do palpite!`,
        'info'
      ),
      ...(pub.logs || []),
    ].slice(0, 20),
  };
}

export function applyResolveGuessJO(
  pub: JustOnePublicState,
  secret: JustOneSecretState,
  guess: string,
  isPass: boolean,
  guesserName: string
): JustOnePublicState {
  if (pub.phase !== 'GUESSING') return pub;
  const allClues = Object.values(secret.clues || {});

  if (isPass) {
    return {
      ...pub,
      phase: 'ROUND_RESULT',
      passedCount: pub.passedCount + 1,
      turnEndsAt: null,
      pausedRemainingMs: null,
      lastOutcome: {
        status: 'PASSED',
        guess: '',
        secretWord: secret.currentCard.word,
        penaltyCardLost: false,
        allClues,
      },
      logs: [
        makeLog(`${guesserName} passou a palavra "${secret.currentCard.word}" (sem penalidade).`, 'warning'),
        ...(pub.logs || []),
      ].slice(0, 20),
    };
  }

  const matched = isMatchingGuess(guess, secret.currentCard.word);
  if (matched) {
    return {
      ...pub,
      phase: 'ROUND_RESULT',
      score: pub.score + 1,
      turnEndsAt: null,
      pausedRemainingMs: null,
      lastOutcome: {
        status: 'CORRECT',
        guess,
        secretWord: secret.currentCard.word,
        penaltyCardLost: false,
        allClues,
      },
      logs: [
        makeLog(`✅ ${guesserName} acertou "${secret.currentCard.word}"!`, 'success'),
        ...(pub.logs || []),
      ].slice(0, 20),
    };
  }

  const penaltyCardLost = pub.wrongPenalty && pub.remainingCards > 0;
  return {
    ...pub,
    phase: 'ROUND_RESULT',
    wrongCount: pub.wrongCount + 1,
    remainingCards: penaltyCardLost ? Math.max(0, pub.remainingCards - 1) : pub.remainingCards,
    turnEndsAt: null,
    pausedRemainingMs: null,
    lastOutcome: {
      status: 'WRONG',
      guess,
      secretWord: secret.currentCard.word,
      penaltyCardLost,
      allClues,
    },
    logs: [
      makeLog(
        `❌ ${guesserName} chutou "${guess}", mas era "${secret.currentCard.word}".${
          penaltyCardLost ? ' (-1 carta extra)' : ''
        }`,
        'danger'
      ),
      ...(pub.logs || []),
    ].slice(0, 20),
  };
}

export function applyOverrideAcceptJO(pub: JustOnePublicState): JustOnePublicState {
  if (pub.phase !== 'ROUND_RESULT' || !pub.lastOutcome || pub.lastOutcome.status === 'CORRECT') {
    return pub;
  }
  const wasWrong = pub.lastOutcome.status === 'WRONG';
  const refundPenalty = wasWrong && pub.lastOutcome.penaltyCardLost;

  return {
    ...pub,
    score: pub.score + 1,
    wrongCount: wasWrong ? Math.max(0, pub.wrongCount - 1) : pub.wrongCount,
    passedCount: pub.lastOutcome.status === 'PASSED' ? Math.max(0, pub.passedCount - 1) : pub.passedCount,
    remainingCards: refundPenalty ? pub.remainingCards + 1 : pub.remainingCards,
    lastOutcome: {
      ...pub.lastOutcome,
      status: 'CORRECT',
      penaltyCardLost: false,
    },
    logs: [
      makeLog(`✨ O grupo aceitou o palpite para "${pub.lastOutcome.secretWord}" (+1 pt)!`, 'success'),
      ...(pub.logs || []),
    ].slice(0, 20),
  };
}

export function applyNextRoundJO(
  pub: JustOnePublicState,
  secret: JustOneSecretState,
  players: HubRoomPlayer[],
  houseRules: Record<string, unknown>,
  serverOffset: number
): JustOneSnapshot {
  if (pub.remainingCards <= 0) {
    return {
      publicState: {
        ...pub,
        phase: 'FINISHED',
        turnEndsAt: null,
        pausedRemainingMs: null,
      },
      privateByPlayer: {},
      secretState: secret,
    };
  }

  let deck = [...(secret.deck || [])];
  if (deck.length === 0) {
    const thematicTag = String(houseRules.thematicTag || 'todos');
    const deckMode = (houseRules.deckMode || 'all') as 'all' | 'builtin' | 'custom';
    deck = shuffle(
      resolveActiveDeckItems<JustOneWordItem>('just-one', [BUILTIN_JUST_ONE_PACK], {
        deckMode,
        thematicTag,
        minFallbackCount: 5,
      })
    );
  }

  const nextCard = deck.pop() || BUILTIN_JUST_ONE_PACK.items[0];
  const nextIndex = (pub.guesserIndex + 1) % Math.max(1, players.length);
  const nextGuesser = players[nextIndex] || players[0];
  const slots = buildRequiredSlots(players, nextGuesser.id);

  return {
    publicState: {
      ...pub,
      phase: 'WRITE_CLUES',
      round: pub.round + 1,
      remainingCards: Math.max(0, pub.remainingCards - 1),
      guesserIndex: nextIndex,
      guesserId: nextGuesser.id,
      requiredSlots: slots,
      submittedSlotIds: [],
      category: nextCard.category,
      visibleClues: [],
      cancelledCount: 0,
      lastOutcome: null,
      turnEndsAt: pub.turnSeconds > 0 ? Date.now() + serverOffset + pub.turnSeconds * 1000 : null,
      pausedRemainingMs: null,
      logs: [
        makeLog(`Rodada ${pub.round + 1}: agora ${nextGuesser.name} vai adivinhar!`, 'info'),
        ...(pub.logs || []),
      ].slice(0, 20),
    },
    privateByPlayer: buildWritePrivateMap(players, nextGuesser.id, nextCard, slots),
    secretState: { deck, currentCard: nextCard, clues: {} },
  };
}
