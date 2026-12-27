import {
  resolveActiveDeckItems,
  type ActionLogItem,
  type CustomDeckPack,
  type HubRoomPlayer,
} from '@hub/game-sdk';
import defaultDeckJson from './decks/default-ptbr.json';

export type PerfilCategory = 'Pessoa' | 'Lugar' | 'Coisa' | 'Ano';

export interface PerfilCardItem extends Record<string, unknown> {
  id: string;
  answer: string;
  aliases?: string[];
  category: PerfilCategory;
  clues: string[];
  tags?: string[];
  rating?: 'leve' | '18+';
}

export const BUILTIN_PERFIL_PACK: CustomDeckPack<PerfilCardItem> = {
  ...(defaultDeckJson as unknown as CustomDeckPack<PerfilCardItem>),
  isDefault: true,
};

export type PerfilPhase = 'PLAYING' | 'FINISHED';
export type PerfilSubStep = 'PICK_NUMBER' | 'GUESS_OR_PASS' | 'MEDIATOR_JUDGE' | 'ROUND_END';

export interface PerfilRoundResult {
  answer: string;
  category: PerfilCategory;
  winnerId: string | null;
  winnerName: string | null;
  guesserPoints: number;
  mediatorPoints: number;
  revealedCount: number;
}

export interface PerfilPublicState {
  phase: PerfilPhase;
  subStep: PerfilSubStep;
  round: number;
  roundsCount: number;
  mediatorMode: 'classic' | 'system';
  turnSeconds: number;
  category: PerfilCategory;
  revealedClues: Record<number, string>;
  lastPickedNumber: number | null;
  mediatorId: string | null;
  activeGuesserId: string;
  guesserOrder: string[];
  guesserCursor: number;
  pendingGuess: string | null;
  wrongGuesses: Array<{ playerName: string; guess: string }>;
  lastResult: PerfilRoundResult | null;
  scores: Record<string, number>;
  playerOrder: string[];
  matchId: string;
  turnEndsAt: number | null;
  pausedRemainingMs: number | null;
  logs: ActionLogItem[];
}

export interface PerfilPrivateState {
  isMediator: boolean;
  answer: string | null;
  clues: string[] | null;
}

export interface PerfilSecretState {
  deck: PerfilCardItem[];
  currentCard: PerfilCardItem;
}

export interface PerfilSnapshot {
  publicState: PerfilPublicState;
  privateByPlayer: Record<string, PerfilPrivateState>;
  secretState: PerfilSecretState;
}

function shuffle<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function normalizeAnswer(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^(o|a|os|as|um|uma)\s+/i, '')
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

export function checkPerfilAnswer(guess: string, card: PerfilCardItem): boolean {
  const g = normalizeAnswer(guess);
  if (!g) return false;
  if (card.category === 'Ano') {
    const targetDigits = String(card.answer).replace(/\D/g, '');
    const guessDigits = String(guess).replace(/\D/g, '');
    return Boolean(guessDigits && guessDigits === targetDigits);
  }
  const candidates = [card.answer, ...(card.aliases || [])];
  return candidates.some((cand) => {
    const c = normalizeAnswer(cand);
    if (!c) return false;
    if (g === c) return true;
    if (c.length >= 6 && levenshtein(g, c) <= 1) return true;
    return false;
  });
}

function makeLog(text: string, tone: ActionLogItem['tone'] = 'info'): ActionLogItem {
  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    text,
    timestamp: Date.now(),
    tone,
  };
}

function buildPrivateMap(
  playerIds: string[],
  mediatorId: string | null,
  card: PerfilCardItem
): Record<string, PerfilPrivateState> {
  const map: Record<string, PerfilPrivateState> = {};
  playerIds.forEach((uid) => {
    const isMediator = Boolean(mediatorId && uid === mediatorId);
    map[uid] = {
      isMediator,
      answer: isMediator ? card.answer : null,
      clues: isMediator ? card.clues : null,
    };
  });
  return map;
}

export function createPerfilMatch(
  players: HubRoomPlayer[],
  houseRules: Record<string, unknown>,
  serverOffset: number
): PerfilSnapshot {
  const roundsCount = Number(houseRules.roundsCount || 8);
  const requestedMediator = String(houseRules.mediatorMode || 'auto');
  const mediatorMode: 'classic' | 'system' =
    requestedMediator === 'system'
      ? 'system'
      : requestedMediator === 'classic'
      ? players.length >= 2
        ? 'classic'
        : 'system'
      : players.length >= 3
      ? 'classic'
      : 'system';

  const categoryFilter = String(houseRules.categoryFilter || 'todas');
  const deckMode = (houseRules.deckMode || 'all') as 'all' | 'builtin' | 'custom';
  const turnSeconds = Number(houseRules.turnSeconds || 0);

  const pool = resolveActiveDeckItems<PerfilCardItem>('perfil', [BUILTIN_PERFIL_PACK], {
    deckMode,
    thematicTag: categoryFilter === 'todas' ? 'todos' : categoryFilter,
    minFallbackCount: 4,
  });

  const deck = shuffle(pool);
  const firstCard = deck.pop() || BUILTIN_PERFIL_PACK.items[0];
  const playerOrder = players.map((p) => p.id);
  const mediatorId = mediatorMode === 'classic' ? playerOrder[0] || null : null;
  const guesserOrder = mediatorId
    ? playerOrder.filter((id) => id !== mediatorId)
    : [...playerOrder];
  const activeGuesserId = guesserOrder[0] || playerOrder[0] || '';

  const scores: Record<string, number> = {};
  playerOrder.forEach((id) => {
    scores[id] = 0;
  });

  const pub: PerfilPublicState = {
    phase: 'PLAYING',
    subStep: 'PICK_NUMBER',
    round: 1,
    roundsCount,
    mediatorMode,
    turnSeconds,
    category: firstCard.category,
    revealedClues: {},
    lastPickedNumber: null,
    mediatorId,
    activeGuesserId,
    guesserOrder,
    guesserCursor: 0,
    pendingGuess: null,
    wrongGuesses: [],
    lastResult: null,
    scores,
    playerOrder,
    matchId: `pf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    turnEndsAt: turnSeconds > 0 ? Date.now() + serverOffset + turnSeconds * 1000 : null,
    pausedRemainingMs: null,
    logs: [
      makeLog(
        `Rodada 1 · Categoria: ${firstCard.category}! Escolha uma dica de 1 a 20.`,
        'info'
      ),
    ],
  };

  return {
    publicState: pub,
    privateByPlayer: buildPrivateMap(playerOrder, mediatorId, firstCard),
    secretState: { deck, currentCard: firstCard },
  };
}

export function applyPickCluePF(
  pub: PerfilPublicState,
  secret: PerfilSecretState,
  clueNum: number,
  actorName: string,
  serverOffset: number
): PerfilPublicState {
  if (pub.phase !== 'PLAYING' || pub.subStep !== 'PICK_NUMBER') return pub;
  const n = Math.max(1, Math.min(20, Math.round(clueNum)));
  if (pub.revealedClues?.[n]) return pub;

  const clueText = secret.currentCard.clues[n - 1] || 'Dica indisponível.';
  const revealedClues = { ...(pub.revealedClues || {}), [n]: clueText };

  return {
    ...pub,
    subStep: 'GUESS_OR_PASS',
    revealedClues,
    lastPickedNumber: n,
    turnEndsAt: pub.turnSeconds > 0 ? Date.now() + serverOffset + pub.turnSeconds * 1000 : null,
    pausedRemainingMs: null,
    logs: [makeLog(`${actorName} abriu a dica #${n}: "${clueText}"`, 'info'), ...(pub.logs || [])].slice(
      0,
      20
    ),
  };
}

function advanceGuesserOrEnd(
  pub: PerfilPublicState,
  secret: PerfilSecretState,
  serverOffset: number,
  extraLog?: ActionLogItem
): PerfilPublicState {
  const revealedCount = Object.keys(pub.revealedClues || {}).length;
  const logs = extraLog ? [extraLog, ...(pub.logs || [])].slice(0, 20) : pub.logs;

  if (revealedCount >= 20) {
    const nextScores = { ...pub.scores };
    const medPts = pub.mediatorMode === 'classic' && pub.mediatorId ? 20 : 0;
    if (pub.mediatorId && medPts > 0) {
      nextScores[pub.mediatorId] = (nextScores[pub.mediatorId] || 0) + medPts;
    }
    return {
      ...pub,
      subStep: 'ROUND_END',
      pendingGuess: null,
      scores: nextScores,
      turnEndsAt: null,
      pausedRemainingMs: null,
      lastResult: {
        answer: secret.currentCard.answer,
        category: secret.currentCard.category,
        winnerId: null,
        winnerName: null,
        guesserPoints: 0,
        mediatorPoints: medPts,
        revealedCount: 20,
      },
      logs: [
        makeLog(`Todas as 20 dicas foram abertas! Era "${secret.currentCard.answer}".`, 'warning'),
        ...logs,
      ].slice(0, 20),
    };
  }

  const nextCursor = (pub.guesserCursor + 1) % Math.max(1, pub.guesserOrder.length);
  return {
    ...pub,
    subStep: 'PICK_NUMBER',
    guesserCursor: nextCursor,
    activeGuesserId: pub.guesserOrder[nextCursor] || pub.activeGuesserId,
    pendingGuess: null,
    turnEndsAt: pub.turnSeconds > 0 ? Date.now() + serverOffset + pub.turnSeconds * 1000 : null,
    pausedRemainingMs: null,
    logs,
  };
}

function awardWinPF(
  pub: PerfilPublicState,
  secret: PerfilSecretState,
  winnerId: string,
  winnerName: string
): PerfilPublicState {
  const revealedCount = Math.max(1, Object.keys(pub.revealedClues || {}).length);
  const guesserPoints = Math.max(1, 21 - revealedCount);
  const mediatorPoints = pub.mediatorMode === 'classic' && pub.mediatorId ? revealedCount : 0;
  const nextScores = { ...pub.scores };
  nextScores[winnerId] = (nextScores[winnerId] || 0) + guesserPoints;
  if (pub.mediatorId && mediatorPoints > 0) {
    nextScores[pub.mediatorId] = (nextScores[pub.mediatorId] || 0) + mediatorPoints;
  }

  return {
    ...pub,
    subStep: 'ROUND_END',
    pendingGuess: null,
    scores: nextScores,
    turnEndsAt: null,
    pausedRemainingMs: null,
    lastResult: {
      answer: secret.currentCard.answer,
      category: secret.currentCard.category,
      winnerId,
      winnerName,
      guesserPoints,
      mediatorPoints,
      revealedCount,
    },
    logs: [
      makeLog(
        `🎉 ${winnerName} acertou "${secret.currentCard.answer}" com ${revealedCount} dica(s) (+${guesserPoints} pts)!`,
        'success'
      ),
      ...(pub.logs || []),
    ].slice(0, 20),
  };
}

export function applySubmitGuessPF(
  pub: PerfilPublicState,
  secret: PerfilSecretState,
  guess: string,
  guesserName: string,
  serverOffset: number
): PerfilPublicState {
  if (pub.phase !== 'PLAYING' || pub.subStep !== 'GUESS_OR_PASS') return pub;
  const clean = guess.trim();
  if (!clean) return pub;

  if (checkPerfilAnswer(clean, secret.currentCard)) {
    return awardWinPF(pub, secret, pub.activeGuesserId, guesserName);
  }

  if (pub.mediatorMode === 'classic' && pub.mediatorId) {
    return {
      ...pub,
      subStep: 'MEDIATOR_JUDGE',
      pendingGuess: clean,
      turnEndsAt: null,
      pausedRemainingMs: null,
      logs: [
        makeLog(`${guesserName} chutou "${clean}" — Mediador avaliando...`, 'warning'),
        ...(pub.logs || []),
      ].slice(0, 20),
    };
  }

  return advanceGuesserOrEnd(
    {
      ...pub,
      wrongGuesses: [{ playerName: guesserName, guess: clean }, ...(pub.wrongGuesses || [])].slice(
        0,
        10
      ),
    },
    secret,
    serverOffset,
    makeLog(`❌ ${guesserName} chutou "${clean}" e errou.`, 'danger')
  );
}

export function applyMediatorJudgePF(
  pub: PerfilPublicState,
  secret: PerfilSecretState,
  accept: boolean,
  guesserName: string,
  serverOffset: number
): PerfilPublicState {
  if (pub.phase !== 'PLAYING' || pub.subStep !== 'MEDIATOR_JUDGE') return pub;
  if (accept) {
    return awardWinPF(pub, secret, pub.activeGuesserId, guesserName);
  }
  const wrong = pub.pendingGuess || '';
  return advanceGuesserOrEnd(
    {
      ...pub,
      wrongGuesses: [{ playerName: guesserName, guess: wrong }, ...(pub.wrongGuesses || [])].slice(
        0,
        10
      ),
    },
    secret,
    serverOffset,
    makeLog(`❌ Mediador recusou "${wrong}" de ${guesserName}.`, 'danger')
  );
}

export function applyPassGuessPF(
  pub: PerfilPublicState,
  secret: PerfilSecretState,
  guesserName: string,
  serverOffset: number
): PerfilPublicState {
  if (pub.phase !== 'PLAYING' || pub.subStep !== 'GUESS_OR_PASS') return pub;
  return advanceGuesserOrEnd(
    pub,
    secret,
    serverOffset,
    makeLog(`⏭️ ${guesserName} passou a vez.`, 'info')
  );
}

export function applyNextRoundPF(
  pub: PerfilPublicState,
  secret: PerfilSecretState,
  houseRules: Record<string, unknown>,
  serverOffset: number
): PerfilSnapshot {
  if (pub.round >= pub.roundsCount) {
    return {
      publicState: {
        ...pub,
        phase: 'FINISHED',
        turnEndsAt: null,
        pausedRemainingMs: null,
      },
      privateByPlayer: buildPrivateMap(pub.playerOrder, null, secret.currentCard),
      secretState: secret,
    };
  }

  let deck = [...(secret.deck || [])];
  if (deck.length === 0) {
    const categoryFilter = String(houseRules.categoryFilter || 'todas');
    const deckMode = (houseRules.deckMode || 'all') as 'all' | 'builtin' | 'custom';
    deck = shuffle(
      resolveActiveDeckItems<PerfilCardItem>('perfil', [BUILTIN_PERFIL_PACK], {
        deckMode,
        thematicTag: categoryFilter === 'todas' ? 'todos' : categoryFilter,
        minFallbackCount: 4,
      })
    );
  }

  const nextCard = deck.pop() || BUILTIN_PERFIL_PACK.items[0];
  const nextRound = pub.round + 1;
  const nextMediatorId =
    pub.mediatorMode === 'classic'
      ? pub.playerOrder[(nextRound - 1) % Math.max(1, pub.playerOrder.length)] || null
      : null;
  const guesserOrder = nextMediatorId
    ? pub.playerOrder.filter((id) => id !== nextMediatorId)
    : [...pub.playerOrder];

  const nextPub: PerfilPublicState = {
    ...pub,
    phase: 'PLAYING',
    subStep: 'PICK_NUMBER',
    round: nextRound,
    category: nextCard.category,
    revealedClues: {},
    lastPickedNumber: null,
    mediatorId: nextMediatorId,
    guesserOrder,
    guesserCursor: 0,
    activeGuesserId: guesserOrder[0] || pub.playerOrder[0] || '',
    pendingGuess: null,
    wrongGuesses: [],
    lastResult: null,
    turnEndsAt: pub.turnSeconds > 0 ? Date.now() + serverOffset + pub.turnSeconds * 1000 : null,
    pausedRemainingMs: null,
    logs: [
      makeLog(`Rodada ${nextRound} · Categoria: ${nextCard.category}!`, 'info'),
      ...(pub.logs || []),
    ].slice(0, 20),
  };

  return {
    publicState: nextPub,
    privateByPlayer: buildPrivateMap(pub.playerOrder, nextMediatorId, nextCard),
    secretState: { deck, currentCard: nextCard },
  };
}
