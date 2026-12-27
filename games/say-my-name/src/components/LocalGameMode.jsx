import React, { useState, useEffect, useCallback } from 'react';
import confetti from 'canvas-confetti';
import {
  Play,
  Plus,
  Trash2,
  Shuffle,
  Check,
  SkipForward,
  AlertOctagon,
  Pause,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Zap,
  Trophy,
  Medal,
  Sparkles,
  Users,
  Swords,
  Clock,
  Layers,
  Tag,
  Scale,
  ArrowRight,
  ArrowRightLeft,
  EyeOff,
  X,
  XCircle,
  AlertTriangle,
  Award,
  Flame,
  Smartphone,
} from 'lucide-react';
import AvatarBadge from './AvatarBadge';
import CardDisplay from './CardDisplay';
import TimerRing from './TimerRing';
import {
  AVATAR_COLORS,
  AVATAR_ICONS,
  CATEGORIES,
  CATEGORY_LIST,
  DECK_THEME_FILTERS,
  GAME_MODES,
  LIGHTNING_DURATIONS,
  MAX_PLAYERS,
  MIN_PLAYERS_FFA,
  MIN_PLAYERS_TEAMS,
  PASS_LIMIT_OPTIONS,
  PHASES,
  ROUND_RULES,
  TEAM_COLOR_PRESETS,
  TURN_DURATIONS,
} from '../utils/constants';
import {
  buildFfaTurnOrder,
  buildInterleavedTurnOrder,
  computeFfaTotals,
  computeTeamTotals,
  filterCardsByThemes,
  getNextPlayerInOrder,
  getRequiredCardsCount,
  getTiedLeaderIds,
  getUnevenTeamInfo,
  shuffleArray,
} from '../utils/gameHelpers';
import { combineDecks, DEFAULT_DECK_ID } from '../utils/deckStorage';
import { sound } from '../utils/sound';

const LARGE_CARD_KEY = 'guesswho_large_card';

function createDefaultLocalPlayers() {
  return [
    { id: 'lp_1', name: 'Jogador 1', avatarIcon: AVATAR_ICONS[0], avatarColor: AVATAR_COLORS[0], teamId: 'team_1', role: 'player', joinedAt: 1 },
    { id: 'lp_2', name: 'Jogador 2', avatarIcon: AVATAR_ICONS[1], avatarColor: AVATAR_COLORS[1], teamId: 'team_2', role: 'player', joinedAt: 2 },
    { id: 'lp_3', name: 'Jogador 3', avatarIcon: AVATAR_ICONS[2], avatarColor: AVATAR_COLORS[2], teamId: 'team_1', role: 'player', joinedAt: 3 },
    { id: 'lp_4', name: 'Jogador 4', avatarIcon: AVATAR_ICONS[3], avatarColor: AVATAR_COLORS[3], teamId: 'team_2', role: 'player', joinedAt: 4 },
  ];
}

function createDefaultLocalTeams() {
  return {
    team_1: { ...TEAM_COLOR_PRESETS[0], id: 'team_1' },
    team_2: { ...TEAM_COLOR_PRESETS[1], id: 'team_2' },
  };
}

function dealHandsLocal(deck, turnOrder, settings, teamsMap, playersMap) {
  const reshuffled = shuffleArray(deck || []);
  const hands = {};
  const counts = {};

  if (settings.mode === GAME_MODES.TEAMS && settings.balanceUnevenTeams) {
    const teamIds = Object.keys(teamsMap).filter((tid) =>
      turnOrder.some((uid) => playersMap[uid]?.teamId === tid)
    );
    if (teamIds.length >= 2) {
      const perTeam = Math.floor(reshuffled.length / teamIds.length);
      let cursor = 0;
      teamIds.forEach((tid, tIdx) => {
        const extraT = tIdx < reshuffled.length % teamIds.length ? 1 : 0;
        const teamCards = reshuffled.slice(cursor, cursor + perTeam + extraT);
        cursor += teamCards.length;

        const members = turnOrder.filter((uid) => playersMap[uid]?.teamId === tid);
        const perM = Math.floor(teamCards.length / members.length);
        let mCursor = 0;
        members.forEach((uid, mIdx) => {
          const extraM = mIdx < teamCards.length % members.length ? 1 : 0;
          const slice = teamCards.slice(mCursor, mCursor + perM + extraM);
          mCursor += slice.length;
          hands[uid] = slice;
          counts[uid] = slice.length;
        });
      });
      return { hands, counts, total: reshuffled.length };
    }
  }

  const n = turnOrder.length || 1;
  const perP = Math.floor(reshuffled.length / n);
  let cursor = 0;
  turnOrder.forEach((uid, i) => {
    const extra = i < reshuffled.length % n ? 1 : 0;
    const slice = reshuffled.slice(cursor, cursor + perP + extra);
    cursor += slice.length;
    hands[uid] = slice;
    counts[uid] = slice.length;
  });
  return { hands, counts, total: reshuffled.length };
}

function getRoundKey(phase) {
  if (phase === PHASES.RODADA_1 || phase === PHASES.FFA_RODADA_1) return 'r1';
  if (phase === PHASES.RODADA_2 || phase === PHASES.FFA_RODADA_2) return 'r2';
  return 'r3';
}

export default function LocalGameMode({ decks, onOpenDeckManager, onExit }) {
  // Setup state
  const [playersList, setPlayersList] = useState(createDefaultLocalPlayers);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [teams, setTeams] = useState(createDefaultLocalTeams);
  const [settings, setSettings] = useState({
    mode: GAME_MODES.TEAMS,
    category: 'PERSONALIDADES',
    turnDuration: 30,
    lightningDuration: 0,
    maxPassesPerTurn: 0,
    balanceUnevenTeams: true,
    selectedThemes: [],
    selectedDeckIds: [DEFAULT_DECK_ID],
  });

  // Match state
  const [phase, setPhase] = useState(PHASES.LOBBY);
  const [turnOrder, setTurnOrder] = useState([]);
  const [turnIndex, setTurnIndex] = useState(0);
  const [lastR2TurnIndex, setLastR2TurnIndex] = useState(0);
  const [ffaRoundStartIndex, setFfaRoundStartIndex] = useState(0);
  const [ffaTurnsCompleted, setFfaTurnsCompleted] = useState(0);

  // Draft sequential state
  const [draftDealtHands, setDraftDealtHands] = useState({});
  const [draftPlayerIdx, setDraftPlayerIdx] = useState(0);
  const [draftRevealed, setDraftRevealed] = useState(false);
  const [draftSelectedIds, setDraftSelectedIds] = useState([]);
  const [draftSubmissions, setDraftSubmissions] = useState({});

  // Cards & hands
  const [mainDeck, setMainDeck] = useState([]);
  const [playerHands, setPlayerHands] = useState({});
  const [playerHandCounts, setPlayerHandCounts] = useState({});
  const [lightningDeck, setLightningDeck] = useState([]);
  const [reserveDeck, setReserveDeck] = useState([]);

  // Active turn state
  const [turnStatus, setTurnStatus] = useState('WAITING'); // WAITING | ACTIVE | PAUSED | REVIEW
  const [turnEndTime, setTurnEndTime] = useState(null);
  const [pausedRemainingMs, setPausedRemainingMs] = useState(null);
  const [effectiveDurationSec, setEffectiveDurationSec] = useState(30);
  const [drawPile, setDrawPile] = useState([]);
  const [tempPile, setTempPile] = useState([]);
  const [currentCard, setCurrentCard] = useState(null);
  const [turnHistory, setTurnHistory] = useState([]);
  const [turnPassedCount, setTurnPassedCount] = useState(0);
  const [pickingFfaGuesser, setPickingFfaGuesser] = useState(false);

  // Lightning state
  const [lightningIdx, setLightningIdx] = useState(0);
  const [lightningIsTiebreaker, setLightningIsTiebreaker] = useState(false);
  const [lightningStatus, setLightningStatus] = useState('WAITING'); // WAITING | ACTIVE | PAUSED
  const [lightningEndTime, setLightningEndTime] = useState(null);
  const [lightningPausedMs, setLightningPausedMs] = useState(null);
  const [lightningCard, setLightningCard] = useState(null);
  const [preLightningDuration, setPreLightningDuration] = useState(0);

  // Scores, stats & UI
  const [scores, setScores] = useState({ teams: {}, players: {} });
  const [stats, setStats] = useState({
    guessedByPlayer: {},
    guessedInR3ByPlayer: {},
    foulsByPlayer: {},
    lightningWinsByPlayer: {},
  });
  const [setupError, setSetupError] = useState('');
  const [lastEventMsg, setLastEventMsg] = useState('');
  const [largeCard, setLargeCard] = useState(
    () => localStorage.getItem(LARGE_CARD_KEY) === 'true'
  );

  // Derived maps
  const playersMap = {};
  playersList.forEach((p) => (playersMap[p.id] = p));
  const teamList = Object.values(teams);
  const isTeams = settings.mode !== GAME_MODES.FFA;
  const unevenInfo = isTeams ? getUnevenTeamInfo(teams, playersMap) : { isUneven: false };

  const rawCombinedCards = combineDecks(decks, settings.selectedDeckIds);
  const combinedCards = filterCardsByThemes(rawCombinedCards, settings.selectedThemes);
  const minPlayers = isTeams ? MIN_PLAYERS_TEAMS : MIN_PLAYERS_FFA;
  const requiredCards = getRequiredCardsCount(
    settings.mode,
    Math.max(playersList.length, minPlayers)
  );

  const standings = isTeams
    ? computeTeamTotals(teams, scores)
    : computeFfaTotals(playersMap, scores);
  const tiedLeaderIds = phase === PHASES.PLACAR_FINAL ? getTiedLeaderIds(standings) : [];
  const hasTie = phase === PHASES.PLACAR_FINAL && tiedLeaderIds.length > 1;
  const winner = phase === PHASES.PLACAR_FINAL && !hasTie ? standings[0] : null;

  useEffect(() => {
    if (phase === PHASES.PLACAR_FINAL && !hasTie && winner) {
      sound.playFanfare();
      confetti({
        particleCount: 95,
        spread: 75,
        origin: { y: 0.6 },
        colors: ['#6D28D9', '#C084FC', '#10B981', '#FBBF24'],
      });
    }
  }, [phase, hasTie, winner?.id]);

  const toggleLargeCard = () => {
    setLargeCard((prev) => {
      const next = !prev;
      localStorage.setItem(LARGE_CARD_KEY, String(next));
      return next;
    });
  };

  // ==================== SETUP ACTIONS ====================

  const handleAddPlayer = (e) => {
    e.preventDefault();
    const trimmed = newPlayerName.trim();
    if (!trimmed || playersList.length >= MAX_PLAYERS) return;
    const teamIds = Object.keys(teams);
    const counts = {};
    teamIds.forEach((tid) => (counts[tid] = 0));
    playersList.forEach((p) => {
      if (counts[p.teamId] !== undefined) counts[p.teamId]++;
    });
    const smallestTeam = teamIds.sort((a, b) => counts[a] - counts[b])[0] || 'team_1';
    const idx = playersList.length;

    setPlayersList((prev) => [
      ...prev,
      {
        id: `lp_${Date.now().toString(36)}`,
        name: trimmed,
        avatarIcon: AVATAR_ICONS[idx % AVATAR_ICONS.length],
        avatarColor: AVATAR_COLORS[idx % AVATAR_COLORS.length],
        teamId: smallestTeam,
        role: 'player',
        joinedAt: Date.now(),
      },
    ]);
    setNewPlayerName('');
  };

  const handleRemovePlayer = (id) => {
    setPlayersList((prev) => prev.filter((p) => p.id !== id));
  };

  const handleMovePlayer = (playerId, teamId) => {
    setPlayersList((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, teamId } : p))
    );
  };

  const handleShuffleTeams = () => {
    const teamIds = Object.keys(teams);
    if (teamIds.length < 2) return;
    const shuffled = shuffleArray(playersList);
    const teamAssign = {};
    shuffled.forEach((p, idx) => {
      teamAssign[p.id] = teamIds[idx % teamIds.length];
    });
    setPlayersList((prev) => prev.map((p) => ({ ...p, teamId: teamAssign[p.id] })));
  };

  const handleAddTeam = () => {
    const count = teamList.length;
    if (count >= 4) return;
    const preset = TEAM_COLOR_PRESETS[count] || TEAM_COLOR_PRESETS[0];
    const id = `team_${Date.now().toString(36).slice(-4)}`;
    setTeams((prev) => ({ ...prev, [id]: { ...preset, id } }));
  };

  const handleRemoveTeam = (teamId) => {
    const remaining = Object.keys(teams).filter((id) => id !== teamId);
    if (remaining.length < 2) return;
    setTeams((prev) => {
      const next = { ...prev };
      delete next[teamId];
      return next;
    });
    let idx = 0;
    setPlayersList((prev) =>
      prev.map((p) => {
        if (p.teamId === teamId) {
          const nextTeam = remaining[idx % remaining.length];
          idx++;
          return { ...p, teamId: nextTeam };
        }
        return p;
      })
    );
  };

  // ==================== START MATCH -> DRAFT ====================

  const activeTeamsWithMembers = teamList.filter((t) =>
    playersList.some((p) => p.teamId === t.id)
  );
  const teamWithSinglePlayer = isTeams
    ? activeTeamsWithMembers.find(
        (t) => playersList.filter((p) => p.teamId === t.id).length < 2
      )
    : null;

  let blockReason = '';
  if (playersList.length < minPlayers) {
    blockReason = `Adicione pelo menos ${minPlayers} jogadores para este modo.`;
  } else if (isTeams && activeTeamsWithMembers.length < 2) {
    blockReason = 'São necessárias pelo menos 2 equipes com jogadores.';
  } else if (teamWithSinglePlayer) {
    blockReason = `A equipe "${teamWithSinglePlayer.name}" precisa de pelo menos 2 jogadores.`;
  } else if (combinedCards.length < requiredCards) {
    blockReason = `Baralho insuficiente: faltam ${requiredCards - combinedCards.length} cartas (necessárias ${requiredCards}, disponíveis ${combinedCards.length}).`;
  }

  const handleStartMatch = () => {
    setSetupError('');
    if (blockReason) {
      setSetupError(blockReason);
      return;
    }

    const order = isTeams
      ? buildInterleavedTurnOrder(teams, playersMap)
      : buildFfaTurnOrder(playersMap);

    const shuffled = shuffleArray(combinedCards);
    let cursor = 0;
    const dealt = {};
    const cardsPerDraft = isTeams ? 8 : 5 + (order.length - 1);

    order.forEach((uid) => {
      dealt[uid] = shuffled.slice(cursor, cursor + cardsPerDraft);
      cursor += cardsPerDraft;
    });

    const lDeck = isTeams ? shuffled.slice(cursor, cursor + order.length) : [];
    if (isTeams) cursor += order.length;
    const rDeck = shuffled.slice(cursor, cursor + 36);

    const initTeamScores = {};
    Object.keys(teams).forEach((tid) => {
      initTeamScores[tid] = { r1: 0, r2: 0, relampago: 0, r3: 0, desempate: 0 };
    });
    const initPlayerScores = {};
    order.forEach((uid) => {
      initPlayerScores[uid] = { r1: 0, r2: 0, r3: 0, desempate: 0 };
    });

    setTurnOrder(order);
    setTurnIndex(0);
    setFfaRoundStartIndex(0);
    setFfaTurnsCompleted(0);
    setDraftDealtHands(dealt);
    setDraftPlayerIdx(0);
    setDraftRevealed(false);
    setDraftSelectedIds([]);
    setDraftSubmissions({});
    setLightningDeck(lDeck);
    setReserveDeck(rDeck);
    setScores({ teams: initTeamScores, players: initPlayerScores });
    setStats({
      guessedByPlayer: {},
      guessedInR3ByPlayer: {},
      foulsByPlayer: {},
      lightningWinsByPlayer: {},
    });
    setLastEventMsg('');
    setPhase(isTeams ? PHASES.DRAFT : PHASES.DRAFT_FFA);
  };

  // ==================== DRAFT CONFIRM ====================

  const handleConfirmPlayerDraft = () => {
    const uid = turnOrder[draftPlayerIdx];
    const hand = draftDealtHands[uid] || [];
    const chosen = hand.filter((c) => draftSelectedIds.includes(c._uid || c.id));
    const nextSubs = { ...draftSubmissions, [uid]: chosen };
    setDraftSubmissions(nextSubs);
    sound.playCorrect();

    if (draftPlayerIdx + 1 < turnOrder.length) {
      setDraftPlayerIdx(draftPlayerIdx + 1);
      setDraftRevealed(false);
      setDraftSelectedIds([]);
      return;
    }

    // All players finished Draft -> start Round 1!
    let allSelected = [];
    const ffaHandsInit = {};
    const ffaCountsInit = {};
    turnOrder.forEach((pid) => {
      const cards = nextSubs[pid] || [];
      allSelected.push(...cards);
      ffaHandsInit[pid] = shuffleArray(cards);
      ffaCountsInit[pid] = cards.length;
    });

    let currentReserve = [...reserveDeck];
    if (isTeams && unevenInfo.isUneven && settings.balanceUnevenTeams) {
      const activeTeamCount = activeTeamsWithMembers.length;
      const targetTotal = unevenInfo.cardsPerTeam * activeTeamCount;
      const neededExtra = Math.max(0, targetTotal - allSelected.length);
      if (neededExtra > 0 && currentReserve.length >= neededExtra) {
        allSelected = [...allSelected, ...currentReserve.slice(0, neededExtra)];
        currentReserve = currentReserve.slice(neededExtra);
        setReserveDeck(currentReserve);
      }
    }

    const shuffledMain = shuffleArray(allSelected);
    setMainDeck(shuffledMain);

    if (isTeams) {
      const { hands, counts } = dealHandsLocal(
        shuffledMain,
        turnOrder,
        settings,
        teams,
        playersMap
      );
      setPlayerHands(hands);
      setPlayerHandCounts(counts);
      setTurnIndex(0);
      setTurnStatus('WAITING');
      setPhase(PHASES.RODADA_1);
    } else {
      setPlayerHands(ffaHandsInit);
      setPlayerHandCounts(ffaCountsInit);
      setTurnIndex(0);
      setFfaRoundStartIndex(0);
      setFfaTurnsCompleted(0);
      setTurnStatus('WAITING');
      setPhase(PHASES.FFA_RODADA_1);
    }
  };

  // ==================== TURN ENGINE ====================

  const activePlayerId = turnOrder[turnIndex];
  const activePlayer = playersMap[activePlayerId];
  const activeTeam = isTeams && activePlayer?.teamId ? teams[activePlayer.teamId] : null;
  const rule = ROUND_RULES[phase] || ROUND_RULES[PHASES.RODADA_1];
  const activeCategoryId = isTeams
    ? settings.category
    : rule.category || 'PERSONALIDADES';
  const activeCategory = CATEGORIES[activeCategoryId] || CATEGORIES.PERSONALIDADES;

  const getPlayerEffectiveSec = (uid) => {
    const base = settings.turnDuration || 30;
    if (isTeams && settings.balanceUnevenTeams && unevenInfo.isUneven) {
      const tid = playersMap[uid]?.teamId;
      if (tid && unevenInfo.smallerTeamIds.includes(tid)) {
        return base + unevenInfo.extraBonusSeconds;
      }
    }
    return base;
  };

  const handleStartTurn = () => {
    const myHand = shuffleArray(playerHands[activePlayerId] || []);
    if (myHand.length === 0) {
      finalizeLocalTurn([], [], null, 'Sem cartas restantes.');
      return;
    }
    const sec = getPlayerEffectiveSec(activePlayerId);
    sound.playTick(false);
    setEffectiveDurationSec(sec);
    setCurrentCard(myHand[0]);
    setDrawPile(myHand.slice(1));
    setTempPile([]);
    setTurnHistory([]);
    setTurnPassedCount(0);
    setPickingFfaGuesser(false);
    setLastEventMsg('');
    setTurnEndTime(Date.now() + sec * 1000);
    setPausedRemainingMs(null);
    setTurnStatus('ACTIVE');
  };

  const applyScoreDelta = (uid, delta, guesserUid = null, guesserDelta = 0) => {
    const rk = getRoundKey(phase);
    setScores((prev) => {
      if (isTeams) {
        const tid = playersMap[uid]?.teamId;
        if (!tid) return prev;
        const t = prev.teams[tid] || {};
        return {
          ...prev,
          teams: { ...prev.teams, [tid]: { ...t, [rk]: (t[rk] || 0) + delta } },
        };
      }
      const nextPlayers = { ...prev.players };
      const pCur = nextPlayers[uid] || {};
      nextPlayers[uid] = { ...pCur, [rk]: (pCur[rk] || 0) + delta };
      if (guesserUid && guesserUid !== uid && guesserDelta !== 0) {
        const gCur = nextPlayers[guesserUid] || {};
        nextPlayers[guesserUid] = { ...gCur, [rk]: (gCur[rk] || 0) + guesserDelta };
      }
      return { ...prev, players: nextPlayers };
    });
  };

  const applyStatDelta = (field, uid, delta) => {
    setStats((prev) => ({
      ...prev,
      [field]: {
        ...(prev[field] || {}),
        [uid]: Math.max(0, (prev[field]?.[uid] || 0) + delta),
      },
    }));
  };

  const enterReviewOrFinish = (nextDraw, nextTemp, nextCurr, nextHist, msg) => {
    setDrawPile(nextDraw);
    setTempPile(nextTemp);
    setCurrentCard(nextCurr);
    setTurnHistory(nextHist);
    setTurnEndTime(null);
    setPausedRemainingMs(null);
    setPickingFfaGuesser(false);
    setLastEventMsg(msg);
    if (nextHist.length === 0) {
      finalizeLocalTurn(nextDraw, nextTemp, nextCurr, msg);
    } else {
      setTurnStatus('REVIEW');
    }
  };

  const handleCorrect = (guesserUid = null) => {
    if (turnStatus !== 'ACTIVE' || !currentCard) return;
    sound.playCorrect();
    setPickingFfaGuesser(false);
    applyScoreDelta(activePlayerId, 1, guesserUid, guesserUid ? 1 : 0);
    applyStatDelta('guessedByPlayer', activePlayerId, 1);
    if (phase === PHASES.RODADA_3) {
      applyStatDelta('guessedInR3ByPlayer', activePlayerId, 1);
    }

    const nextHist = [...turnHistory, { card: currentCard, outcome: 'guessed', guesserUid }];
    if (drawPile.length > 0) {
      setCurrentCard(drawPile[0]);
      setDrawPile(drawPile.slice(1));
      setTurnHistory(nextHist);
    } else {
      enterReviewOrFinish(
        [],
        tempPile,
        null,
        nextHist,
        tempPile.length > 0
          ? 'Cartas do turno esgotadas! Revise seu turno.'
          : 'Todas as cartas da sua mão foram acertadas!'
      );
    }
  };

  const handlePass = (isFoul = false) => {
    if (turnStatus !== 'ACTIVE' || !currentCard) return;
    if (isFoul) {
      sound.playFoul();
      applyScoreDelta(activePlayerId, -1);
      applyStatDelta('foulsByPlayer', activePlayerId, 1);
      setLastEventMsg('Falta! -1 ponto e carta passada sem encerrar o turno.');
    } else {
      sound.playPass();
      setTurnPassedCount((c) => c + 1);
    }

    const nextTemp = [...tempPile, currentCard];
    const nextHist = [
      ...turnHistory,
      { card: currentCard, outcome: isFoul ? 'foul' : 'passed', guesserUid: null },
    ];

    if (drawPile.length > 0) {
      setCurrentCard(drawPile[0]);
      setDrawPile(drawPile.slice(1));
      setTempPile(nextTemp);
      setTurnHistory(nextHist);
    } else {
      enterReviewOrFinish(
        [],
        nextTemp,
        null,
        nextHist,
        'Cartas do turno acabaram! Revise seu turno.'
      );
    }
  };

  const handleUndo = () => {
    if (turnStatus !== 'ACTIVE' || turnHistory.length === 0) return;
    sound.playTick(false);
    const nextHist = [...turnHistory];
    const last = nextHist.pop();

    const nextDraw = currentCard ? [currentCard, ...drawPile] : [...drawPile];
    const nextTemp = [...tempPile];
    if (last.outcome === 'passed' || last.outcome === 'foul') {
      const idx = nextTemp.findIndex((c) => (c._uid || c.id) === (last.card._uid || last.card.id));
      if (idx >= 0) nextTemp.splice(idx, 1);
    }

    if (last.outcome === 'guessed') {
      applyScoreDelta(activePlayerId, -1, last.guesserUid, last.guesserUid ? -1 : 0);
      applyStatDelta('guessedByPlayer', activePlayerId, -1);
      if (phase === PHASES.RODADA_3) applyStatDelta('guessedInR3ByPlayer', activePlayerId, -1);
    } else if (last.outcome === 'foul') {
      applyScoreDelta(activePlayerId, 1);
      applyStatDelta('foulsByPlayer', activePlayerId, -1);
    } else {
      setTurnPassedCount((c) => Math.max(0, c - 1));
    }

    setCurrentCard(last.card);
    setDrawPile(nextDraw);
    setTempPile(nextTemp);
    setTurnHistory(nextHist);
    setLastEventMsg('Última ação desfeita!');
  };

  const handleTogglePause = () => {
    if (turnStatus === 'ACTIVE') {
      const rem = Math.max(0, (turnEndTime || 0) - Date.now());
      setPausedRemainingMs(rem);
      setTurnEndTime(null);
      setTurnStatus('PAUSED');
    } else if (turnStatus === 'PAUSED') {
      setTurnEndTime(Date.now() + (pausedRemainingMs || 10000));
      setPausedRemainingMs(null);
      setTurnStatus('ACTIVE');
    }
  };

  const handleTimeUp = useCallback(() => {
    enterReviewOrFinish(drawPile, tempPile, currentCard, turnHistory, 'Tempo esgotado! Revise seu turno.');
  }, [drawPile, tempPile, currentCard, turnHistory]);

  const handleUpdateReviewItem = (idx, newOutcome) => {
    const item = turnHistory[idx];
    if (!item || item.outcome === newOutcome) return;
    const oldOutcome = item.outcome;
    const valMap = { guessed: 1, passed: 0, foul: -1 };
    const delta = valMap[newOutcome] - valMap[oldOutcome];
    const gDelta = (newOutcome === 'guessed' ? 1 : 0) - (oldOutcome === 'guessed' ? 1 : 0);

    applyScoreDelta(activePlayerId, delta, item.guesserUid, gDelta);
    if (gDelta !== 0) {
      applyStatDelta('guessedByPlayer', activePlayerId, gDelta);
      if (phase === PHASES.RODADA_3) applyStatDelta('guessedInR3ByPlayer', activePlayerId, gDelta);
    }
    const fDelta = (newOutcome === 'foul' ? 1 : 0) - (oldOutcome === 'foul' ? 1 : 0);
    if (fDelta !== 0) applyStatDelta('foulsByPlayer', activePlayerId, fDelta);

    const cardKey = item.card._uid || item.card.id;
    setTempPile((prev) => {
      const next = [...prev];
      const pos = next.findIndex((c) => (c._uid || c.id) === cardKey);
      if (newOutcome === 'guessed' && pos >= 0) next.splice(pos, 1);
      else if (newOutcome !== 'guessed' && pos < 0) next.push(item.card);
      return next;
    });

    setTurnHistory((prev) =>
      prev.map((it, i) => (i === idx ? { ...it, outcome: newOutcome } : it))
    );
  };

  const finalizeLocalTurn = (finalDraw, finalTemp, finalCurr, msg = '') => {
    setTurnStatus('WAITING');
    setCurrentCard(null);
    setDrawPile([]);
    setTempPile([]);
    setTurnHistory([]);
    setLastEventMsg(msg);

    if (isTeams) {
      const myRemaining = shuffleArray([
        ...finalDraw,
        ...finalTemp,
        ...(finalCurr ? [finalCurr] : []),
      ]);
      const nextHands = { ...playerHands, [activePlayerId]: myRemaining };
      const nextCounts = { ...playerHandCounts, [activePlayerId]: myRemaining.length };
      setPlayerHands(nextHands);
      setPlayerHandCounts(nextCounts);

      const totalRemaining = turnOrder.reduce((s, uid) => s + (nextCounts[uid] || 0), 0);
      if (totalRemaining === 0) {
        const nextIdx = (turnIndex + 1) % turnOrder.length;
        if (phase === PHASES.RODADA_1) {
          setTurnIndex(nextIdx);
          setPhase(PHASES.PLACAR_1);
        } else if (phase === PHASES.RODADA_2) {
          setLastR2TurnIndex(turnIndex);
          setTurnIndex(nextIdx);
          setPhase(PHASES.PLACAR_2);
        } else {
          setPhase(PHASES.PLACAR_FINAL);
        }
        return;
      }

      let nextIdx = (turnIndex + 1) % turnOrder.length;
      for (let step = 0; step < turnOrder.length; step++) {
        const cand = (turnIndex + 1 + step) % turnOrder.length;
        if ((nextCounts[turnOrder[cand]] || 0) > 0) {
          nextIdx = cand;
          break;
        }
      }
      setTurnIndex(nextIdx);
      return;
    }

    // FFA Mode
    const nextCompleted = ffaTurnsCompleted + 1;
    if (nextCompleted >= turnOrder.length) {
      if (phase === PHASES.FFA_RODADA_1) setPhase(PHASES.FFA_PLACAR_1);
      else if (phase === PHASES.FFA_RODADA_2) setPhase(PHASES.FFA_PLACAR_2);
      else setPhase(PHASES.PLACAR_FINAL);
    } else {
      setFfaTurnsCompleted(nextCompleted);
      setTurnIndex((turnIndex + 1) % turnOrder.length);
    }
  };

  // ==================== ROUND TRANSITIONS & LIGHTNING ====================

  const handleAdvanceFromScoreboard = () => {
    if (phase === PHASES.PLACAR_FINAL) {
      setPhase(PHASES.LOBBY);
      return;
    }
    if (isTeams) {
      if (phase === PHASES.PLACAR_1) {
        const { hands, counts } = dealHandsLocal(mainDeck, turnOrder, settings, teams, playersMap);
        setPlayerHands(hands);
        setPlayerHandCounts(counts);
        setTurnStatus('WAITING');
        setPhase(PHASES.RODADA_2);
      } else if (phase === PHASES.PLACAR_2) {
        setPreLightningDuration(settings.lightningDuration || 0);
        setPhase(PHASES.PRE_RELAMPAGO);
      } else if (phase === PHASES.PLACAR_RELAMPAGO) {
        const { hands, counts } = dealHandsLocal(mainDeck, turnOrder, settings, teams, playersMap);
        setPlayerHands(hands);
        setPlayerHandCounts(counts);
        setTurnIndex((lastR2TurnIndex + 1) % turnOrder.length);
        setTurnStatus('WAITING');
        setPhase(PHASES.RODADA_3);
      }
    } else {
      const nextPhase = phase === PHASES.FFA_PLACAR_1 ? PHASES.FFA_RODADA_2 : PHASES.FFA_RODADA_3;
      const { hands, counts } = dealHandsLocal(mainDeck, turnOrder, settings, teams, playersMap);
      const nextStart = (ffaRoundStartIndex + 1) % turnOrder.length;
      setPlayerHands(hands);
      setPlayerHandCounts(counts);
      setFfaRoundStartIndex(nextStart);
      setTurnIndex(nextStart);
      setFfaTurnsCompleted(0);
      setTurnStatus('WAITING');
      setPhase(nextPhase);
    }
  };

  const handleStartLightning = (duration, isTiebreaker = false) => {
    setSettings((s) => ({ ...s, lightningDuration: duration }));
    setLightningIsTiebreaker(isTiebreaker);
    setLightningIdx(0);
    setLightningStatus('WAITING');
    setLightningEndTime(null);
    setLightningPausedMs(null);

    if (isTiebreaker) {
      const pool = reserveDeck.length > 0 ? reserveDeck : shuffleArray(mainDeck);
      setLightningCard(pool[0] || null);
      setReserveDeck(pool.slice(1));
      setPhase(PHASES.DESEMPATE_RELAMPAGO);
    } else {
      setLightningCard(lightningDeck[0] || null);
      setPhase(PHASES.RODADA_RELAMPAGO);
    }
  };

  const handleResolveLightning = (winnerPlayerId) => {
    if (winnerPlayerId) {
      sound.playCorrect();
      applyStatDelta('lightningWinsByPlayer', winnerPlayerId, 1);
      setScores((prev) => {
        if (isTeams) {
          const tid = playersMap[winnerPlayerId]?.teamId;
          if (!tid) return prev;
          const f = lightningIsTiebreaker ? 'desempate' : 'relampago';
          const t = prev.teams[tid] || {};
          return { ...prev, teams: { ...prev.teams, [tid]: { ...t, [f]: (t[f] || 0) + 1 } } };
        }
        const p = prev.players[winnerPlayerId] || {};
        return {
          ...prev,
          players: {
            ...prev.players,
            [winnerPlayerId]: { ...p, desempate: (p.desempate || 0) + 1 },
          },
        };
      });
      if (lightningIsTiebreaker) {
        setPhase(PHASES.PLACAR_FINAL);
        return;
      }
    } else {
      sound.playPass();
    }

    const nextIdx = lightningIdx + 1;
    if (lightningIsTiebreaker) {
      const pool = reserveDeck.length > 0 ? reserveDeck : shuffleArray(mainDeck);
      setLightningIdx(nextIdx);
      setLightningCard(pool[0] || null);
      setReserveDeck(pool.slice(1));
      setLightningStatus('WAITING');
      setLightningEndTime(null);
      return;
    }

    if (nextIdx >= lightningDeck.length) {
      setPhase(PHASES.PLACAR_RELAMPAGO);
    } else {
      setLightningIdx(nextIdx);
      setLightningCard(lightningDeck[nextIdx]);
      setLightningStatus('WAITING');
      setLightningEndTime(null);
    }
  };

  // ==================== RENDER: SETUP (LOBBY LOCAL) ====================
  if (phase === PHASES.LOBBY) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
        <div className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              <Smartphone className="w-3.5 h-3.5" />
              Modo Local (1 Aparelho • Offline)
            </span>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
              Configurar Partida Presencial
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Cadastre os jogadores abaixo. Cada pessoa olha a tela na sua vez com proteção anti-spoiler!
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onExit} className="btn-ghost text-sm">
              Voltar ao Início
            </button>
            <button
              type="button"
              onClick={handleStartMatch}
              disabled={Boolean(blockReason)}
              className="btn-emerald text-sm px-6"
            >
              <Play className="w-4 h-4" />
              Iniciar Partida Local
            </button>
          </div>
        </div>

        {(setupError || blockReason) && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{setupError || blockReason}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Settings */}
          <div className="lg:col-span-5 surface-card p-5 space-y-5">
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Regras da Partida
            </h3>

            {/* Mode */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSettings((s) => ({ ...s, mode: GAME_MODES.TEAMS }))}
                className={`p-3 rounded-2xl border-2 text-left transition-all ${
                  isTeams ? 'border-[#7C3AED] bg-[#7C3AED]/10 dark:bg-[#7C3AED]/20' : 'border-slate-200 dark:border-white/10'
                }`}
              >
                <Users className="w-5 h-5 text-[#7C3AED] dark:text-[#C084FC] mb-1" />
                <p className="font-bold text-sm text-slate-900 dark:text-white">Equipes</p>
                <p className="text-[11px] text-slate-500">3 Rodadas + Relâmpago</p>
              </button>
              <button
                type="button"
                onClick={() => setSettings((s) => ({ ...s, mode: GAME_MODES.FFA }))}
                className={`p-3 rounded-2xl border-2 text-left transition-all ${
                  !isTeams ? 'border-emerald-500 bg-emerald-500/10 dark:bg-emerald-500/20' : 'border-slate-200 dark:border-white/10'
                }`}
              >
                <Swords className="w-5 h-5 text-emerald-500 mb-1" />
                <p className="font-bold text-sm text-slate-900 dark:text-white">Todos vs Todos</p>
                <p className="text-[11px] text-slate-500">3 Categorias rotativas</p>
              </button>
            </div>

            {/* Category */}
            {isTeams && (
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Categoria
                </label>
                <div className="space-y-1.5">
                  {CATEGORY_LIST.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSettings((s) => ({ ...s, category: cat.id }))}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-2xl border-2 ${
                        settings.category === cat.id
                          ? `${cat.borderClass} ${cat.bgSoftClass}`
                          : 'border-slate-200 dark:border-white/10'
                      }`}
                    >
                      <span className="font-bold text-sm text-slate-900 dark:text-white">{cat.label}</span>
                      {settings.category === cat.id && <Check className="w-4 h-4 text-emerald-500" />}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Turn Duration + Dial */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> Duração do Turno
                </label>
                <span className="text-xs font-extrabold text-[#7C3AED] dark:text-[#C084FC]">
                  {settings.turnDuration >= 60
                    ? `${Math.floor(settings.turnDuration / 60)}m ${String(settings.turnDuration % 60).padStart(2, '0')}s`
                    : `${settings.turnDuration}s`}
                </span>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                {TURN_DURATIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, turnDuration: sec }))}
                    className={`py-1.5 rounded-xl font-bold text-xs border-2 ${
                      settings.turnDuration === sec
                        ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                        : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {sec >= 60 ? `${sec / 60}m` : `${sec}s`}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={5}
                  max={300}
                  step={5}
                  value={Math.min(300, Math.max(5, settings.turnDuration))}
                  onChange={(e) => setSettings((s) => ({ ...s, turnDuration: Number(e.target.value) }))}
                  className="flex-1 accent-[#7C3AED]"
                />
                <input
                  type="number"
                  min={5}
                  max={600}
                  value={settings.turnDuration}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      turnDuration: Math.max(5, Math.min(600, Number(e.target.value) || 5)),
                    }))
                  }
                  className="w-16 rounded-xl bg-slate-50 dark:bg-[#09090B]/80 border border-slate-200 dark:border-white/15 px-2 py-1 text-center text-xs font-extrabold"
                />
              </div>
            </div>

            {/* Pass Limit */}
            <div className="space-y-1.5">
              <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <SkipForward className="w-3.5 h-3.5" /> Limite de Passar
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {PASS_LIMIT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, maxPassesPerTurn: opt.value }))}
                    className={`py-1.5 px-1 rounded-xl font-bold text-[11px] border-2 ${
                      settings.maxPassesPerTurn === opt.value
                        ? 'border-[#C084FC] bg-[#7C3AED] text-white'
                        : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Theme filters */}
            <div className="space-y-1.5">
              <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Tag className="w-3.5 h-3.5 text-emerald-500" /> Filtro por Tema
              </label>
              <div className="flex flex-wrap gap-1.5">
                {DECK_THEME_FILTERS.map((t) => {
                  const active = settings.selectedThemes.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        setSettings((s) => ({
                          ...s,
                          selectedThemes: active
                            ? s.selectedThemes.filter((id) => id !== t.id)
                            : [...s.selectedThemes, t.id],
                        }))
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                        active
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Decks */}
            <div className="space-y-1.5 pt-2 border-t border-slate-200/80 dark:border-white/10">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5" /> Baralhos ({combinedCards.length} cartas)
                </label>
                <button
                  type="button"
                  onClick={onOpenDeckManager}
                  className="text-xs font-bold text-[#7C3AED] dark:text-[#C084FC] hover:underline"
                >
                  Gerenciar
                </button>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {decks.map((d) => {
                  const checked = settings.selectedDeckIds.includes(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setSettings((s) => {
                          if (checked && s.selectedDeckIds.length === 1) return s;
                          return {
                            ...s,
                            selectedDeckIds: checked
                              ? s.selectedDeckIds.filter((id) => id !== d.id)
                              : [...s.selectedDeckIds, d.id],
                          };
                        });
                      }}
                      className={`w-full flex items-center justify-between p-2.5 rounded-xl border-2 text-left text-xs ${
                        checked ? 'border-[#7C3AED] bg-[#7C3AED]/10' : 'border-slate-200 dark:border-white/10'
                      }`}
                    >
                      <span className="font-bold truncate">{d.meta.nome}</span>
                      <span className="text-slate-500 shrink-0 ml-2">{d.cartas.length}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Players & Teams */}
          <div className="lg:col-span-7 surface-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                Jogadores ({playersList.length}/{MAX_PLAYERS})
              </h3>
              {isTeams && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={handleShuffleTeams} className="btn-lilac text-xs py-2 px-3">
                    <Shuffle className="w-3.5 h-3.5" /> Sortear Equipes
                  </button>
                  {teamList.length < 4 && (
                    <button type="button" onClick={handleAddTeam} className="btn-ghost text-xs py-2 px-3">
                      <Plus className="w-3.5 h-3.5" /> Nova Equipe
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Add Player Form */}
            <form onSubmit={handleAddPlayer} className="flex gap-2">
              <input
                type="text"
                maxLength={20}
                value={newPlayerName}
                onChange={(e) => setNewPlayerName(e.target.value)}
                placeholder="Digite o nome de um jogador..."
                className="input-field text-sm py-2.5"
                disabled={playersList.length >= MAX_PLAYERS}
              />
              <button
                type="submit"
                disabled={!newPlayerName.trim() || playersList.length >= MAX_PLAYERS}
                className="btn-primary text-sm px-4 shrink-0"
              >
                <Plus className="w-4 h-4" /> Adicionar
              </button>
            </form>

            {unevenInfo.isUneven && (
              <div className="rounded-2xl border-2 border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-500/10 p-3 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-start gap-2">
                  <Scale className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Equilíbrio {unevenInfo.maxSize} vs {unevenInfo.minSize}:</strong>{' '}
                    {unevenInfo.cardsPerTeam} cartas por equipe + 5s bônus para a equipe menor.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSettings((s) => ({ ...s, balanceUnevenTeams: !s.balanceUnevenTeams }))
                  }
                  className={`px-2.5 py-1 rounded-lg font-extrabold shrink-0 ${
                    settings.balanceUnevenTeams ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-white/10'
                  }`}
                >
                  {settings.balanceUnevenTeams ? 'Ativo' : 'Inativo'}
                </button>
              </div>
            )}

            {isTeams ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {teamList.map((team) => {
                  const members = playersList.filter((p) => p.teamId === team.id);
                  return (
                    <div
                      key={team.id}
                      className="rounded-2xl border-2 p-3.5 space-y-2.5 bg-slate-50/70 dark:bg-[#09090B]/50"
                      style={{ borderColor: `${team.color}66` }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1">
                          <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: team.color }} />
                          <input
                            type="text"
                            value={team.name}
                            onChange={(e) =>
                              setTeams((prev) => ({
                                ...prev,
                                [team.id]: { ...prev[team.id], name: e.target.value },
                              }))
                            }
                            className="bg-transparent font-display font-bold text-sm text-slate-900 dark:text-white focus:outline-none w-full"
                          />
                        </div>
                        {teamList.length > 2 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveTeam(team.id)}
                            className="p-1 text-rose-500 hover:bg-rose-500/10 rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        {members.map((p) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between gap-2 bg-white dark:bg-[#14141C] px-2.5 py-2 rounded-xl border border-slate-200/70 dark:border-white/10"
                          >
                            <div className="flex items-center gap-2 flex-1 min-w-0">
                              <AvatarBadge icon={p.avatarIcon} color={p.avatarColor} size="xs" />
                              <input
                                type="text"
                                value={p.name}
                                onChange={(e) =>
                                  setPlayersList((prev) =>
                                    prev.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x))
                                  )
                                }
                                className="bg-transparent font-bold text-sm text-slate-900 dark:text-white focus:outline-none w-full truncate"
                              />
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  const idx = teamList.findIndex((t) => t.id === team.id);
                                  handleMovePlayer(p.id, teamList[(idx + 1) % teamList.length].id);
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#7C3AED]"
                                title="Mover de equipe"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemovePlayer(p.id)}
                                className="p-1.5 rounded-lg text-rose-400 hover:text-rose-600"
                                title="Remover"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {playersList.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10"
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <AvatarBadge icon={p.avatarIcon} color={p.avatarColor} size="xs" />
                      <input
                        type="text"
                        value={p.name}
                        onChange={(e) =>
                          setPlayersList((prev) =>
                            prev.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x))
                          )
                        }
                        className="bg-transparent font-bold text-sm text-slate-900 dark:text-white focus:outline-none w-full"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemovePlayer(p.id)}
                      className="p-1.5 text-rose-400 hover:text-rose-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== RENDER: SEQUENTIAL PRIVATE DRAFT ====================
  if (phase === PHASES.DRAFT || phase === PHASES.DRAFT_FFA) {
    const uid = turnOrder[draftPlayerIdx];
    const player = playersMap[uid];
    const hand = draftDealtHands[uid] || [];
    const requiredKeep = isTeams ? 5 : Math.max(1, hand.length - 2);
    const activeCat = CATEGORIES[settings.category] || CATEGORIES.PERSONALIDADES;

    if (!draftRevealed) {
      return (
        <div className="max-w-xl mx-auto px-4 py-10">
          <div className="surface-card p-8 text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#E9D5FF] dark:bg-[#6D28D9]/30 text-[#6D28D9] dark:text-[#E9D5FF] text-xs font-extrabold uppercase">
              <EyeOff className="w-3.5 h-3.5" />
              Draft Privado • Jogador {draftPlayerIdx + 1} de {turnOrder.length}
            </div>
            <div className="flex flex-col items-center gap-3">
              <AvatarBadge icon={player.avatarIcon} color={player.avatarColor} size="xl" ring />
              <h2 className="font-display font-bold text-3xl text-slate-900 dark:text-white">
                Passe o aparelho para {player.name}!
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Ninguém mais pode olhar a tela agora. Só {player.name} deve ver suas {hand.length} cartas.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDraftRevealed(true)}
              className="btn-emerald w-full py-4 text-lg rounded-2xl"
            >
              Sou {player.name} — Ver minhas cartas
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-5xl mx-auto px-3 sm:px-4 py-3 sm:py-5 space-y-3 pb-20 sm:pb-6">
        <div className="surface-card p-3.5 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AvatarBadge icon={player.avatarIcon} color={player.avatarColor} size="md" />
            <div>
              <h2 className="font-display font-bold text-lg sm:text-2xl text-slate-900 dark:text-white leading-tight">
                {player.name}: escolha {requiredKeep} de {hand.length} cartas
              </h2>
              <p className="text-xs text-slate-500">
                {isTeams
                  ? `Categoria: ${activeCat.label}. As outras 3 serão descartadas.`
                  : 'Descarte 2 cartas e mantenha o restante.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={draftSelectedIds.length !== requiredKeep}
            onClick={handleConfirmPlayerDraft}
            className="hidden sm:inline-flex btn-emerald px-6 py-3"
          >
            <Check className="w-5 h-5" />
            Pronto! Ocultar ({draftSelectedIds.length}/{requiredKeep})
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3.5">
          {hand.map((card) => {
            const key = card._uid || card.id;
            const selected = draftSelectedIds.includes(key);
            const disabled = !selected && draftSelectedIds.length >= requiredKeep;
            return (
              <button
                key={key}
                type="button"
                disabled={disabled}
                onClick={() =>
                  setDraftSelectedIds((prev) =>
                    selected ? prev.filter((k) => k !== key) : [...prev, key]
                  )
                }
                className={`text-left rounded-2xl sm:rounded-3xl p-2.5 sm:p-4 border-2 transition-all space-y-1.5 sm:space-y-2 ${
                  selected
                    ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/10 shadow-lg'
                    : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#14141C]'
                } ${disabled ? 'opacity-45' : ''}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[9px] sm:text-[10px] font-bold text-slate-400">{card.id}</span>
                  <div
                    className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      selected ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300'
                    }`}
                  >
                    {selected && <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
                  </div>
                </div>
                {isTeams ? (
                  <>
                    <span className={`inline-block text-[9px] sm:text-[10px] font-extrabold px-1.5 sm:px-2 py-0.5 rounded-full ${activeCat.badgeClass}`}>
                      {card[activeCat.subtypeField]}
                    </span>
                    <p className="font-display font-bold text-sm sm:text-lg text-slate-900 dark:text-white leading-tight">
                      {card[activeCat.field]}
                    </p>
                    <p className="text-[10px] sm:text-xs text-slate-500 leading-tight">
                      Proibida: <strong className="text-rose-500">{card.palavra_chave}</strong>
                    </p>
                  </>
                ) : (
                  <div className="text-[10px] sm:text-xs space-y-1 leading-tight">
                    <p className="font-bold text-emerald-600 dark:text-emerald-300">👤 {card.personalidade}</p>
                    <p className="font-bold text-purple-600 dark:text-[#E9D5FF]">🎬 {card.filmes_tv_musica}</p>
                    <p className="font-bold text-violet-700 dark:text-violet-300">✨ {card.vale_tudo}</p>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Sticky bottom confirm bar on mobile (thumb-friendly, zero scroll back up) */}
        <div className="sticky bottom-2 z-30 sm:hidden rounded-2xl bg-white/95 dark:bg-[#14141C]/95 backdrop-blur-md border border-slate-200 dark:border-white/15 px-3.5 py-2.5 shadow-2xl flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            {draftSelectedIds.length}/{requiredKeep} cartas
          </span>
          <button
            type="button"
            disabled={draftSelectedIds.length !== requiredKeep}
            onClick={handleConfirmPlayerDraft}
            className="btn-emerald px-4 py-2 text-xs"
          >
            <Check className="w-4 h-4" />
            Pronto! Ocultar
          </button>
        </div>
      </div>
    );
  }

  // ==================== RENDER: PRE-LIGHTNING & LIGHTNING ====================
  if (
    phase === PHASES.PRE_RELAMPAGO ||
    phase === PHASES.RODADA_RELAMPAGO ||
    phase === PHASES.DESEMPATE_RELAMPAGO
  ) {
    if (phase === PHASES.PRE_RELAMPAGO) {
      return (
        <div className="max-w-xl mx-auto px-4 py-8">
          <div className="surface-card p-8 text-center space-y-6">
            <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-amber-400 via-[#7C3AED] to-[#10B981] flex items-center justify-center shadow-lg">
              <Zap className="w-9 h-9 text-white" />
            </div>
            <h2 className="font-display font-bold text-3xl text-slate-900 dark:text-white">
              Rodada Relâmpago!
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Cada jogador pega o aparelho na sua vez, lê os 3 itens em voz alta (sem mostrar a Palavra-Chave!) e todos competem para adivinhar!
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {LIGHTNING_DURATIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPreLightningDuration(opt.value)}
                  className={`py-2 rounded-xl text-xs font-bold border-2 ${
                    preLightningDuration === opt.value
                      ? 'border-emerald-500 bg-emerald-500 text-white'
                      : 'border-slate-200 dark:border-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => handleStartLightning(preLightningDuration, false)}
              className="btn-primary w-full py-4 text-base"
            >
              <Zap className="w-5 h-5" /> Iniciar Rodada Relâmpago
            </button>
          </div>
        </div>
      );
    }

    const readerUid = turnOrder[lightningIdx % turnOrder.length];
    const reader = playersMap[readerUid];
    const eligibleGuessers = playersList.filter((p) => {
      if (p.id === readerUid) return false;
      if (!lightningIsTiebreaker) return true;
      return isTeams ? tiedLeaderIds.includes(p.teamId) : tiedLeaderIds.includes(p.id);
    });

    if (lightningStatus === 'WAITING') {
      return (
        <div className="max-w-xl mx-auto px-4 py-10">
          <div className="surface-card p-8 text-center space-y-6">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-extrabold uppercase">
              <Zap className="w-3.5 h-3.5" />
              {lightningIsTiebreaker
                ? 'Desempate Relâmpago'
                : `Carta ${lightningIdx + 1} de ${lightningDeck.length}`}
            </span>
            <div className="flex flex-col items-center gap-3">
              <AvatarBadge icon={reader.avatarIcon} color={reader.avatarColor} size="xl" ring />
              <h2 className="font-display font-bold text-3xl text-slate-900 dark:text-white">
                Passe o aparelho para {reader.name}!
              </h2>
              <p className="text-sm text-slate-500">
                Só {reader.name} pode ver a carta para ler os 3 itens em voz alta.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setLightningStatus('ACTIVE');
                if (settings.lightningDuration > 0) {
                  setLightningEndTime(Date.now() + settings.lightningDuration * 1000);
                }
              }}
              className="btn-emerald w-full py-4 text-lg rounded-2xl"
            >
              <Play className="w-5 h-5 fill-current" /> Revelar Carta Relâmpago
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-4xl mx-auto px-4 py-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold uppercase text-white bg-gradient-to-r from-[#6D28D9] to-[#10B981]">
            <Zap className="w-3.5 h-3.5" />
            Leitor: {reader.name}
          </span>
          {settings.lightningDuration > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (lightningStatus === 'ACTIVE') {
                    setLightningPausedMs(Math.max(0, (lightningEndTime || 0) - Date.now()));
                    setLightningEndTime(null);
                    setLightningStatus('PAUSED');
                  } else {
                    setLightningEndTime(Date.now() + (lightningPausedMs || 10000));
                    setLightningPausedMs(null);
                    setLightningStatus('ACTIVE');
                  }
                }}
                className="px-3 py-1.5 rounded-full text-xs font-extrabold bg-amber-500/15 text-amber-700 dark:text-amber-300"
              >
                {lightningStatus === 'PAUSED' ? 'Retomar' : 'Pausar'}
              </button>
              <TimerRing
                turnEndTime={lightningEndTime}
                durationSec={settings.lightningDuration}
                status={lightningStatus}
                pausedRemainingMs={lightningPausedMs}
                size="sm"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6">
            <CardDisplay card={lightningCard} lightningMode largeText={largeCard} />
          </div>
          <div className="lg:col-span-6 surface-card p-5 space-y-4">
            <h3 className="font-display font-bold text-xl text-slate-900 dark:text-white">
              Quem acertou a Palavra-Chave?
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {eligibleGuessers.map((p) => {
                const t = isTeams ? teams[p.teamId] : null;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleResolveLightning(p.id)}
                    className="flex items-center gap-2 p-3 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/20 border-2 border-emerald-500/40 text-left"
                  >
                    <AvatarBadge icon={p.avatarIcon} color={p.avatarColor} size="xs" />
                    <div className="min-w-0">
                      <p className="font-bold text-sm truncate">{p.name}</p>
                      {t && (
                        <p className="text-[11px] font-extrabold truncate" style={{ color: t.color }}>
                          {t.name}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => handleResolveLightning(null)}
              className="btn-ghost w-full py-3.5 text-rose-500 border border-rose-500/30"
            >
              <XCircle className="w-4 h-4" /> Ninguém acertou (Descartar)
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== RENDER: SCOREBOARDS & FINAL PODIUM ====================
  if (
    phase === PHASES.PLACAR_1 ||
    phase === PHASES.PLACAR_2 ||
    phase === PHASES.PLACAR_RELAMPAGO ||
    phase === PHASES.FFA_PLACAR_1 ||
    phase === PHASES.FFA_PLACAR_2 ||
    phase === PHASES.PLACAR_FINAL
  ) {
    const isFinal = phase === PHASES.PLACAR_FINAL;
    const pickTopStat = (statMap) => {
      const entries = Object.entries(statMap || {}).filter(([, v]) => v > 0);
      if (entries.length === 0) return null;
      entries.sort((a, b) => b[1] - a[1]);
      const [uid, value] = entries[0];
      const player = playersMap[uid];
      if (!player) return null;
      return { player, team: isTeams ? teams[player.teamId] : null, value };
    };
    const awards = isFinal
      ? [
          { id: 'tips', title: 'Mestre das Dicas', icon: Award, color: 'text-emerald-500 bg-emerald-500/15', top: pickTopStat(stats.guessedByPlayer), unit: 'acertos' },
          { id: 'mime', title: 'Rei da Mímica', icon: Flame, color: 'text-[#7C3AED] bg-violet-500/15', top: pickTopStat(stats.guessedInR3ByPlayer), unit: 'na R3' },
          { id: 'light', title: 'Raio no Relâmpago', icon: Zap, color: 'text-amber-500 bg-amber-500/15', top: pickTopStat(stats.lightningWinsByPlayer), unit: 'acertos' },
          { id: 'fouls', title: 'Campeão das Faltas', icon: AlertOctagon, color: 'text-rose-500 bg-rose-500/15', top: pickTopStat(stats.foulsByPlayer), unit: 'faltas' },
        ].filter((a) => a.top !== null)
      : [];

    return (
      <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        <div className="surface-card p-6 sm:p-8 text-center space-y-4">
          {isFinal && hasTie ? (
            <div className="space-y-4">
              <h2 className="font-display font-bold text-3xl text-slate-900 dark:text-white">
                Empate no 1º Lugar!
              </h2>
              <p className="text-sm text-slate-500">
                Empate com {standings[0]?.total} pontos! Vamos decidir na Rodada Relâmpago de Desempate.
              </p>
              <button
                type="button"
                onClick={() => handleStartLightning(settings.lightningDuration || 0, true)}
                className="btn-primary px-8 py-4"
              >
                <Zap className="w-5 h-5" /> Iniciar Desempate Relâmpago
              </button>
            </div>
          ) : isFinal && winner ? (
            <div className="space-y-3">
              <div className="w-20 h-20 mx-auto rounded-3xl bg-gradient-to-br from-amber-400 via-yellow-500 to-emerald-500 flex items-center justify-center shadow-xl">
                <Trophy className="w-10 h-10 text-white" />
              </div>
              <h2 className="font-display font-bold text-3xl sm:text-4xl text-slate-900 dark:text-white">
                {isTeams ? `Equipe Campeã: ${winner.name}!` : `${winner.name} venceu!`}
              </h2>
              <p className="text-base font-bold text-emerald-500">{winner.total} pontos</p>
            </div>
          ) : (
            <h2 className="font-display font-bold text-3xl text-slate-900 dark:text-white">
              Placar Parcial
            </h2>
          )}
        </div>

        <div className="surface-card p-5 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] font-extrabold uppercase text-slate-400">
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">{isTeams ? 'Equipe' : 'Jogador'}</th>
                <th className="py-2 px-2 text-center">R1</th>
                <th className="py-2 px-2 text-center">R2</th>
                {isTeams && <th className="py-2 px-2 text-center">⚡</th>}
                <th className="py-2 px-2 text-center">R3</th>
                <th className="py-2 pl-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/5 text-sm">
              {standings.map((item, idx) => (
                <tr key={item.id}>
                  <td className="py-3 pr-3 font-extrabold">
                    {idx < 3 ? <Medal className="w-4 h-4 text-amber-500" /> : `${idx + 1}º`}
                  </td>
                  <td className="py-3 pr-3 font-bold">{item.name}</td>
                  <td className="py-3 px-2 text-center tabular-nums">{item.breakdown.r1}</td>
                  <td className="py-3 px-2 text-center tabular-nums">{item.breakdown.r2}</td>
                  {isTeams && (
                    <td className="py-3 px-2 text-center tabular-nums text-amber-500 font-bold">
                      {item.breakdown.relampago}
                    </td>
                  )}
                  <td className="py-3 px-2 text-center tabular-nums">{item.breakdown.r3}</td>
                  <td className="py-3 pl-3 text-right font-display font-bold text-xl text-emerald-500">
                    {item.total}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {isFinal && awards.length > 0 && (
          <div className="surface-card p-5 space-y-3">
            <h3 className="font-display font-bold text-lg">Destaques Individuais</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {awards.map((a) => {
                const Icon = a.icon;
                return (
                  <div key={a.id} className="rounded-2xl p-3 bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 space-y-2">
                    <div className="flex items-center gap-2">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${a.color}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="font-bold text-sm">{a.title}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold">{a.top.player.name}</span>
                      <span className="font-extrabold text-emerald-500">{a.top.value} {a.unit}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-center">
          <button type="button" onClick={handleAdvanceFromScoreboard} className="btn-emerald px-8 py-4 text-base">
            {isFinal ? <RotateCcw className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
            {isFinal ? 'Jogar Novamente (Mesmo Grupo)' : 'Próxima Rodada'}
          </button>
        </div>
      </div>
    );
  }

  // ==================== RENDER: GAMEPLAY (HANDOFF -> ACTIVE -> REVIEW) ====================
  const totalRoundRemaining = turnOrder.reduce((s, uid) => s + (playerHandCounts[uid] || 0), 0);
  const myHandCount = (playerHands[activePlayerId] || []).length;
  const maxPasses = settings.maxPassesPerTurn || 0;
  const passesLeft = maxPasses > 0 ? Math.max(0, maxPasses - turnPassedCount) : null;
  const canPassNow = passesLeft === null || passesLeft > 0;
  const nextPlayer = getNextPlayerInOrder(
    { turnOrder, turnIndex, playerHandCounts, ffaTurnsCompletedInRound: ffaTurnsCompleted },
    playersMap,
    isTeams
  );

  return (
    <div className="max-w-3xl mx-auto px-4 py-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase bg-[#6D28D9] text-white">
            <Sparkles className="w-3.5 h-3.5" /> {rule.badge}
          </span>
          <span className={`px-3 py-1 rounded-full text-xs font-extrabold ${activeCategory.badgeClass}`}>
            {activeCategory.shortLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {(turnStatus === 'ACTIVE' || turnStatus === 'PAUSED') && (
            <button
              type="button"
              onClick={handleTogglePause}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold ${
                turnStatus === 'PAUSED'
                  ? 'bg-emerald-500 text-white'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40'
              }`}
            >
              {turnStatus === 'PAUSED' ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5" />}
              {turnStatus === 'PAUSED' ? 'Retomar' : 'Pausar'}
            </button>
          )}
          <span className="px-3 py-1 rounded-full bg-white dark:bg-[#14141C] border border-slate-200 dark:border-white/10 text-xs font-bold">
            Mão: {turnStatus === 'ACTIVE' || turnStatus === 'PAUSED' ? drawPile.length + tempPile.length + (currentCard ? 1 : 0) : myHandCount}
            {isTeams && ` • Rodada: ${totalRoundRemaining}`}
          </span>
        </div>
      </div>

      {lastEventMsg && (
        <div className="rounded-2xl bg-[#E9D5FF]/60 dark:bg-[#6D28D9]/20 border border-[#C084FC]/40 px-4 py-2 text-xs sm:text-sm font-bold text-[#5B21B6] dark:text-[#E9D5FF] text-center">
          {lastEventMsg}
        </div>
      )}

      {turnStatus === 'WAITING' ? (
        /* PASS-THE-DEVICE HANDOFF SCREEN */
        <div className="surface-card p-6 sm:p-10 text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#E9D5FF] dark:bg-[#6D28D9]/30 text-[#6D28D9] dark:text-[#E9D5FF] text-xs font-extrabold uppercase">
            <EyeOff className="w-3.5 h-3.5" /> Passe o aparelho — Anti-Spoiler
          </div>

          <div className="flex flex-col items-center gap-2">
            <AvatarBadge icon={activePlayer.avatarIcon} color={activePlayer.avatarColor} size="xl" ring />
            <h2 className="font-display font-bold text-3xl text-slate-900 dark:text-white">
              Vez de {activePlayer.name}!
            </h2>
            {activeTeam && (
              <span
                className="px-3 py-0.5 rounded-full text-xs font-extrabold text-white"
                style={{ backgroundColor: activeTeam.color }}
              >
                {activeTeam.name}
              </span>
            )}
            <p className="text-sm text-slate-500 max-w-md pt-1">{rule.summary}</p>
          </div>

          {/* Mini live scoreboard */}
          <div className="flex flex-wrap justify-center gap-2">
            {standings.map((s) => (
              <span
                key={s.id}
                className="px-3 py-1 rounded-xl bg-slate-100 dark:bg-white/5 text-xs font-bold"
              >
                {s.name}: <strong className="text-emerald-500">{s.total}</strong>
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={handleStartTurn}
            className="btn-emerald w-full py-5 text-lg sm:text-xl rounded-3xl shadow-xl shadow-emerald-600/30"
          >
            <Play className="w-6 h-6 fill-current" />
            Sou {activePlayer.name}! Começar {getPlayerEffectiveSec(activePlayerId)}s
          </button>

          {nextPlayer && (
            <p className="text-xs font-bold text-slate-400">
              Próximo depois: {nextPlayer.name}
            </p>
          )}
        </div>
      ) : turnStatus === 'REVIEW' ? (
        /* SELF REVIEW BEFORE HANDING BACK DEVICE */
        <div className="surface-card p-6 space-y-5">
          <div className="text-center space-y-1">
            <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
              {activePlayer.name}, revise seu turno
            </h2>
            <p className="text-xs text-slate-500">
              Ajuste qualquer clique acidental antes de ocultar a tela e passar o aparelho!
            </p>
          </div>
          <div className="space-y-2">
            {turnHistory.map((item, idx) => (
              <div
                key={idx}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10"
              >
                <span className="font-display font-bold text-base">
                  {item.card?.[activeCategory.field]}
                </span>
                <div className="flex gap-1.5">
                  {[
                    { key: 'guessed', label: 'Acertou (+1)', cls: 'bg-emerald-500 text-white border-emerald-500' },
                    { key: 'passed', label: 'Passou (0)', cls: 'bg-[#7C3AED] text-white border-[#7C3AED]' },
                    { key: 'foul', label: 'Falta (-1)', cls: 'bg-rose-500 text-white border-rose-500' },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handleUpdateReviewItem(idx, opt.key)}
                      className={`px-2.5 py-1 rounded-xl text-xs font-extrabold border ${
                        item.outcome === opt.key ? opt.cls : 'border-slate-200 dark:border-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => finalizeLocalTurn(drawPile, tempPile, currentCard, '')}
            className="btn-emerald w-full py-4 text-base"
          >
            <EyeOff className="w-5 h-5" /> Confirmar e Ocultar Tela
          </button>
        </div>
      ) : (
        /* ACTIVE TURN */
        <div className="max-w-lg mx-auto space-y-3.5">
          <div className="surface-card p-3.5 flex items-center justify-between gap-2">
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase text-emerald-500">
                {activePlayer.name} • {rule.shortTitle}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={toggleLargeCard}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                    largeCard ? 'bg-[#7C3AED] text-white' : 'bg-slate-100 dark:bg-white/10'
                  }`}
                >
                  {largeCard ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                  {largeCard ? 'Normal' : 'Fonte Grande'}
                </button>
                {turnHistory.length > 0 && (
                  <button
                    type="button"
                    disabled={turnStatus === 'PAUSED'}
                    onClick={handleUndo}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Desfazer
                  </button>
                )}
              </div>
            </div>

            <TimerRing
              turnEndTime={turnEndTime}
              durationSec={effectiveDurationSec}
              status={turnStatus}
              pausedRemainingMs={pausedRemainingMs}
              onTimeUp={handleTimeUp}
              isController={true}
              size="sm"
            />
          </div>

          <CardDisplay card={currentCard} activeCategoryId={activeCategoryId} largeText={largeCard} />

          {!isTeams && pickingFfaGuesser ? (
            <div className="surface-card p-4 space-y-3 border-2 border-emerald-500">
              <div className="flex items-center justify-between">
                <h4 className="font-display font-bold text-base">Quem acertou? (+1 pt pra vocês dois)</h4>
                <button type="button" onClick={() => setPickingFfaGuesser(false)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {playersList
                  .filter((p) => p.id !== activePlayerId)
                  .map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleCorrect(p.id)}
                      className="flex items-center gap-2 p-3 rounded-2xl bg-emerald-500/10 border-2 border-emerald-500/40 font-bold text-sm"
                    >
                      <AvatarBadge icon={p.avatarIcon} color={p.avatarColor} size="xs" />
                      {p.name}
                    </button>
                  ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={turnStatus === 'PAUSED'}
                onClick={isTeams ? () => handleCorrect(null) : () => setPickingFfaGuesser(true)}
                className="btn-emerald w-full py-5 text-xl rounded-3xl"
              >
                <Check className="w-7 h-7 stroke-[3]" /> Acertou!
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={turnStatus === 'PAUSED' || !canPassNow}
                  onClick={() => handlePass(false)}
                  className="btn-lilac py-4 rounded-2xl flex-col gap-0.5"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <SkipForward className="w-5 h-5" /> Passar
                  </span>
                  {passesLeft !== null && (
                    <span className="text-[10px]">
                      {passesLeft > 0 ? `Restam ${passesLeft}` : 'Limite atingido'}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  disabled={turnStatus === 'PAUSED'}
                  onClick={() => handlePass(true)}
                  className="inline-flex flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#6D28D9]/15 dark:bg-[#6D28D9]/30 text-[#5B21B6] dark:text-[#E9D5FF] border border-[#7C3AED]/40 font-bold py-4"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <AlertOctagon className="w-5 h-5 text-rose-500" /> Falta
                  </span>
                  <span className="text-[10px]">-1 pt • Passa a carta</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
