import { CATEGORIES, DECK_THEME_FILTERS, GAME_MODES } from './constants';

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ';

export function generateRoomCode(length = 5) {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export function shuffleArray(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Calculates interleaved turn order across teams:
 * e.g. Team A [p1, p2], Team B [p3, p4] => [p1, p3, p2, p4]
 */
export function buildInterleavedTurnOrder(teamsMap, playersMap) {
  const teamIds = Object.keys(teamsMap || {}).sort();
  const queues = teamIds
    .map((tid) => {
      const members = Object.values(playersMap || {})
        .filter((p) => p.teamId === tid)
        .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0))
        .map((p) => p.id);
      return members;
    })
    .filter((q) => q.length > 0);

  if (queues.length === 0) return [];

  const maxLen = Math.max(...queues.map((q) => q.length));
  const order = [];
  for (let roundIdx = 0; roundIdx < maxLen; roundIdx++) {
    for (let t = 0; t < queues.length; t++) {
      const q = queues[t];
      if (q[roundIdx]) {
        order.push(q[roundIdx]);
      }
    }
  }
  return order;
}

export function buildFfaTurnOrder(playersMap) {
  return Object.values(playersMap || {})
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0))
    .map((p) => p.id);
}

export function getRequiredCardsCount(mode, playerCount) {
  if (mode === GAME_MODES.TEAMS) {
    // 8 cards per player for Draft + 1 per player for Lightning + 4 reserve for potential Tiebreaker
    return playerCount * 9 + 4;
  }
  // FFA: each player receives 5 + (N - 1) = 4 + N cards, plus 4 reserve for potential Tiebreaker
  return playerCount * (4 + playerCount) + 4;
}

export function getCardCategoryContent(card, categoryId) {
  const cat = CATEGORIES[categoryId] || CATEGORIES.PERSONALIDADES;
  return {
    category: cat,
    title: card?.[cat.field] || '',
    subtype: card?.[cat.subtypeField] || '',
    keyword: card?.palavra_chave || '',
  };
}

export function computeTeamTotals(teamsMap, scores) {
  const teamScores = scores?.teams || {};
  return Object.values(teamsMap || {})
    .map((team) => {
      const s = teamScores[team.id] || {};
      const r1 = s.r1 || 0;
      const r2 = s.r2 || 0;
      const relampago = s.relampago || 0;
      const r3 = s.r3 || 0;
      const desempate = s.desempate || 0;
      const total = r1 + r2 + relampago + r3 + desempate;
      return {
        ...team,
        breakdown: { r1, r2, relampago, r3, desempate },
        total,
      };
    })
    .sort((a, b) => b.total - a.total);
}

export function computeFfaTotals(playersMap, scores) {
  const playerScores = scores?.players || {};
  return Object.values(playersMap || {})
    .map((player) => {
      const s = playerScores[player.id] || {};
      const r1 = s.r1 || 0;
      const r2 = s.r2 || 0;
      const r3 = s.r3 || 0;
      const desempate = s.desempate || 0;
      const total = r1 + r2 + r3 + desempate;
      return {
        ...player,
        breakdown: { r1, r2, r3, desempate },
        total,
      };
    })
    .sort((a, b) => b.total - a.total);
}

export function getTiedLeaderIds(standings) {
  if (!standings || standings.length < 2) return [];
  const topScore = standings[0].total;
  const leaders = standings.filter((item) => item.total === topScore);
  return leaders.length > 1 ? leaders.map((l) => l.id) : [];
}

export function getActivePlayersList(playersMap) {
  return Object.values(playersMap || {})
    .filter((p) => p.role !== 'spectator')
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
}

export function getSpectatorsList(playersMap) {
  return Object.values(playersMap || {})
    .filter((p) => p.role === 'spectator')
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
}

export function getUnevenTeamInfo(teamsMap, playersMap) {
  const activePlayers = getActivePlayersList(playersMap);
  const teamSizes = Object.values(teamsMap || {})
    .map((t) => ({
      team: t,
      count: activePlayers.filter((p) => p.teamId === t.id).length,
    }))
    .filter((x) => x.count > 0);

  if (teamSizes.length < 2) {
    return { isUneven: false, minSize: 0, maxSize: 0, smallerTeamIds: [], cardsPerTeam: 0 };
  }

  const counts = teamSizes.map((x) => x.count);
  const maxSize = Math.max(...counts);
  const minSize = Math.min(...counts);
  const isUneven = maxSize !== minSize;
  const smallerTeamIds = teamSizes.filter((x) => x.count < maxSize).map((x) => x.team.id);

  return {
    isUneven,
    minSize,
    maxSize,
    smallerTeamIds,
    cardsPerTeam: maxSize * 5,
    extraBonusSeconds: isUneven ? 5 : 0,
  };
}

export function getCardThemes(card) {
  if (Array.isArray(card?.tags) && card.tags.length > 0) {
    return card.tags;
  }
  const haystack = [
    card?.subtipo_personalidade,
    card?.subtipo_filmes_tv_musica,
    card?.subtipo_vale_tudo,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const matched = DECK_THEME_FILTERS.filter((theme) =>
    theme.keywords.some((kw) => haystack.includes(kw))
  ).map((t) => t.id);

  return matched.length > 0 ? matched : ['PERSONAGENS'];
}

export function filterCardsByThemes(cards, selectedThemes = []) {
  if (!selectedThemes || selectedThemes.length === 0) return cards;
  return cards.filter((card) => {
    const cardThemes = getCardThemes(card);
    return cardThemes.some((t) => selectedThemes.includes(t));
  });
}

export function getNextPlayerInOrder(game, playersMap, isTeamsMode) {
  const turnOrder = game?.turnOrder || [];
  if (turnOrder.length < 2) return null;
  const currentIdx = game?.turnIndex ?? 0;

  if (!isTeamsMode) {
    const completed = (game?.ffaTurnsCompletedInRound || 0) + 1;
    if (completed >= turnOrder.length) return null;
    const nextUid = turnOrder[(currentIdx + 1) % turnOrder.length];
    return playersMap?.[nextUid] || null;
  }

  const handCounts = game?.playerHandCounts || {};
  for (let step = 1; step <= turnOrder.length; step++) {
    const idx = (currentIdx + step) % turnOrder.length;
    const uid = turnOrder[idx];
    if ((handCounts[uid] ?? 1) > 0 && idx !== currentIdx) {
      return playersMap?.[uid] || null;
    }
  }
  return null;
}
