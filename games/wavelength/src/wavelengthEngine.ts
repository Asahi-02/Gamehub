import {
  resolveActiveDeckItems,
  type ActionLogItem,
  type CustomDeckPack,
  type HubRoomPlayer,
  type HubTeam,
} from '@hub/game-sdk';
import defaultDeckJson from './decks/default-ptbr.json';

export interface SpectrumPairItem extends Record<string, unknown> {
  id: string;
  left: string;
  right: string;
  tags?: string[];
  rating?: 'leve' | '18+';
}

export const BUILTIN_WAVELENGTH_PACK: CustomDeckPack<SpectrumPairItem> = {
  ...(defaultDeckJson as unknown as CustomDeckPack<SpectrumPairItem>),
  isDefault: true,
};

export type WavelengthPhase =
  | 'PSYCHIC_CLUE'
  | 'TEAM_DIAL'
  | 'OPPONENT_SIDE'
  | 'REVEAL'
  | 'FINISHED';

export type WavelengthMode = 'teams' | 'coop';

export interface WavelengthRoundResult {
  points: number;
  label: string;
  stealPoints: number;
  stealTeamId: string | null;
  opponentGuess: 'LEFT' | 'RIGHT' | null;
  targetAngle: number;
  needleAngle: number;
}

export interface WavelengthPublicState {
  phase: WavelengthPhase;
  mode: WavelengthMode;
  round: number;
  coopRounds: number;
  targetScore: number;
  turnSeconds: number;
  psychicId: string;
  psychicIndex: number;
  activeTeamId: string | null;
  opponentTeamId: string | null;
  pair: SpectrumPairItem;
  clue: string;
  needleAngle: number;
  opponentGuess: 'LEFT' | 'RIGHT' | null;
  revealedTargetAngle: number | null;
  lastResult: WavelengthRoundResult | null;
  teamScores: Record<string, number>;
  coopScore: number;
  playerOrder: string[];
  teams: HubTeam[];
  matchId: string;
  turnEndsAt: number | null;
  pausedRemainingMs: number | null;
  logs: ActionLogItem[];
  winnerTeamId: string | null;
  isDraw: boolean;
}

export interface WavelengthPrivateState {
  isPsychic: boolean;
  targetAngle: number | null;
}

export interface WavelengthSecretState {
  deck: SpectrumPairItem[];
  targetAngle: number;
}

export interface WavelengthSnapshot {
  publicState: WavelengthPublicState;
  privateByPlayer: Record<string, WavelengthPrivateState>;
  secretState: WavelengthSecretState;
}

function shuffle<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function randomTargetAngle(): number {
  // Keeps the full 50° scoring zone (2-3-4-3-2) inside [0°, 180°]
  return Math.floor(22 + Math.random() * 136);
}

export function clampAngle(angle: number): number {
  if (!Number.isFinite(angle)) return 90;
  return Math.max(0, Math.min(180, Math.round(angle)));
}

export function computeWavelengthScore(
  targetAngle: number,
  needleAngle: number,
  opponentGuess: 'LEFT' | 'RIGHT' | null,
  isTeamsMode: boolean
): { points: number; label: string; stealPoints: number } {
  const diff = Math.abs(needleAngle - targetAngle);
  let points = 0;
  let label = 'Passou longe!';

  if (diff <= 5) {
    points = 4;
    label = 'NA MOSCA! 🎯';
  } else if (diff <= 15) {
    points = 3;
    label = 'Quase perfeito!';
  } else if (diff <= 25) {
    points = 2;
    label = 'Na zona certa!';
  }

  let stealPoints = 0;
  if (isTeamsMode && points < 4 && opponentGuess) {
    if (
      (targetAngle < needleAngle && opponentGuess === 'LEFT') ||
      (targetAngle > needleAngle && opponentGuess === 'RIGHT')
    ) {
      stealPoints = 1;
    }
  }

  return { points, label, stealPoints };
}

export function getCoopRatingLabel(score: number, rounds: number): string {
  const ratio = rounds > 0 ? score / (rounds * 4) : 0;
  if (ratio >= 0.85) return 'Telepatia Cósmica! 🧠✨';
  if (ratio >= 0.65) return 'Sintonia de Outro Mundo!';
  if (ratio >= 0.45) return 'Boa Conexão!';
  return 'Ainda em Calibração...';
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
  psychicId: string,
  targetAngle: number
): Record<string, WavelengthPrivateState> {
  const map: Record<string, WavelengthPrivateState> = {};
  playerIds.forEach((uid) => {
    map[uid] = {
      isPsychic: uid === psychicId,
      targetAngle: uid === psychicId ? targetAngle : null,
    };
  });
  return map;
}

export function createWavelengthMatch(
  players: HubRoomPlayer[],
  teams: HubTeam[],
  houseRules: Record<string, unknown>,
  serverOffset: number
): WavelengthSnapshot {
  const activeTeams =
    teams && teams.length >= 2
      ? teams
      : [
          { id: 'team_1', name: 'Equipe Esmeralda', color: '#10B981' },
          { id: 'team_2', name: 'Equipe Roxo', color: '#7C3AED' },
        ];

  const requestedMode = String(houseRules.gameMode || 'auto');
  const populatedTeamIds = new Set(players.map((p) => p.teamId).filter(Boolean));
  const mode: WavelengthMode =
    requestedMode === 'coop'
      ? 'coop'
      : requestedMode === 'teams'
      ? 'teams'
      : players.length >= 4 && populatedTeamIds.size >= 2
      ? 'teams'
      : 'coop';

  const targetScore = Number(houseRules.targetScore || 10);
  const coopRounds = Number(houseRules.coopRounds || 7);
  const turnSeconds = Number(houseRules.turnSeconds || 0);
  const thematicTag = String(houseRules.thematicTag || 'todos');
  const deckMode = (houseRules.deckMode || 'all') as 'all' | 'builtin' | 'custom';

  const pool = resolveActiveDeckItems<SpectrumPairItem>('wavelength', [BUILTIN_WAVELENGTH_PACK], {
    deckMode,
    thematicTag,
    minFallbackCount: 5,
  });

  const deck = shuffle(pool);
  const firstPair = deck.pop() || BUILTIN_WAVELENGTH_PACK.items[0];
  const targetAngle = randomTargetAngle();

  // Interleave teams when in teams mode
  let orderedPlayers: HubRoomPlayer[] = [...players];
  if (mode === 'teams') {
    const byTeam: Record<string, HubRoomPlayer[]> = {};
    activeTeams.forEach((t) => {
      byTeam[t.id] = players.filter((p) => p.teamId === t.id);
    });
    const leftover = players.filter((p) => !p.teamId || !byTeam[p.teamId]);
    leftover.forEach((p, i) => {
      const tId = activeTeams[i % activeTeams.length].id;
      byTeam[tId] = [...(byTeam[tId] || []), p];
    });
    const interleaved: HubRoomPlayer[] = [];
    let added = true;
    while (added) {
      added = false;
      activeTeams.forEach((t) => {
        const p = byTeam[t.id]?.shift();
        if (p) {
          interleaved.push(p);
          added = true;
        }
      });
    }
    orderedPlayers = interleaved;
  }

  const playerOrder = orderedPlayers.map((p) => p.id);
  const psychic = orderedPlayers[0];
  const activeTeamId = mode === 'teams' ? psychic?.teamId || activeTeams[0].id : null;
  const opponentTeamId =
    mode === 'teams'
      ? activeTeams.find((t) => t.id !== activeTeamId)?.id || activeTeams[1]?.id || null
      : null;

  const teamScores: Record<string, number> = {};
  activeTeams.forEach((t) => {
    teamScores[t.id] = 0;
  });

  const turnEndsAt = turnSeconds > 0 ? Date.now() + serverOffset + turnSeconds * 1000 : null;

  const publicState: WavelengthPublicState = {
    phase: 'PSYCHIC_CLUE',
    mode,
    round: 1,
    coopRounds,
    targetScore,
    turnSeconds,
    psychicId: psychic?.id || '',
    psychicIndex: 0,
    activeTeamId,
    opponentTeamId,
    pair: firstPair,
    clue: '',
    needleAngle: 90,
    opponentGuess: null,
    revealedTargetAngle: null,
    lastResult: null,
    teamScores,
    coopScore: 0,
    playerOrder,
    teams: activeTeams,
    matchId: `wl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    turnEndsAt,
    pausedRemainingMs: null,
    logs: [
      makeLog(
        `Rodada 1 iniciada! ${psychic?.name || 'Psíquico'} está escolhendo a pista secreta.`,
        'info'
      ),
    ],
    winnerTeamId: null,
    isDraw: false,
  };

  return {
    publicState,
    privateByPlayer: buildPrivateMap(playerOrder, publicState.psychicId, targetAngle),
    secretState: { deck, targetAngle },
  };
}

export function applySubmitClue(
  pub: WavelengthPublicState,
  clue: string,
  psychicName: string,
  serverOffset: number
): WavelengthPublicState {
  if (pub.phase !== 'PSYCHIC_CLUE') return pub;
  const clean = clue.trim() || 'Dica falada na call 🎙️';
  return {
    ...pub,
    phase: 'TEAM_DIAL',
    clue: clean,
    turnEndsAt: pub.turnSeconds > 0 ? Date.now() + serverOffset + pub.turnSeconds * 1000 : null,
    pausedRemainingMs: null,
    logs: [
      makeLog(`${psychicName} deu a pista: "${clean}"`, 'info'),
      ...(pub.logs || []),
    ].slice(0, 20),
  };
}

export function applyMoveDial(pub: WavelengthPublicState, angle: number): WavelengthPublicState {
  if (pub.phase !== 'TEAM_DIAL') return pub;
  return {
    ...pub,
    needleAngle: clampAngle(angle),
  };
}

export function applyLockDial(
  pub: WavelengthPublicState,
  secret: WavelengthSecretState,
  actorName: string
): WavelengthPublicState {
  if (pub.phase !== 'TEAM_DIAL') return pub;
  if (pub.mode === 'teams') {
    return {
      ...pub,
      phase: 'OPPONENT_SIDE',
      turnEndsAt: null,
      pausedRemainingMs: null,
      logs: [
        makeLog(`${actorName} travou o ponteiro em ${pub.needleAngle}°!`, 'info'),
        ...(pub.logs || []),
      ].slice(0, 20),
    };
  }
  return applyRevealWavelength(pub, secret, null);
}

export function applyRevealWavelength(
  pub: WavelengthPublicState,
  secret: WavelengthSecretState,
  opponentGuess: 'LEFT' | 'RIGHT' | null
): WavelengthPublicState {
  const isTeams = pub.mode === 'teams';
  const { points, label, stealPoints } = computeWavelengthScore(
    secret.targetAngle,
    pub.needleAngle,
    opponentGuess,
    isTeams
  );

  const nextTeamScores = { ...pub.teamScores };
  let nextCoopScore = pub.coopScore;
  const activeTeamName =
    pub.teams.find((t) => t.id === pub.activeTeamId)?.name || 'Time';
  const oppTeamName =
    pub.teams.find((t) => t.id === pub.opponentTeamId)?.name || 'Rival';

  if (isTeams) {
    if (pub.activeTeamId) {
      nextTeamScores[pub.activeTeamId] = (nextTeamScores[pub.activeTeamId] || 0) + points;
    }
    if (stealPoints > 0 && pub.opponentTeamId) {
      nextTeamScores[pub.opponentTeamId] = (nextTeamScores[pub.opponentTeamId] || 0) + stealPoints;
    }
  } else {
    nextCoopScore += points;
  }

  const msg = isTeams
    ? `${activeTeamName}: +${points} pts (${label})${
        stealPoints > 0 ? ` · ${oppTeamName} roubou +1 pt!` : ''
      }`
    : `Rodada ${pub.round}: +${points} pts (${label})`;

  return {
    ...pub,
    phase: 'REVEAL',
    opponentGuess,
    revealedTargetAngle: secret.targetAngle,
    teamScores: nextTeamScores,
    coopScore: nextCoopScore,
    turnEndsAt: null,
    pausedRemainingMs: null,
    lastResult: {
      points,
      label,
      stealPoints,
      stealTeamId: stealPoints > 0 ? pub.opponentTeamId : null,
      opponentGuess,
      targetAngle: secret.targetAngle,
      needleAngle: pub.needleAngle,
    },
    logs: [makeLog(msg, points >= 3 ? 'success' : points === 0 ? 'warning' : 'info'), ...(pub.logs || [])].slice(
      0,
      20
    ),
  };
}

export function applyNextWavelengthRound(
  pub: WavelengthPublicState,
  secret: WavelengthSecretState,
  playersMap: Record<string, HubRoomPlayer>,
  houseRules: Record<string, unknown>,
  serverOffset: number
): WavelengthSnapshot {
  // Check victory conditions
  if (pub.mode === 'teams') {
    const reached = pub.teams.filter((t) => (pub.teamScores[t.id] || 0) >= pub.targetScore);
    if (reached.length > 0) {
      const sorted = [...pub.teams].sort(
        (a, b) => (pub.teamScores[b.id] || 0) - (pub.teamScores[a.id] || 0)
      );
      const topScore = pub.teamScores[sorted[0].id] || 0;
      const tied = sorted.filter((t) => (pub.teamScores[t.id] || 0) === topScore);
      const finished: WavelengthPublicState = {
        ...pub,
        phase: 'FINISHED',
        winnerTeamId: tied.length === 1 ? sorted[0].id : null,
        isDraw: tied.length > 1,
        turnEndsAt: null,
        pausedRemainingMs: null,
      };
      return {
        publicState: finished,
        privateByPlayer: buildPrivateMap(pub.playerOrder, '', -1),
        secretState: secret,
      };
    }
  } else if (pub.round >= pub.coopRounds) {
    return {
      publicState: {
        ...pub,
        phase: 'FINISHED',
        winnerTeamId: null,
        isDraw: false,
        turnEndsAt: null,
        pausedRemainingMs: null,
      },
      privateByPlayer: buildPrivateMap(pub.playerOrder, '', -1),
      secretState: secret,
    };
  }

  let nextDeck = [...(secret.deck || [])];
  if (nextDeck.length === 0) {
    const thematicTag = String(houseRules.thematicTag || 'todos');
    const deckMode = (houseRules.deckMode || 'all') as 'all' | 'builtin' | 'custom';
    nextDeck = shuffle(
      resolveActiveDeckItems<SpectrumPairItem>('wavelength', [BUILTIN_WAVELENGTH_PACK], {
        deckMode,
        thematicTag,
        minFallbackCount: 5,
      })
    );
  }

  const nextPair = nextDeck.pop() || BUILTIN_WAVELENGTH_PACK.items[0];
  const nextIndex = (pub.psychicIndex + 1) % Math.max(1, pub.playerOrder.length);
  const nextPsychicId = pub.playerOrder[nextIndex] || pub.psychicId;
  const nextPsychic = playersMap[nextPsychicId];
  const nextActiveTeamId =
    pub.mode === 'teams' ? nextPsychic?.teamId || pub.teams[0]?.id || null : null;
  const nextOppTeamId =
    pub.mode === 'teams'
      ? pub.teams.find((t) => t.id !== nextActiveTeamId)?.id || null
      : null;

  const targetAngle = randomTargetAngle();
  const nextPub: WavelengthPublicState = {
    ...pub,
    phase: 'PSYCHIC_CLUE',
    round: pub.round + 1,
    psychicIndex: nextIndex,
    psychicId: nextPsychicId,
    activeTeamId: nextActiveTeamId,
    opponentTeamId: nextOppTeamId,
    pair: nextPair,
    clue: '',
    needleAngle: 90,
    opponentGuess: null,
    revealedTargetAngle: null,
    lastResult: null,
    turnEndsAt: pub.turnSeconds > 0 ? Date.now() + serverOffset + pub.turnSeconds * 1000 : null,
    pausedRemainingMs: null,
    logs: [
      makeLog(
        `Rodada ${pub.round + 1}: ${nextPsychic?.name || 'Psíquico'} é o novo Psíquico!`,
        'info'
      ),
      ...(pub.logs || []),
    ].slice(0, 20),
  };

  return {
    publicState: nextPub,
    privateByPlayer: buildPrivateMap(pub.playerOrder, nextPsychicId, targetAngle),
    secretState: { deck: nextDeck, targetAngle },
  };
}
