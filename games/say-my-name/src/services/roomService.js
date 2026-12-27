import { ref, get, set, update, remove } from 'firebase/database';
import { db } from '../firebase';
import {
  CATEGORIES,
  GAME_MODES,
  MAX_PLAYERS,
  PHASES,
  ROUND_RULES,
  TEAM_COLOR_PRESETS,
} from '../utils/constants';
import {
  buildFfaTurnOrder,
  buildInterleavedTurnOrder,
  computeFfaTotals,
  computeTeamTotals,
  generateRoomCode,
  getActivePlayersList,
  getRequiredCardsCount,
  getTiedLeaderIds,
  getUnevenTeamInfo,
  shuffleArray,
} from '../utils/gameHelpers';
import { DEFAULT_DECK_ID } from '../utils/deckStorage';

function createInitialTeams() {
  return {
    team_1: { ...TEAM_COLOR_PRESETS[0], id: 'team_1' },
    team_2: { ...TEAM_COLOR_PRESETS[1], id: 'team_2' },
  };
}

function getActiveCategoryField(settings, phase) {
  if (settings?.mode === GAME_MODES.FFA) {
    const catId = ROUND_RULES[phase]?.category || 'PERSONALIDADES';
    return CATEGORIES[catId]?.field || 'personalidade';
  }
  const catId = settings?.category || 'PERSONALIDADES';
  return CATEGORIES[catId]?.field || 'personalidade';
}

function getScoreRoundKey(phase) {
  if (phase === PHASES.RODADA_1 || phase === PHASES.FFA_RODADA_1) return 'r1';
  if (phase === PHASES.RODADA_2 || phase === PHASES.FFA_RODADA_2) return 'r2';
  if (phase === PHASES.RODADA_3 || phase === PHASES.FFA_RODADA_3) return 'r3';
  return 'r1';
}

/**
 * Deals cards from `deck` into each player's personal hand.
 * When `balanceUnevenTeams` is true in Teams mode and teams have different sizes (e.g. 3 vs 2),
 * each TEAM receives the exact same total number of cards, split among its members!
 */
function dealHandsForRound(deck, turnOrder, settings, teams, players) {
  const reshuffled = shuffleArray(deck || []);
  const hands = {};
  const counts = {};

  if (settings?.mode === GAME_MODES.TEAMS && settings?.balanceUnevenTeams !== false) {
    const teamIds = Object.keys(teams || {}).filter((tid) =>
      turnOrder.some((uid) => players?.[uid]?.teamId === tid)
    );

    if (teamIds.length >= 2) {
      const perTeam = Math.floor(reshuffled.length / teamIds.length);
      let cursor = 0;

      teamIds.forEach((tid, tIdx) => {
        const extraTeam = tIdx < reshuffled.length % teamIds.length ? 1 : 0;
        const teamCards = reshuffled.slice(cursor, cursor + perTeam + extraTeam);
        cursor += teamCards.length;

        const members = turnOrder.filter((uid) => players?.[uid]?.teamId === tid);
        const perMember = Math.floor(teamCards.length / members.length);
        let mCursor = 0;

        members.forEach((uid, mIdx) => {
          const extraM = mIdx < teamCards.length % members.length ? 1 : 0;
          const slice = teamCards.slice(mCursor, mCursor + perMember + extraM);
          mCursor += slice.length;
          hands[uid] = slice;
          counts[uid] = slice.length;
        });
      });

      return { hands, counts, total: reshuffled.length };
    }
  }

  // Equal split across all players (standard balanced teams or FFA)
  const n = turnOrder.length || 1;
  const perPlayer = Math.floor(reshuffled.length / n);
  let cursor = 0;

  turnOrder.forEach((uid, idx) => {
    const extra = idx < reshuffled.length % n ? 1 : 0;
    const size = perPlayer + extra;
    const slice = reshuffled.slice(cursor, cursor + size);
    cursor += size;
    hands[uid] = slice;
    counts[uid] = slice.length;
  });

  return { hands, counts, total: reshuffled.length };
}

export async function createRoom(user, profile, defaultDeckMeta, forcedCode = null) {
  let code = forcedCode ? forcedCode.trim().toUpperCase() : generateRoomCode(5);
  if (!forcedCode) {
    try {
      for (let i = 0; i < 6; i++) {
        const snap = await get(ref(db, `rooms/${code}/meta`));
        if (!snap.exists()) break;
        code = generateRoomCode(5);
      }
    } catch (err) {
      throw new Error(
        `Erro ao verificar sala no Firebase (uid=${user?.uid ? 'ok' : 'vazio'}): ${err.message}`
      );
    }
  }

  const now = Date.now();
  const initialTeams = createInitialTeams();

  const roomData = {
    meta: {
      code,
      hostId: user.uid,
      createdAt: now,
    },
    settings: {
      mode: GAME_MODES.TEAMS,
      category: 'PERSONALIDADES',
      turnDuration: 30,
      lightningDuration: 0,
      maxPassesPerTurn: 0,
      balanceUnevenTeams: true,
      selectedThemes: [],
      selectedDeckIds: [DEFAULT_DECK_ID],
      selectedDeckSummary: [
        {
          id: DEFAULT_DECK_ID,
          name: defaultDeckMeta?.nome || 'Baralho Inicial — Cultura Pop & Geral (v2.1)',
          count: defaultDeckMeta?.total_cartas || 260,
        },
      ],
    },
    teams: initialTeams,
    players: {
      [user.uid]: {
        id: user.uid,
        name: profile.name.trim(),
        avatarIcon: profile.avatarIcon,
        avatarColor: profile.avatarColor,
        teamId: 'team_1',
        role: 'player',
        online: true,
        joinedAt: now,
      },
    },
    game: {
      phase: PHASES.LOBBY,
      turnOrder: [],
      turnIndex: 0,
      remainingCount: 0,
      drawPileCount: 0,
      tempPileCount: 0,
      totalMainDeckCount: 0,
    },
  };

  try {
    await set(ref(db, `rooms/${code}/meta`), roomData.meta);
    const updates = {
      [`rooms/${code}/settings`]: roomData.settings,
      [`rooms/${code}/teams`]: roomData.teams,
      [`rooms/${code}/players/${user.uid}`]: roomData.players[user.uid],
      [`rooms/${code}/game`]: roomData.game,
    };
    await update(ref(db), updates);
  } catch (err) {
    throw new Error(`Erro ao salvar sala no Firebase: ${err.message}`);
  }

  return code;
}

export async function joinRoom(roomCode, user, profile) {
  const code = roomCode.trim().toUpperCase();
  if (!code) throw new Error('Digite um código de sala válido.');

  const [metaSnap, playersSnap, teamsSnap, gameSnap] = await Promise.all([
    get(ref(db, `rooms/${code}/meta`)),
    get(ref(db, `rooms/${code}/players`)),
    get(ref(db, `rooms/${code}/teams`)),
    get(ref(db, `rooms/${code}/game`)),
  ]);

  if (!metaSnap.exists()) {
    throw new Error(`Sala "${code}" não encontrada.`);
  }

  const players = playersSnap.val() || {};
  const existing = players[user.uid];
  const phase = gameSnap.val()?.phase || PHASES.LOBBY;

  if (existing) {
    await update(ref(db, `rooms/${code}/players/${user.uid}`), {
      name: profile.name.trim() || existing.name,
      avatarIcon: profile.avatarIcon || existing.avatarIcon,
      avatarColor: profile.avatarColor || existing.avatarColor,
      online: true,
    });
    return code;
  }

  // Late join while match is in progress -> Spectator mode!
  if (phase !== PHASES.LOBBY) {
    await set(ref(db, `rooms/${code}/players/${user.uid}`), {
      id: user.uid,
      name: profile.name.trim(),
      avatarIcon: profile.avatarIcon,
      avatarColor: profile.avatarColor,
      teamId: null,
      role: 'spectator',
      pendingJoin: false,
      online: true,
      joinedAt: Date.now(),
    });
    return code;
  }

  const activePlayers = getActivePlayersList(players);
  if (activePlayers.length >= MAX_PLAYERS) {
    throw new Error(`A sala atingiu o limite máximo de ${MAX_PLAYERS} jogadores.`);
  }

  const teams = teamsSnap.val() || createInitialTeams();
  const teamIds = Object.keys(teams);
  const counts = {};
  teamIds.forEach((tid) => (counts[tid] = 0));
  activePlayers.forEach((p) => {
    if (p.teamId && counts[p.teamId] !== undefined) counts[p.teamId]++;
  });
  const smallestTeam = teamIds.sort((a, b) => counts[a] - counts[b])[0] || 'team_1';

  await set(ref(db, `rooms/${code}/players/${user.uid}`), {
    id: user.uid,
    name: profile.name.trim(),
    avatarIcon: profile.avatarIcon,
    avatarColor: profile.avatarColor,
    teamId: smallestTeam,
    role: 'player',
    online: true,
    joinedAt: Date.now(),
  });

  return code;
}

export async function requestSpectatorJoinNextRound(roomCode, uid, teams, players) {
  const code = roomCode.toUpperCase();
  const activePlayers = getActivePlayersList(players);
  if (activePlayers.length >= MAX_PLAYERS) {
    throw new Error(`A partida já atingiu o limite de ${MAX_PLAYERS} jogadores.`);
  }
  const teamIds = Object.keys(teams || {});
  const counts = {};
  teamIds.forEach((tid) => (counts[tid] = 0));
  activePlayers.forEach((p) => {
    if (p.teamId && counts[p.teamId] !== undefined) counts[p.teamId]++;
  });
  const smallestTeam = teamIds.sort((a, b) => counts[a] - counts[b])[0] || 'team_1';

  await update(ref(db, `rooms/${code}/players/${uid}`), {
    pendingJoin: true,
    teamId: smallestTeam,
  });
}

export async function leaveRoom(roomCode, uid, isHost, players) {
  const code = roomCode.toUpperCase();
  const otherOnline = Object.values(players || {})
    .filter((p) => p.id !== uid && p.online !== false)
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));

  const updates = {};
  updates[`rooms/${code}/players/${uid}/online`] = false;
  if (isHost && otherOnline.length > 0) {
    updates[`rooms/${code}/meta/hostId`] = otherOnline[0].id;
  }
  await update(ref(db), updates);
}

export async function updateRoomSettings(roomCode, partialSettings) {
  const code = roomCode.toUpperCase();
  await update(ref(db, `rooms/${code}/settings`), partialSettings);
}

export async function addTeam(roomCode, currentTeams) {
  const code = roomCode.toUpperCase();
  const count = Object.keys(currentTeams || {}).length;
  if (count >= 4) return;
  const preset = TEAM_COLOR_PRESETS[count] || TEAM_COLOR_PRESETS[0];
  const id = `team_${Date.now().toString(36).slice(-4)}`;
  await set(ref(db, `rooms/${code}/teams/${id}`), {
    ...preset,
    id,
    name: preset.name,
  });
}

export async function renameTeam(roomCode, teamId, newName) {
  const code = roomCode.toUpperCase();
  await update(ref(db, `rooms/${code}/teams/${teamId}`), {
    name: newName.trim() || 'Equipe',
  });
}

export async function removeTeam(roomCode, teamId, currentTeams, players) {
  const code = roomCode.toUpperCase();
  const remainingTeamIds = Object.keys(currentTeams || {}).filter((id) => id !== teamId);
  if (remainingTeamIds.length < 2) return;

  const updates = {};
  updates[`rooms/${code}/teams/${teamId}`] = null;
  let idx = 0;
  Object.values(players || {}).forEach((p) => {
    if (p.teamId === teamId) {
      updates[`rooms/${code}/players/${p.id}/teamId`] = remainingTeamIds[idx % remainingTeamIds.length];
      idx++;
    }
  });
  await update(ref(db), updates);
}

export async function movePlayerToTeam(roomCode, playerId, teamId) {
  const code = roomCode.toUpperCase();
  await update(ref(db, `rooms/${code}/players/${playerId}`), {
    teamId,
    role: 'player',
    pendingJoin: false,
  });
}

export async function shuffleTeams(roomCode, teams, players) {
  const code = roomCode.toUpperCase();
  const teamIds = Object.keys(teams || {});
  if (teamIds.length < 2) return;
  const shuffledPlayers = shuffleArray(getActivePlayersList(players));
  const updates = {};
  shuffledPlayers.forEach((p, idx) => {
    updates[`rooms/${code}/players/${p.id}/teamId`] = teamIds[idx % teamIds.length];
  });
  await update(ref(db), updates);
}

// ==================== REACTIONS ====================

export async function sendReaction(roomCode, emoji, senderName) {
  const code = roomCode.toUpperCase();
  await set(ref(db, `rooms/${code}/reactions/latest`), {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    emoji,
    senderName,
    timestamp: Date.now(),
  });
}

// ==================== DRAFT START ====================

export async function startMatchDraft(roomCode, room, combinedCards) {
  const code = roomCode.toUpperCase();
  const { settings, players, teams } = room;
  const activePlayers = getActivePlayersList(players);
  const playerCount = activePlayers.length;

  const activePlayersMap = {};
  activePlayers.forEach((p) => (activePlayersMap[p.id] = p));

  const required = getRequiredCardsCount(settings.mode, playerCount);
  if (combinedCards.length < required) {
    throw new Error(
      `Baralho insuficiente: são necessárias ${required} cartas para ${playerCount} jogadores, mas há apenas ${combinedCards.length}.`
    );
  }

  const shuffled = shuffleArray(combinedCards);
  let cursor = 0;

  const updates = {};
  updates[`rooms/${code}/draftSubmissions`] = null;
  updates[`rooms/${code}/lightning`] = null;
  updates[`rooms/${code}/turn`] = null;
  updates[`rooms/${code}/stats`] = {
    guessedByPlayer: {},
    guessedInR3ByPlayer: {},
    foulsByPlayer: {},
    lightningWinsByPlayer: {},
  };

  if (settings.mode === GAME_MODES.TEAMS) {
    const turnOrder = buildInterleavedTurnOrder(teams, activePlayersMap);
    const draftStatus = {};
    turnOrder.forEach((uid) => {
      const hand = shuffled.slice(cursor, cursor + 8);
      cursor += 8;
      updates[`rooms/${code}/private/${uid}/draftHand`] = hand;
      draftStatus[uid] = false;
    });
    updates[`rooms/${code}/draftStatus`] = draftStatus;

    const lightningDeck = shuffled.slice(cursor, cursor + playerCount);
    cursor += playerCount;
    const reserveDeck = shuffled.slice(cursor, cursor + 36);

    const teamScores = {};
    Object.keys(teams || {}).forEach((tid) => {
      teamScores[tid] = { r1: 0, r2: 0, relampago: 0, r3: 0, desempate: 0 };
    });

    updates[`rooms/${code}/scores`] = { teams: teamScores, players: {} };
    updates[`rooms/${code}/secretState`] = {
      mainDeck: [],
      playerHands: {},
      drawPile: [],
      tempPile: [],
      turnHistory: [],
      currentCard: null,
      lightningDeck,
      reserveDeck,
    };
    updates[`rooms/${code}/game`] = {
      phase: PHASES.DRAFT,
      turnOrder,
      turnIndex: 0,
      lastR2TurnIndex: 0,
      remainingCount: 0,
      drawPileCount: 0,
      tempPileCount: 0,
      totalMainDeckCount: playerCount * 5,
      tiedLeaderIds: [],
      lastEvent: null,
    };
  } else {
    const turnOrder = buildFfaTurnOrder(activePlayersMap);
    const cardsPerPlayer = 5 + (playerCount - 1);
    const draftStatus = {};

    turnOrder.forEach((uid) => {
      const hand = shuffled.slice(cursor, cursor + cardsPerPlayer);
      cursor += cardsPerPlayer;
      updates[`rooms/${code}/private/${uid}/draftHand`] = hand;
      draftStatus[uid] = false;
    });
    updates[`rooms/${code}/draftStatus`] = draftStatus;

    const reserveDeck = shuffled.slice(cursor, cursor + 36);
    const playerScores = {};
    turnOrder.forEach((uid) => {
      playerScores[uid] = { r1: 0, r2: 0, r3: 0, desempate: 0 };
    });

    updates[`rooms/${code}/scores`] = { teams: {}, players: playerScores };
    updates[`rooms/${code}/secretState`] = {
      mainDeck: [],
      ffaHands: {},
      drawPile: [],
      tempPile: [],
      turnHistory: [],
      currentCard: null,
      reserveDeck,
    };
    updates[`rooms/${code}/game`] = {
      phase: PHASES.DRAFT_FFA,
      turnOrder,
      turnIndex: 0,
      ffaRoundStartIndex: 0,
      ffaTurnsCompletedInRound: 0,
      remainingCount: 0,
      drawPileCount: 0,
      tempPileCount: 0,
      totalMainDeckCount: playerCount * (cardsPerPlayer - 2),
      tiedLeaderIds: [],
      lastEvent: null,
    };
  }

  await update(ref(db), updates);
}

export async function submitDraftSelection(roomCode, uid, selectedCards) {
  const code = roomCode.toUpperCase();
  const updates = {};
  updates[`rooms/${code}/draftSubmissions/${uid}`] = selectedCards;
  updates[`rooms/${code}/draftStatus/${uid}`] = true;
  await update(ref(db), updates);
}

export async function finalizeDraftAndStartRound1(roomCode, room) {
  const code = roomCode.toUpperCase();
  const { settings, game, teams, players } = room;
  const [subSnap, secretSnap] = await Promise.all([
    get(ref(db, `rooms/${code}/draftSubmissions`)),
    get(ref(db, `rooms/${code}/secretState`)),
  ]);
  const submissions = subSnap.val() || {};
  const secret = secretSnap.val() || {};

  const turnOrder = game.turnOrder || [];
  let allSelectedCards = [];
  const ffaHands = {};
  const ffaCounts = {};

  turnOrder.forEach((uid) => {
    const cards = submissions[uid] || [];
    allSelectedCards.push(...cards);
    if (settings.mode === GAME_MODES.FFA) {
      ffaHands[uid] = shuffleArray(cards);
      ffaCounts[uid] = cards.length;
    }
  });

  const updates = {};

  if (settings.mode === GAME_MODES.TEAMS) {
    // Uneven teams balancing: top up mainDeck so every team gets the exact same number of cards!
    let reserveDeck = [...(secret.reserveDeck || [])];
    const uneven = getUnevenTeamInfo(teams, players);
    const activeTeamCount = Object.keys(teams || {}).filter((tid) =>
      turnOrder.some((uid) => players?.[uid]?.teamId === tid)
    ).length;

    if (uneven.isUneven && settings.balanceUnevenTeams !== false && activeTeamCount >= 2) {
      const targetTotal = uneven.cardsPerTeam * activeTeamCount;
      const neededExtra = Math.max(0, targetTotal - allSelectedCards.length);
      if (neededExtra > 0 && reserveDeck.length >= neededExtra) {
        allSelectedCards = [...allSelectedCards, ...reserveDeck.slice(0, neededExtra)];
        reserveDeck = reserveDeck.slice(neededExtra);
        updates[`rooms/${code}/secretState/reserveDeck`] = reserveDeck;
      }
    }

    const shuffledMain = shuffleArray(allSelectedCards);
    const { hands: playerHands, counts: playerHandCounts, total } = dealHandsForRound(
      shuffledMain,
      turnOrder,
      settings,
      teams,
      players
    );
    const firstPlayerId = turnOrder[0];
    const firstHand = playerHands[firstPlayerId] || [];

    updates[`rooms/${code}/secretState/mainDeck`] = shuffledMain;
    updates[`rooms/${code}/secretState/playerHands`] = playerHands;
    updates[`rooms/${code}/secretState/drawPile`] = firstHand;
    updates[`rooms/${code}/secretState/tempPile`] = [];
    updates[`rooms/${code}/secretState/turnHistory`] = [];
    updates[`rooms/${code}/secretState/currentCard`] = null;
    updates[`rooms/${code}/game/phase`] = PHASES.RODADA_1;
    updates[`rooms/${code}/game/turnIndex`] = 0;
    updates[`rooms/${code}/game/playerHandCounts`] = playerHandCounts;
    updates[`rooms/${code}/game/activeHandCount`] = firstHand.length;
    updates[`rooms/${code}/game/remainingCount`] = total;
    updates[`rooms/${code}/game/drawPileCount`] = firstHand.length;
    updates[`rooms/${code}/game/tempPileCount`] = 0;
    updates[`rooms/${code}/game/totalMainDeckCount`] = total;
    updates[`rooms/${code}/turn`] = {
      activePlayerId: firstPlayerId,
      status: 'WAITING',
      turnEndTime: null,
      pausedRemainingMs: null,
      turnGuessedCount: 0,
      turnPassedCount: 0,
      publicHistory: [],
    };
  } else {
    const shuffledMain = shuffleArray(allSelectedCards);
    const firstPlayerId = turnOrder[0];
    const firstHand = ffaHands[firstPlayerId] || [];

    updates[`rooms/${code}/secretState/mainDeck`] = shuffledMain;
    updates[`rooms/${code}/secretState/ffaHands`] = ffaHands;
    updates[`rooms/${code}/secretState/drawPile`] = firstHand;
    updates[`rooms/${code}/secretState/tempPile`] = [];
    updates[`rooms/${code}/secretState/turnHistory`] = [];
    updates[`rooms/${code}/secretState/currentCard`] = null;
    updates[`rooms/${code}/game/phase`] = PHASES.FFA_RODADA_1;
    updates[`rooms/${code}/game/turnIndex`] = 0;
    updates[`rooms/${code}/game/ffaRoundStartIndex`] = 0;
    updates[`rooms/${code}/game/ffaTurnsCompletedInRound`] = 0;
    updates[`rooms/${code}/game/playerHandCounts`] = ffaCounts;
    updates[`rooms/${code}/game/activeHandCount`] = firstHand.length;
    updates[`rooms/${code}/game/remainingCount`] = firstHand.length;
    updates[`rooms/${code}/game/drawPileCount`] = firstHand.length;
    updates[`rooms/${code}/game/tempPileCount`] = 0;
    updates[`rooms/${code}/game/totalMainDeckCount`] = shuffledMain.length;
    updates[`rooms/${code}/turn`] = {
      activePlayerId: firstPlayerId,
      status: 'WAITING',
      turnEndTime: null,
      pausedRemainingMs: null,
      turnGuessedCount: 0,
      turnPassedCount: 0,
      publicHistory: [],
    };
  }

  updates[`rooms/${code}/draftSubmissions`] = null;
  turnOrder.forEach((uid) => {
    updates[`rooms/${code}/private/${uid}/draftHand`] = null;
  });

  await update(ref(db), updates);
}

// ==================== ACTIVE TURN ENGINE ====================

export function getEffectiveTurnDuration(settings, teams, players, activePlayerId) {
  const base = settings?.turnDuration || 30;
  if (settings?.mode === GAME_MODES.TEAMS && settings?.balanceUnevenTeams !== false) {
    const uneven = getUnevenTeamInfo(teams, players);
    const teamId = players?.[activePlayerId]?.teamId;
    if (uneven.isUneven && teamId && uneven.smallerTeamIds.includes(teamId)) {
      return base + uneven.extraBonusSeconds;
    }
  }
  return base;
}

export async function startActiveTurn(roomCode, room, serverOffset) {
  const code = roomCode.toUpperCase();
  const { settings, turn, teams, players } = room;
  const secretSnap = await get(ref(db, `rooms/${code}/secretState`));
  const secret = secretSnap.val() || {};

  const handsMap =
    settings.mode === GAME_MODES.FFA ? secret.ffaHands : secret.playerHands;
  const activeHand = handsMap?.[turn.activePlayerId] || secret.drawPile || [];
  const drawPile = shuffleArray(activeHand);

  if (drawPile.length === 0) {
    await finalizeTurnAndAdvance(roomCode, room, [], [], null, 'Sem cartas restantes neste turno.');
    return;
  }

  const [firstCard, ...restDraw] = drawPile;
  const effectiveSec = getEffectiveTurnDuration(settings, teams, players, turn.activePlayerId);
  const turnEndTime = Date.now() + serverOffset + effectiveSec * 1000;

  const updates = {};
  updates[`rooms/${code}/secretState/currentCard`] = firstCard;
  updates[`rooms/${code}/secretState/drawPile`] = restDraw;
  updates[`rooms/${code}/secretState/tempPile`] = [];
  updates[`rooms/${code}/secretState/turnHistory`] = [];
  updates[`rooms/${code}/game/drawPileCount`] = restDraw.length;
  updates[`rooms/${code}/game/tempPileCount`] = 0;
  updates[`rooms/${code}/game/activeHandCount`] = restDraw.length + 1;
  updates[`rooms/${code}/game/lastEvent`] = null;
  updates[`rooms/${code}/turn`] = {
    activePlayerId: turn.activePlayerId,
    status: 'ACTIVE',
    turnEndTime,
    effectiveDurationSec: effectiveSec,
    pausedRemainingMs: null,
    turnGuessedCount: 0,
    turnPassedCount: 0,
    publicHistory: [],
  };

  await update(ref(db), updates);
}

function buildPublicHistory(turnHistory, fieldName) {
  return (turnHistory || []).map((item) => ({
    cardId: item.card?.id || '',
    outcome: item.outcome,
    label: item.outcome === 'guessed' ? item.card?.[fieldName] || 'Carta' : 'Carta oculta',
    guesserUid: item.guesserUid || null,
  }));
}

async function enterTurnReviewOrAdvance(roomCode, room, drawPile, tempPile, currentCard, turnHistory, eventMessage) {
  const code = roomCode.toUpperCase();
  const { settings, game, turn } = room;

  // If no cards were acted on (e.g. timer ran out on the very first card), skip review screen
  if (!turnHistory || turnHistory.length === 0) {
    await finalizeTurnAndAdvance(roomCode, room, drawPile, tempPile, currentCard, eventMessage);
    return;
  }

  const fieldName = getActiveCategoryField(settings, game.phase);
  const updates = {};
  updates[`rooms/${code}/secretState/currentCard`] = currentCard || null;
  updates[`rooms/${code}/secretState/drawPile`] = drawPile;
  updates[`rooms/${code}/secretState/tempPile`] = tempPile;
  updates[`rooms/${code}/secretState/turnHistory`] = turnHistory;
  updates[`rooms/${code}/turn/status`] = 'REVIEW';
  updates[`rooms/${code}/turn/turnEndTime`] = null;
  updates[`rooms/${code}/turn/pausedRemainingMs`] = null;
  updates[`rooms/${code}/turn/publicHistory`] = buildPublicHistory(turnHistory, fieldName);
  if (eventMessage) {
    updates[`rooms/${code}/game/lastEvent`] = { message: eventMessage, timestamp: Date.now() };
  }

  await update(ref(db), updates);
}

async function finalizeTurnAndAdvance(roomCode, room, drawPile, tempPile, currentCard, eventMessage = null) {
  const code = roomCode.toUpperCase();
  const { settings, game, turn, teams, players, scores } = room;
  const turnOrder = game.turnOrder || [];
  const activeUid = turn?.activePlayerId;
  const updates = {};

  if (settings.mode === GAME_MODES.TEAMS) {
    const myRemaining = [...(drawPile || []), ...(tempPile || [])];
    if (currentCard) myRemaining.push(currentCard);
    const reshuffledMine = shuffleArray(myRemaining);

    const handCounts = { ...(game.playerHandCounts || {}) };
    if (activeUid) {
      handCounts[activeUid] = reshuffledMine.length;
      updates[`rooms/${code}/secretState/playerHands/${activeUid}`] = reshuffledMine;
    }

    const totalRemaining = turnOrder.reduce((sum, uid) => sum + (handCounts[uid] || 0), 0);

    updates[`rooms/${code}/secretState/currentCard`] = null;
    updates[`rooms/${code}/secretState/drawPile`] = [];
    updates[`rooms/${code}/secretState/tempPile`] = [];
    updates[`rooms/${code}/secretState/turnHistory`] = [];
    updates[`rooms/${code}/game/playerHandCounts`] = handCounts;
    updates[`rooms/${code}/game/remainingCount`] = totalRemaining;
    updates[`rooms/${code}/game/tempPileCount`] = 0;

    if (totalRemaining === 0) {
      const nextStartIndex = (game.turnIndex + 1) % turnOrder.length;
      updates[`rooms/${code}/game/activeHandCount`] = 0;
      updates[`rooms/${code}/game/drawPileCount`] = 0;
      updates[`rooms/${code}/turn`] = {
        activePlayerId: turnOrder[nextStartIndex],
        status: 'WAITING',
        turnEndTime: null,
        pausedRemainingMs: null,
        turnGuessedCount: 0,
        turnPassedCount: 0,
        publicHistory: [],
      };

      if (game.phase === PHASES.RODADA_1) {
        updates[`rooms/${code}/game/phase`] = PHASES.PLACAR_1;
        updates[`rooms/${code}/game/turnIndex`] = nextStartIndex;
      } else if (game.phase === PHASES.RODADA_2) {
        updates[`rooms/${code}/game/phase`] = PHASES.PLACAR_2;
        updates[`rooms/${code}/game/lastR2TurnIndex`] = game.turnIndex;
        updates[`rooms/${code}/game/turnIndex`] = nextStartIndex;
      } else if (game.phase === PHASES.RODADA_3) {
        const latestScoresSnap = await get(ref(db, `rooms/${code}/scores`));
        const standings = computeTeamTotals(teams, latestScoresSnap.val() || scores);
        const tied = getTiedLeaderIds(standings);
        updates[`rooms/${code}/game/tiedLeaderIds`] = tied;
        updates[`rooms/${code}/game/phase`] = PHASES.PLACAR_FINAL;
      }

      if (eventMessage) {
        updates[`rooms/${code}/game/lastEvent`] = { message: eventMessage, timestamp: Date.now() };
      }
      await update(ref(db), updates);
      return;
    }

    let nextTurnIndex = (game.turnIndex + 1) % turnOrder.length;
    for (let step = 0; step < turnOrder.length; step++) {
      const candidateIdx = (game.turnIndex + 1 + step) % turnOrder.length;
      const candidateUid = turnOrder[candidateIdx];
      if ((handCounts[candidateUid] || 0) > 0) {
        nextTurnIndex = candidateIdx;
        break;
      }
    }
    const nextPlayerId = turnOrder[nextTurnIndex];
    const nextHandCount = handCounts[nextPlayerId] || 0;

    updates[`rooms/${code}/game/turnIndex`] = nextTurnIndex;
    updates[`rooms/${code}/game/activeHandCount`] = nextHandCount;
    updates[`rooms/${code}/game/drawPileCount`] = nextHandCount;
    if (eventMessage) {
      updates[`rooms/${code}/game/lastEvent`] = { message: eventMessage, timestamp: Date.now() };
    }
    updates[`rooms/${code}/turn`] = {
      activePlayerId: nextPlayerId,
      status: 'WAITING',
      turnEndTime: null,
      pausedRemainingMs: null,
      turnGuessedCount: 0,
      turnPassedCount: 0,
      publicHistory: [],
    };

    await update(ref(db), updates);
    return;
  }

  // FFA MODE: Each player gets 1 turn per round
  const completedTurns = (game.ffaTurnsCompletedInRound || 0) + 1;
  const nextTurnIndex = (game.turnIndex + 1) % turnOrder.length;
  const nextPlayerId = turnOrder[nextTurnIndex];

  updates[`rooms/${code}/secretState/currentCard`] = null;
  updates[`rooms/${code}/secretState/drawPile`] = [];
  updates[`rooms/${code}/secretState/tempPile`] = [];
  updates[`rooms/${code}/secretState/turnHistory`] = [];

  if (completedTurns >= turnOrder.length) {
    updates[`rooms/${code}/game/ffaTurnsCompletedInRound`] = completedTurns;
    updates[`rooms/${code}/game/remainingCount`] = 0;
    updates[`rooms/${code}/game/activeHandCount`] = 0;
    updates[`rooms/${code}/game/drawPileCount`] = 0;
    updates[`rooms/${code}/game/tempPileCount`] = 0;
    updates[`rooms/${code}/turn`] = {
      activePlayerId: turnOrder[0],
      status: 'WAITING',
      turnEndTime: null,
      pausedRemainingMs: null,
      turnGuessedCount: 0,
      turnPassedCount: 0,
      publicHistory: [],
    };

    if (game.phase === PHASES.FFA_RODADA_1) {
      updates[`rooms/${code}/game/phase`] = PHASES.FFA_PLACAR_1;
    } else if (game.phase === PHASES.FFA_RODADA_2) {
      updates[`rooms/${code}/game/phase`] = PHASES.FFA_PLACAR_2;
    } else {
      const latestScoresSnap = await get(ref(db, `rooms/${code}/scores`));
      const standings = computeFfaTotals(players, latestScoresSnap.val() || scores);
      const tied = getTiedLeaderIds(standings);
      updates[`rooms/${code}/game/tiedLeaderIds`] = tied;
      updates[`rooms/${code}/game/phase`] = PHASES.PLACAR_FINAL;
    }
  } else {
    const secretSnap = await get(ref(db, `rooms/${code}/secretState/ffaHands/${nextPlayerId}`));
    const nextHand = secretSnap.val() || [];
    updates[`rooms/${code}/game/ffaTurnsCompletedInRound`] = completedTurns;
    updates[`rooms/${code}/game/turnIndex`] = nextTurnIndex;
    updates[`rooms/${code}/game/remainingCount`] = nextHand.length;
    updates[`rooms/${code}/game/activeHandCount`] = nextHand.length;
    updates[`rooms/${code}/game/drawPileCount`] = nextHand.length;
    updates[`rooms/${code}/game/tempPileCount`] = 0;
    updates[`rooms/${code}/turn`] = {
      activePlayerId: nextPlayerId,
      status: 'WAITING',
      turnEndTime: null,
      pausedRemainingMs: null,
      turnGuessedCount: 0,
      turnPassedCount: 0,
      publicHistory: [],
    };
  }

  if (eventMessage) {
    updates[`rooms/${code}/game/lastEvent`] = { message: eventMessage, timestamp: Date.now() };
  }
  await update(ref(db), updates);
}

export async function handleCardCorrect(roomCode, room, secretState, guesserUid = null) {
  const code = roomCode.toUpperCase();
  const { settings, game, turn, players, scores, stats } = room;
  const roundKey = getScoreRoundKey(game.phase);
  const activeUid = turn.activePlayerId;

  const drawPile = [...(secretState?.drawPile || [])];
  const tempPile = [...(secretState?.tempPile || [])];
  const currentCard = secretState?.currentCard || null;
  const turnHistory = [...(secretState?.turnHistory || [])];

  if (currentCard) {
    turnHistory.push({
      card: currentCard,
      outcome: 'guessed',
      guesserUid: guesserUid || null,
    });
  }

  // Update score & stats
  const scoreUpdates = {};
  if (settings.mode === GAME_MODES.TEAMS) {
    const activeTeamId = players[activeUid]?.teamId;
    if (activeTeamId) {
      const currentVal = scores?.teams?.[activeTeamId]?.[roundKey] || 0;
      scoreUpdates[`rooms/${code}/scores/teams/${activeTeamId}/${roundKey}`] = currentVal + 1;
    }
  } else {
    const giverVal = scores?.players?.[activeUid]?.[roundKey] || 0;
    scoreUpdates[`rooms/${code}/scores/players/${activeUid}/${roundKey}`] = giverVal + 1;
    if (guesserUid && guesserUid !== activeUid) {
      const guesserVal = scores?.players?.[guesserUid]?.[roundKey] || 0;
      scoreUpdates[`rooms/${code}/scores/players/${guesserUid}/${roundKey}`] = guesserVal + 1;
    }
  }

  scoreUpdates[`rooms/${code}/stats/guessedByPlayer/${activeUid}`] =
    (stats?.guessedByPlayer?.[activeUid] || 0) + 1;
  if (game.phase === PHASES.RODADA_3) {
    scoreUpdates[`rooms/${code}/stats/guessedInR3ByPlayer/${activeUid}`] =
      (stats?.guessedInR3ByPlayer?.[activeUid] || 0) + 1;
  }

  await update(ref(db), scoreUpdates);

  if (drawPile.length > 0) {
    const [nextCard, ...restDraw] = drawPile;
    const myRemainingCount = restDraw.length + tempPile.length + 1;
    const fieldName = getActiveCategoryField(settings, game.phase);
    const updates = {};
    updates[`rooms/${code}/secretState/currentCard`] = nextCard;
    updates[`rooms/${code}/secretState/drawPile`] = restDraw;
    updates[`rooms/${code}/secretState/turnHistory`] = turnHistory;
    updates[`rooms/${code}/game/drawPileCount`] = restDraw.length;
    updates[`rooms/${code}/game/tempPileCount`] = tempPile.length;
    updates[`rooms/${code}/game/activeHandCount`] = myRemainingCount;
    updates[`rooms/${code}/turn/turnGuessedCount`] = (turn.turnGuessedCount || 0) + 1;
    updates[`rooms/${code}/turn/publicHistory`] = buildPublicHistory(turnHistory, fieldName);

    if (settings.mode === GAME_MODES.TEAMS) {
      const handCounts = { ...(game.playerHandCounts || {}), [activeUid]: myRemainingCount };
      const totalRemaining = (game.turnOrder || []).reduce(
        (sum, uid) => sum + (handCounts[uid] || 0),
        0
      );
      updates[`rooms/${code}/secretState/playerHands/${activeUid}`] = [
        nextCard,
        ...restDraw,
        ...tempPile,
      ];
      updates[`rooms/${code}/game/playerHandCounts`] = handCounts;
      updates[`rooms/${code}/game/remainingCount`] = totalRemaining;
    } else {
      updates[`rooms/${code}/game/remainingCount`] = myRemainingCount;
    }

    await update(ref(db), updates);
  } else {
    const msg =
      tempPile.length > 0
        ? 'Cartas do turno esgotadas! Revise seu turno abaixo.'
        : 'Todas as cartas da sua mão foram acertadas! Revise seu turno abaixo.';
    await enterTurnReviewOrAdvance(roomCode, room, [], tempPile, null, turnHistory, msg);
  }
}

export async function handleCardPass(roomCode, room, secretState, isFoul = false) {
  const code = roomCode.toUpperCase();
  const { settings, game, turn, players, scores, stats } = room;
  const activeUid = turn.activePlayerId;
  const roundKey = getScoreRoundKey(game.phase);

  const drawPile = [...(secretState?.drawPile || [])];
  const tempPile = [...(secretState?.tempPile || [])];
  const currentCard = secretState?.currentCard || null;
  const turnHistory = [...(secretState?.turnHistory || [])];

  if (isFoul) {
    const penaltyUpdates = {};
    if (settings.mode === GAME_MODES.TEAMS) {
      const activeTeamId = players[activeUid]?.teamId;
      if (activeTeamId) {
        const currentVal = scores?.teams?.[activeTeamId]?.[roundKey] || 0;
        penaltyUpdates[`rooms/${code}/scores/teams/${activeTeamId}/${roundKey}`] = currentVal - 1;
      }
    } else {
      const currentVal = scores?.players?.[activeUid]?.[roundKey] || 0;
      penaltyUpdates[`rooms/${code}/scores/players/${activeUid}/${roundKey}`] = currentVal - 1;
    }
    penaltyUpdates[`rooms/${code}/stats/foulsByPlayer/${activeUid}`] =
      (stats?.foulsByPlayer?.[activeUid] || 0) + 1;
    await update(ref(db), penaltyUpdates);
  }

  if (currentCard) {
    tempPile.push(currentCard);
    turnHistory.push({
      card: currentCard,
      outcome: isFoul ? 'foul' : 'passed',
      guesserUid: null,
    });
  }

  if (drawPile.length > 0) {
    const [nextCard, ...restDraw] = drawPile;
    const myRemainingCount = restDraw.length + tempPile.length + 1;
    const fieldName = getActiveCategoryField(settings, game.phase);
    const updates = {};
    updates[`rooms/${code}/secretState/currentCard`] = nextCard;
    updates[`rooms/${code}/secretState/drawPile`] = restDraw;
    updates[`rooms/${code}/secretState/tempPile`] = tempPile;
    updates[`rooms/${code}/secretState/turnHistory`] = turnHistory;
    updates[`rooms/${code}/game/drawPileCount`] = restDraw.length;
    updates[`rooms/${code}/game/tempPileCount`] = tempPile.length;
    updates[`rooms/${code}/game/activeHandCount`] = myRemainingCount;
    updates[`rooms/${code}/turn/turnPassedCount`] = isFoul
      ? turn.turnPassedCount || 0
      : (turn.turnPassedCount || 0) + 1;
    updates[`rooms/${code}/turn/publicHistory`] = buildPublicHistory(turnHistory, fieldName);
    if (isFoul) {
      updates[`rooms/${code}/game/lastEvent`] = {
        message: 'Falta! -1 ponto e carta passada sem encerrar o turno.',
        timestamp: Date.now(),
      };
    }
    await update(ref(db), updates);
  } else {
    const msg = isFoul
      ? 'Falta (-1 pt) na última carta do turno! Revise seu turno abaixo.'
      : 'Cartas do turno acabaram! Revise seu turno abaixo.';
    await enterTurnReviewOrAdvance(roomCode, room, [], tempPile, null, turnHistory, msg);
  }
}

export async function undoLastCardAction(roomCode, room, secretState) {
  const code = roomCode.toUpperCase();
  const { settings, game, turn, players, scores, stats } = room;
  const activeUid = turn.activePlayerId;
  const roundKey = getScoreRoundKey(game.phase);

  const turnHistory = [...(secretState?.turnHistory || [])];
  if (turnHistory.length === 0) return;

  const last = turnHistory.pop();
  const currentCard = secretState?.currentCard || null;
  const drawPile = [...(secretState?.drawPile || [])];
  const tempPile = [...(secretState?.tempPile || [])];

  // Push current card back on top of drawPile, restore last.card as currentCard
  if (currentCard) {
    drawPile.unshift(currentCard);
  }
  if (last.outcome === 'passed' || last.outcome === 'foul') {
    const idx = tempPile.findIndex((c) => (c._uid || c.id) === (last.card._uid || last.card.id));
    if (idx >= 0) tempPile.splice(idx, 1);
  }

  const updates = {};

  // Revert score & stats
  if (last.outcome === 'guessed') {
    if (settings.mode === GAME_MODES.TEAMS) {
      const activeTeamId = players[activeUid]?.teamId;
      if (activeTeamId) {
        const cur = scores?.teams?.[activeTeamId]?.[roundKey] || 0;
        updates[`rooms/${code}/scores/teams/${activeTeamId}/${roundKey}`] = cur - 1;
      }
    } else {
      const gCur = scores?.players?.[activeUid]?.[roundKey] || 0;
      updates[`rooms/${code}/scores/players/${activeUid}/${roundKey}`] = gCur - 1;
      if (last.guesserUid && last.guesserUid !== activeUid) {
        const pCur = scores?.players?.[last.guesserUid]?.[roundKey] || 0;
        updates[`rooms/${code}/scores/players/${last.guesserUid}/${roundKey}`] = pCur - 1;
      }
    }
    updates[`rooms/${code}/stats/guessedByPlayer/${activeUid}`] = Math.max(
      0,
      (stats?.guessedByPlayer?.[activeUid] || 1) - 1
    );
    if (game.phase === PHASES.RODADA_3) {
      updates[`rooms/${code}/stats/guessedInR3ByPlayer/${activeUid}`] = Math.max(
        0,
        (stats?.guessedInR3ByPlayer?.[activeUid] || 1) - 1
      );
    }
    updates[`rooms/${code}/turn/turnGuessedCount`] = Math.max(0, (turn.turnGuessedCount || 1) - 1);
  } else if (last.outcome === 'foul') {
    if (settings.mode === GAME_MODES.TEAMS) {
      const activeTeamId = players[activeUid]?.teamId;
      if (activeTeamId) {
        const cur = scores?.teams?.[activeTeamId]?.[roundKey] || 0;
        updates[`rooms/${code}/scores/teams/${activeTeamId}/${roundKey}`] = cur + 1;
      }
    } else {
      const gCur = scores?.players?.[activeUid]?.[roundKey] || 0;
      updates[`rooms/${code}/scores/players/${activeUid}/${roundKey}`] = gCur + 1;
    }
    updates[`rooms/${code}/stats/foulsByPlayer/${activeUid}`] = Math.max(
      0,
      (stats?.foulsByPlayer?.[activeUid] || 1) - 1
    );
  } else if (last.outcome === 'passed') {
    updates[`rooms/${code}/turn/turnPassedCount`] = Math.max(0, (turn.turnPassedCount || 1) - 1);
  }

  const myRemainingCount = drawPile.length + tempPile.length + 1;
  const fieldName = getActiveCategoryField(settings, game.phase);
  updates[`rooms/${code}/secretState/currentCard`] = last.card;
  updates[`rooms/${code}/secretState/drawPile`] = drawPile;
  updates[`rooms/${code}/secretState/tempPile`] = tempPile;
  updates[`rooms/${code}/secretState/turnHistory`] = turnHistory;
  updates[`rooms/${code}/game/drawPileCount`] = drawPile.length;
  updates[`rooms/${code}/game/tempPileCount`] = tempPile.length;
  updates[`rooms/${code}/game/activeHandCount`] = myRemainingCount;
  updates[`rooms/${code}/turn/publicHistory`] = buildPublicHistory(turnHistory, fieldName);
  updates[`rooms/${code}/game/lastEvent`] = {
    message: 'Última ação desfeita!',
    timestamp: Date.now(),
  };

  if (settings.mode === GAME_MODES.TEAMS) {
    const handCounts = { ...(game.playerHandCounts || {}), [activeUid]: myRemainingCount };
    const totalRemaining = (game.turnOrder || []).reduce(
      (sum, uid) => sum + (handCounts[uid] || 0),
      0
    );
    updates[`rooms/${code}/secretState/playerHands/${activeUid}`] = [
      last.card,
      ...drawPile,
      ...tempPile,
    ];
    updates[`rooms/${code}/game/playerHandCounts`] = handCounts;
    updates[`rooms/${code}/game/remainingCount`] = totalRemaining;
  } else {
    updates[`rooms/${code}/game/remainingCount`] = myRemainingCount;
  }

  await update(ref(db), updates);
}

export async function handleTurnTimeUp(roomCode, room, secretState) {
  const drawPile = [...(secretState?.drawPile || [])];
  const tempPile = [...(secretState?.tempPile || [])];
  const currentCard = secretState?.currentCard || null;
  const turnHistory = [...(secretState?.turnHistory || [])];
  await enterTurnReviewOrAdvance(
    roomCode,
    room,
    drawPile,
    tempPile,
    currentCard,
    turnHistory,
    'Tempo esgotado! Revise as cartas do seu turno.'
  );
}

// Player reviews and toggles an item's outcome in their own turn review
export async function updateTurnReviewItem(roomCode, room, secretState, itemIndex, newOutcome) {
  const code = roomCode.toUpperCase();
  const { settings, game, turn, players, scores, stats } = room;
  const activeUid = turn.activePlayerId;
  const roundKey = getScoreRoundKey(game.phase);

  const turnHistory = [...(secretState?.turnHistory || [])];
  const item = turnHistory[itemIndex];
  if (!item || item.outcome === newOutcome) return;

  const oldOutcome = item.outcome;
  const tempPile = [...(secretState?.tempPile || [])];
  const cardKey = item.card._uid || item.card.id;

  // Score delta calculation: guessed=+1, passed=0, foul=-1
  const valMap = { guessed: 1, passed: 0, foul: -1 };
  const delta = (valMap[newOutcome] ?? 0) - (valMap[oldOutcome] ?? 0);

  // Update tempPile membership (guessed -> NOT in tempPile; passed/foul -> IN tempPile)
  const inTempIdx = tempPile.findIndex((c) => (c._uid || c.id) === cardKey);
  if (newOutcome === 'guessed' && inTempIdx >= 0) {
    tempPile.splice(inTempIdx, 1);
  } else if (newOutcome !== 'guessed' && inTempIdx < 0) {
    tempPile.push(item.card);
  }

  turnHistory[itemIndex] = { ...item, outcome: newOutcome };
  const fieldName = getActiveCategoryField(settings, game.phase);
  const updates = {};

  if (delta !== 0) {
    if (settings.mode === GAME_MODES.TEAMS) {
      const activeTeamId = players[activeUid]?.teamId;
      if (activeTeamId) {
        const cur = scores?.teams?.[activeTeamId]?.[roundKey] || 0;
        updates[`rooms/${code}/scores/teams/${activeTeamId}/${roundKey}`] = cur + delta;
      }
    } else {
      const cur = scores?.players?.[activeUid]?.[roundKey] || 0;
      updates[`rooms/${code}/scores/players/${activeUid}/${roundKey}`] = cur + delta;
      // Also adjust guesser if FFA card switched to/from guessed
      if (item.guesserUid && item.guesserUid !== activeUid) {
        const gDelta =
          (newOutcome === 'guessed' ? 1 : 0) - (oldOutcome === 'guessed' ? 1 : 0);
        if (gDelta !== 0) {
          const gCur = scores?.players?.[item.guesserUid]?.[roundKey] || 0;
          updates[`rooms/${code}/scores/players/${item.guesserUid}/${roundKey}`] = gCur + gDelta;
        }
      }
    }
  }

  // Adjust stats
  const guessedDelta = (newOutcome === 'guessed' ? 1 : 0) - (oldOutcome === 'guessed' ? 1 : 0);
  if (guessedDelta !== 0) {
    updates[`rooms/${code}/stats/guessedByPlayer/${activeUid}`] = Math.max(
      0,
      (stats?.guessedByPlayer?.[activeUid] || 0) + guessedDelta
    );
    if (game.phase === PHASES.RODADA_3) {
      updates[`rooms/${code}/stats/guessedInR3ByPlayer/${activeUid}`] = Math.max(
        0,
        (stats?.guessedInR3ByPlayer?.[activeUid] || 0) + guessedDelta
      );
    }
  }
  const foulDelta = (newOutcome === 'foul' ? 1 : 0) - (oldOutcome === 'foul' ? 1 : 0);
  if (foulDelta !== 0) {
    updates[`rooms/${code}/stats/foulsByPlayer/${activeUid}`] = Math.max(
      0,
      (stats?.foulsByPlayer?.[activeUid] || 0) + foulDelta
    );
  }

  updates[`rooms/${code}/secretState/tempPile`] = tempPile;
  updates[`rooms/${code}/secretState/turnHistory`] = turnHistory;
  updates[`rooms/${code}/turn/publicHistory`] = buildPublicHistory(turnHistory, fieldName);

  await update(ref(db), updates);
}

export async function confirmTurnReview(roomCode, room, secretState) {
  const code = roomCode.toUpperCase();
  let secret = secretState;
  if (!secret) {
    const snap = await get(ref(db, `rooms/${code}/secretState`));
    secret = snap.val() || {};
  }
  await finalizeTurnAndAdvance(
    roomCode,
    room,
    secret.drawPile || [],
    secret.tempPile || [],
    secret.currentCard || null,
    null
  );
}

// ==================== ROUND TRANSITIONS ====================

export async function startNextRoundFromScoreboard(roomCode, room) {
  const code = roomCode.toUpperCase();
  const { settings, game, teams, players } = room;
  const secretSnap = await get(ref(db, `rooms/${code}/secretState`));
  const secret = secretSnap.val() || {};
  const mainDeck = secret.mainDeck || [];
  let turnOrder = [...(game.turnOrder || [])];
  const updates = {};

  // Promote any late-joining spectators who opted in to join next round!
  const updatedPlayers = { ...(players || {}) };
  const pendingSpectators = Object.values(updatedPlayers).filter(
    (p) => p.role === 'spectator' && p.pendingJoin === true
  );
  if (pendingSpectators.length > 0) {
    pendingSpectators.forEach((sp) => {
      updatedPlayers[sp.id] = { ...sp, role: 'player', pendingJoin: false };
      updates[`rooms/${code}/players/${sp.id}/role`] = 'player';
      updates[`rooms/${code}/players/${sp.id}/pendingJoin`] = false;
    });
    const activeMap = {};
    getActivePlayersList(updatedPlayers).forEach((p) => (activeMap[p.id] = p));
    turnOrder =
      settings.mode === GAME_MODES.TEAMS
        ? buildInterleavedTurnOrder(teams, activeMap)
        : buildFfaTurnOrder(activeMap);
    updates[`rooms/${code}/game/turnOrder`] = turnOrder;
  }

  if (settings.mode === GAME_MODES.TEAMS) {
    if (game.phase === PHASES.PLACAR_1) {
      const { hands: playerHands, counts: playerHandCounts, total } = dealHandsForRound(
        mainDeck,
        turnOrder,
        settings,
        teams,
        updatedPlayers
      );
      const startIndex = game.turnIndex % turnOrder.length;
      const startUid = turnOrder[startIndex];
      const startHand = playerHands[startUid] || [];

      updates[`rooms/${code}/secretState/playerHands`] = playerHands;
      updates[`rooms/${code}/secretState/drawPile`] = startHand;
      updates[`rooms/${code}/secretState/tempPile`] = [];
      updates[`rooms/${code}/secretState/turnHistory`] = [];
      updates[`rooms/${code}/secretState/currentCard`] = null;
      updates[`rooms/${code}/game/phase`] = PHASES.RODADA_2;
      updates[`rooms/${code}/game/turnIndex`] = startIndex;
      updates[`rooms/${code}/game/playerHandCounts`] = playerHandCounts;
      updates[`rooms/${code}/game/activeHandCount`] = startHand.length;
      updates[`rooms/${code}/game/remainingCount`] = total;
      updates[`rooms/${code}/game/drawPileCount`] = startHand.length;
      updates[`rooms/${code}/game/tempPileCount`] = 0;
      updates[`rooms/${code}/game/lastEvent`] = null;
      updates[`rooms/${code}/turn`] = {
        activePlayerId: startUid,
        status: 'WAITING',
        turnEndTime: null,
        pausedRemainingMs: null,
        turnGuessedCount: 0,
        turnPassedCount: 0,
        publicHistory: [],
      };
    } else if (game.phase === PHASES.PLACAR_2) {
      updates[`rooms/${code}/game/phase`] = PHASES.PRE_RELAMPAGO;
      updates[`rooms/${code}/game/lastEvent`] = null;
    } else if (game.phase === PHASES.PLACAR_RELAMPAGO) {
      const { hands: playerHands, counts: playerHandCounts, total } = dealHandsForRound(
        mainDeck,
        turnOrder,
        settings,
        teams,
        updatedPlayers
      );
      const startIndex = ((game.lastR2TurnIndex ?? 0) + 1) % turnOrder.length;
      const startUid = turnOrder[startIndex];
      const startHand = playerHands[startUid] || [];

      updates[`rooms/${code}/secretState/playerHands`] = playerHands;
      updates[`rooms/${code}/secretState/drawPile`] = startHand;
      updates[`rooms/${code}/secretState/tempPile`] = [];
      updates[`rooms/${code}/secretState/turnHistory`] = [];
      updates[`rooms/${code}/secretState/currentCard`] = null;
      updates[`rooms/${code}/lightning`] = null;
      updates[`rooms/${code}/game/phase`] = PHASES.RODADA_3;
      updates[`rooms/${code}/game/turnIndex`] = startIndex;
      updates[`rooms/${code}/game/playerHandCounts`] = playerHandCounts;
      updates[`rooms/${code}/game/activeHandCount`] = startHand.length;
      updates[`rooms/${code}/game/remainingCount`] = total;
      updates[`rooms/${code}/game/drawPileCount`] = startHand.length;
      updates[`rooms/${code}/game/tempPileCount`] = 0;
      updates[`rooms/${code}/game/lastEvent`] = null;
      updates[`rooms/${code}/turn`] = {
        activePlayerId: startUid,
        status: 'WAITING',
        turnEndTime: null,
        pausedRemainingMs: null,
        turnGuessedCount: 0,
        turnPassedCount: 0,
        publicHistory: [],
      };
    }
  } else {
    // FFA: gather all cards, shuffle, redistribute equally, AND rotate starting player!
    const nextPhase = game.phase === PHASES.FFA_PLACAR_1 ? PHASES.FFA_RODADA_2 : PHASES.FFA_RODADA_3;
    const { hands: ffaHands, counts: ffaCounts } = dealHandsForRound(
      mainDeck,
      turnOrder,
      settings,
      teams,
      updatedPlayers
    );
    const nextRoundStart = ((game.ffaRoundStartIndex || 0) + 1) % turnOrder.length;
    const firstPlayerId = turnOrder[nextRoundStart];
    const firstHand = ffaHands[firstPlayerId] || [];

    updates[`rooms/${code}/secretState/ffaHands`] = ffaHands;
    updates[`rooms/${code}/secretState/drawPile`] = firstHand;
    updates[`rooms/${code}/secretState/tempPile`] = [];
    updates[`rooms/${code}/secretState/turnHistory`] = [];
    updates[`rooms/${code}/secretState/currentCard`] = null;
    updates[`rooms/${code}/game/phase`] = nextPhase;
    updates[`rooms/${code}/game/turnIndex`] = nextRoundStart;
    updates[`rooms/${code}/game/ffaRoundStartIndex`] = nextRoundStart;
    updates[`rooms/${code}/game/ffaTurnsCompletedInRound`] = 0;
    updates[`rooms/${code}/game/playerHandCounts`] = ffaCounts;
    updates[`rooms/${code}/game/activeHandCount`] = firstHand.length;
    updates[`rooms/${code}/game/remainingCount`] = firstHand.length;
    updates[`rooms/${code}/game/drawPileCount`] = firstHand.length;
    updates[`rooms/${code}/game/tempPileCount`] = 0;
    updates[`rooms/${code}/game/lastEvent`] = null;
    updates[`rooms/${code}/turn`] = {
      activePlayerId: firstPlayerId,
      status: 'WAITING',
      turnEndTime: null,
      pausedRemainingMs: null,
      turnGuessedCount: 0,
      turnPassedCount: 0,
      publicHistory: [],
    };
  }

  await update(ref(db), updates);
}

// ==================== LIGHTNING & TIEBREAKER ====================

export async function startLightningRound(roomCode, room, chosenDuration, isTiebreaker = false) {
  const code = roomCode.toUpperCase();
  const { game } = room;
  const secretSnap = await get(ref(db, `rooms/${code}/secretState`));
  const secret = secretSnap.val() || {};
  const turnOrder = game.turnOrder || [];

  const deck = isTiebreaker
    ? (secret.reserveDeck?.length ? secret.reserveDeck : shuffleArray(secret.mainDeck || []))
    : secret.lightningDeck || [];

  const firstCard = deck[0] || null;
  const firstPlayerId = turnOrder[0];

  const updates = {};
  updates[`rooms/${code}/settings/lightningDuration`] = chosenDuration;
  updates[`rooms/${code}/secretState/currentCard`] = firstCard;
  if (isTiebreaker) {
    updates[`rooms/${code}/secretState/reserveDeck`] = deck.slice(1);
  }
  updates[`rooms/${code}/game/phase`] = isTiebreaker
    ? PHASES.DESEMPATE_RELAMPAGO
    : PHASES.RODADA_RELAMPAGO;
  updates[`rooms/${code}/turn`] = {
    activePlayerId: firstPlayerId,
    status: 'WAITING',
    turnEndTime: null,
    pausedRemainingMs: null,
  };
  updates[`rooms/${code}/lightning`] = {
    cardIndex: 0,
    totalCards: isTiebreaker ? 1 : deck.length,
    revealItems: false,
    revealedItems: null,
    isTiebreaker,
    status: 'WAITING',
    turnEndTime: null,
  };

  await update(ref(db), updates);
}

export async function startLightningCardTurn(roomCode, durationSec, serverOffset) {
  const code = roomCode.toUpperCase();
  const turnEndTime =
    durationSec > 0 ? Date.now() + serverOffset + durationSec * 1000 : null;
  await update(ref(db, `rooms/${code}/lightning`), {
    status: 'ACTIVE',
    turnEndTime,
    pausedRemainingMs: null,
  });
}

export async function toggleLightningRevealItems(roomCode, currentCard, currentlyRevealed) {
  const code = roomCode.toUpperCase();
  if (currentlyRevealed || !currentCard) {
    await update(ref(db, `rooms/${code}/lightning`), {
      revealItems: false,
      revealedItems: null,
    });
  } else {
    await update(ref(db, `rooms/${code}/lightning`), {
      revealItems: true,
      revealedItems: {
        personalidade: currentCard.personalidade,
        subtipo_personalidade: currentCard.subtipo_personalidade,
        filmes_tv_musica: currentCard.filmes_tv_musica,
        subtipo_filmes_tv_musica: currentCard.subtipo_filmes_tv_musica,
        vale_tudo: currentCard.vale_tudo,
        subtipo_vale_tudo: currentCard.subtipo_vale_tudo,
      },
    });
  }
}

export async function resolveLightningCard(roomCode, room, winnerPlayerId = null) {
  const code = roomCode.toUpperCase();
  const { settings, game, lightning, players, teams, scores, stats } = room;
  const isTiebreaker = Boolean(lightning?.isTiebreaker);
  const turnOrder = game.turnOrder || [];

  const updates = {};

  if (winnerPlayerId) {
    if (settings.mode === GAME_MODES.TEAMS) {
      const teamId = players[winnerPlayerId]?.teamId;
      if (teamId) {
        const field = isTiebreaker ? 'desempate' : 'relampago';
        const cur = scores?.teams?.[teamId]?.[field] || 0;
        updates[`rooms/${code}/scores/teams/${teamId}/${field}`] = cur + 1;
      }
    } else {
      const cur = scores?.players?.[winnerPlayerId]?.desempate || 0;
      updates[`rooms/${code}/scores/players/${winnerPlayerId}/desempate`] = cur + 1;
    }
    updates[`rooms/${code}/stats/lightningWinsByPlayer/${winnerPlayerId}`] =
      (stats?.lightningWinsByPlayer?.[winnerPlayerId] || 0) + 1;
  }

  if (Object.keys(updates).length > 0) {
    await update(ref(db), updates);
  }

  if (isTiebreaker && winnerPlayerId) {
    const latestScoresSnap = await get(ref(db, `rooms/${code}/scores`));
    const latestScores = latestScoresSnap.val() || {};
    const standings =
      settings.mode === GAME_MODES.TEAMS
        ? computeTeamTotals(teams, latestScores)
        : computeFfaTotals(players, latestScores);
    const tied = getTiedLeaderIds(standings);

    await update(ref(db), {
      [`rooms/${code}/secretState/currentCard`]: null,
      [`rooms/${code}/lightning`]: null,
      [`rooms/${code}/game/tiedLeaderIds`]: tied,
      [`rooms/${code}/game/phase`]: PHASES.PLACAR_FINAL,
      [`rooms/${code}/game/lastEvent`]: {
        message: 'Desempate resolvido!',
        timestamp: Date.now(),
      },
    });
    return;
  }

  const secretSnap = await get(ref(db, `rooms/${code}/secretState`));
  const secret = secretSnap.val() || {};
  const nextIndex = (lightning?.cardIndex || 0) + 1;

  if (isTiebreaker) {
    const reserve = secret.reserveDeck?.length
      ? secret.reserveDeck
      : shuffleArray(secret.mainDeck || []);
    const [nextCard, ...restReserve] = reserve;
    const nextReader = turnOrder[nextIndex % turnOrder.length];
    await update(ref(db), {
      [`rooms/${code}/secretState/currentCard`]: nextCard || null,
      [`rooms/${code}/secretState/reserveDeck`]: restReserve,
      [`rooms/${code}/turn/activePlayerId`]: nextReader,
      [`rooms/${code}/lightning`]: {
        cardIndex: nextIndex,
        totalCards: nextIndex + 1,
        revealItems: false,
        revealedItems: null,
        isTiebreaker: true,
        status: 'WAITING',
        turnEndTime: null,
      },
    });
    return;
  }

  const lightningDeck = secret.lightningDeck || [];
  if (nextIndex >= lightningDeck.length) {
    await update(ref(db), {
      [`rooms/${code}/secretState/currentCard`]: null,
      [`rooms/${code}/lightning`]: null,
      [`rooms/${code}/game/phase`]: PHASES.PLACAR_RELAMPAGO,
    });
  } else {
    const nextReader = turnOrder[nextIndex % turnOrder.length];
    await update(ref(db), {
      [`rooms/${code}/secretState/currentCard`]: lightningDeck[nextIndex],
      [`rooms/${code}/turn/activePlayerId`]: nextReader,
      [`rooms/${code}/lightning`]: {
        cardIndex: nextIndex,
        totalCards: lightningDeck.length,
        revealItems: false,
        revealedItems: null,
        isTiebreaker: false,
        status: 'WAITING',
        turnEndTime: null,
      },
    });
  }
}

// ==================== PAUSE & HOST CONTROLS ====================

export async function togglePauseTurn(roomCode, turn, serverOffset) {
  const code = roomCode.toUpperCase();
  if (!turn) return;
  if (turn.status === 'ACTIVE') {
    const remainingMs = Math.max(0, (turn.turnEndTime || 0) - (Date.now() + serverOffset));
    await update(ref(db, `rooms/${code}/turn`), {
      status: 'PAUSED',
      pausedRemainingMs: remainingMs,
      turnEndTime: null,
    });
  } else if (turn.status === 'PAUSED') {
    const resumeMs = turn.pausedRemainingMs || 10000;
    await update(ref(db, `rooms/${code}/turn`), {
      status: 'ACTIVE',
      turnEndTime: Date.now() + serverOffset + resumeMs,
      pausedRemainingMs: null,
    });
  }
}

export async function togglePauseLightning(roomCode, lightning, serverOffset) {
  const code = roomCode.toUpperCase();
  if (!lightning) return;
  if (lightning.status === 'ACTIVE' && lightning.turnEndTime) {
    const remainingMs = Math.max(0, lightning.turnEndTime - (Date.now() + serverOffset));
    await update(ref(db, `rooms/${code}/lightning`), {
      status: 'PAUSED',
      pausedRemainingMs: remainingMs,
      turnEndTime: null,
    });
  } else if (lightning.status === 'PAUSED') {
    const resumeMs = lightning.pausedRemainingMs || 10000;
    await update(ref(db, `rooms/${code}/lightning`), {
      status: 'ACTIVE',
      turnEndTime: Date.now() + serverOffset + resumeMs,
      pausedRemainingMs: null,
    });
  }
}

export async function skipAbsentPlayer(roomCode, room) {
  const code = roomCode.toUpperCase();
  const { game } = room;

  if (game.phase === PHASES.RODADA_RELAMPAGO || game.phase === PHASES.DESEMPATE_RELAMPAGO) {
    await resolveLightningCard(roomCode, room, null);
    return;
  }

  const secretSnap = await get(ref(db, `rooms/${code}/secretState`));
  const secret = secretSnap.val() || {};
  await finalizeTurnAndAdvance(
    roomCode,
    room,
    secret.drawPile || [],
    secret.tempPile || [],
    secret.currentCard || null,
    'Jogador ausente pulado pelo anfitrião.'
  );
}

export async function returnToLobby(roomCode, players = {}) {
  const code = roomCode.toUpperCase();
  const updates = {
    [`rooms/${code}/game/phase`]: PHASES.LOBBY,
    [`rooms/${code}/game/lastEvent`]: null,
    [`rooms/${code}/game/tiedLeaderIds`]: [],
    [`rooms/${code}/turn`]: null,
    [`rooms/${code}/lightning`]: null,
    [`rooms/${code}/draftStatus`]: null,
    [`rooms/${code}/draftSubmissions`]: null,
    [`rooms/${code}/secretState`]: null,
  };

  // Promote spectators into regular players when returning to Lobby (up to MAX_PLAYERS)
  const activeCount = getActivePlayersList(players).length;
  let slots = Math.max(0, MAX_PLAYERS - activeCount);
  Object.values(players || {}).forEach((p) => {
    if (p.role === 'spectator' && slots > 0) {
      updates[`rooms/${code}/players/${p.id}/role`] = 'player';
      updates[`rooms/${code}/players/${p.id}/teamId`] = p.teamId || 'team_1';
      updates[`rooms/${code}/players/${p.id}/pendingJoin`] = false;
      slots--;
    }
  });

  await update(ref(db), updates);
}

export async function forceEndMatch(roomCode, room) {
  const code = roomCode.toUpperCase();
  const { settings, teams, players, scores } = room;
  const standings =
    settings.mode === GAME_MODES.TEAMS
      ? computeTeamTotals(teams, scores)
      : computeFfaTotals(players, scores);
  const tied = getTiedLeaderIds(standings);

  await update(ref(db), {
    [`rooms/${code}/game/phase`]: PHASES.PLACAR_FINAL,
    [`rooms/${code}/game/tiedLeaderIds`]: tied,
    [`rooms/${code}/turn/status`]: 'WAITING',
    [`rooms/${code}/turn/turnEndTime`]: null,
    [`rooms/${code}/lightning`]: null,
  });
}

export async function kickPlayer(roomCode, playerId) {
  const code = roomCode.toUpperCase();
  await remove(ref(db, `rooms/${code}/players/${playerId}`));
}
