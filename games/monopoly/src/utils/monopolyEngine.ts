import type { PlayerProfile } from '@hub/game-sdk';
import classicBoard from '../boards/classic-ptbr.json';
import type {
  BoardConfig,
  DeckCard,
  MonopolyPreset,
  MonopolyRoomState,
  MonopolySettings,
  TradeOffer,
  TurnSubPhase,
} from '../types';
import {
  calculateNetWorth,
  calculateRent,
  canBuildOnSpace,
  canSellBuildingOnSpace,
  groupHasAnyBuildings,
} from './boardValidator';

export function cloneState<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

export function getPresetSettings(preset: MonopolyPreset): MonopolySettings {
  if (preset === 'TURBO') {
    return {
      preset: 'TURBO',
      startingMoney: 1200,
      freeParkingPot: true,
      doubleGoBonus: true,
      mandatoryAuction: true,
      rentInJail: true,
      turnTimerSec: 60,
      turboInitialProperties: 2,
      timeLimitMin: 45,
      roundLimit: 0,
      fastBuild: true,
      limitedBankStock: false,
    };
  }
  return {
    preset: 'CLASSIC',
    startingMoney: 1500,
    freeParkingPot: false,
    doubleGoBonus: false,
    mandatoryAuction: true,
    rentInJail: true,
    turnTimerSec: 0,
    turboInitialProperties: 0,
    timeLimitMin: 0,
    roundLimit: 0,
    fastBuild: false,
    limitedBankStock: true,
  };
}

function appendLog(
  state: MonopolyRoomState,
  text: string,
  type: 'info' | 'money' | 'jail' | 'trade' | 'auction' | 'card' = 'info'
) {
  const logs = [...(state.logs || [])];
  logs.unshift({
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    text,
    timestamp: Date.now(),
    type,
  });
  state.logs = logs.slice(0, 50);
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function activePlayerIds(state: MonopolyRoomState): string[] {
  return (state.turnOrder || []).filter(
    (uid) => state.players?.[uid] && !state.players[uid].bankrupt
  );
}

function refreshTurnTimer(state: MonopolyRoomState) {
  state.turnEndsAt =
    state.settings.turnTimerSec > 0 ? Date.now() + state.settings.turnTimerSec * 1000 : null;
}

/**
 * Resolves whether the active player gets to roll again (doubles rolled while not in jail)
 * or proceeds to END_TURN. Refreshes the turn timer when granting an extra roll.
 */
function nextPostLandSubPhase(state: MonopolyRoomState, uid: string): TurnSubPhase {
  const player = state.players[uid];
  if (player && !player.inJail && state.doublesCount > 0 && !state.hasRolled) {
    refreshTurnTimer(state);
    return 'ROLL';
  }
  return 'END_TURN';
}

function ensureStats(state: MonopolyRoomState) {
  if (!state.stats) {
    state.stats = {
      highestRent: 0,
      highestRentPayer: '',
      highestRentReceiver: '',
      totalTrades: 0,
      totalAuctions: 0,
    };
  }
  return state.stats;
}

function checkWinnerIfOneLeft(state: MonopolyRoomState): boolean {
  const alive = activePlayerIds(state);
  if (alive.length <= 1) {
    state.phase = 'FINISHED';
    state.winnerId = alive[0] || null;
    state.subPhase = 'END_TURN';
    state.auction = null;
    state.pendingDebt = null;
    state.turnEndsAt = null;
    appendLog(
      state,
      `🏆 Fim de jogo! ${state.players[alive[0]]?.name || 'Vencedor'} conquistou o monopólio!`,
      'info'
    );
    return true;
  }
  return false;
}

export function applyFinishByNetWorth(state: MonopolyRoomState, reason: string): MonopolyRoomState {
  const alive = activePlayerIds(state);
  const ranked = alive
    .map((uid) => ({ uid, nw: calculateNetWorth(state, state.players[uid]) }))
    .sort((a, b) => b.nw - a.nw);
  state.phase = 'FINISHED';
  state.winnerId = ranked[0]?.uid || null;
  state.subPhase = 'END_TURN';
  state.auction = null;
  state.pendingDebt = null;
  state.turnEndsAt = null;
  appendLog(
    state,
    `🏆 ${reason} Vencedor por patrimônio líquido: ${state.players[ranked[0]?.uid]?.name || ''}!`,
    'info'
  );
  return state;
}

function chargePlayer(
  state: MonopolyRoomState,
  debtorId: string,
  creditorId: string | null,
  amount: number,
  reason: string
): boolean {
  const debtor = state.players[debtorId];
  if (!debtor || amount <= 0) return true;

  if (debtor.money >= amount) {
    debtor.money -= amount;
    if (creditorId && state.players[creditorId]) {
      state.players[creditorId].money += amount;
      const stats = ensureStats(state);
      if (amount > (stats.highestRent || 0)) {
        state.stats = {
          ...stats,
          highestRent: amount,
          highestRentPayer: debtor.name,
          highestRentReceiver: state.players[creditorId].name,
        };
      }
    } else if (state.settings.freeParkingPot) {
      state.freeParkingPot = (state.freeParkingPot || 0) + amount;
    }
    return true;
  }

  state.pendingDebt = { debtorId, creditorId, amount, reason };
  state.subPhase = 'PAY_DEBT';
  appendLog(
    state,
    `⚠️ ${debtor.name} precisa levantar ${state.boardConfig.currencySymbol} ${amount} (${reason})!`,
    'money'
  );
  return false;
}

function handleLandOnSpace(
  state: MonopolyRoomState,
  uid: string,
  diceTotal: number,
  depth = 0
) {
  if (depth > 3) return;
  const player = state.players[uid];
  const space = state.boardConfig.spaces[player.position];
  const sym = state.boardConfig.currencySymbol;
  if (!space) return;

  if (space.type === 'GO') {
    if (state.settings.doubleGoBonus) {
      player.money += state.boardConfig.passGoAmount;
      appendLog(
        state,
        `🎉 ${player.name} caiu exatamente no Início e ganhou bônus extra de ${sym} ${state.boardConfig.passGoAmount}!`,
        'money'
      );
    }
    state.subPhase = nextPostLandSubPhase(state, uid);
    return;
  }

  if (space.type === 'FREE_PARKING') {
    if (state.settings.freeParkingPot && state.freeParkingPot > 0) {
      const pot = state.freeParkingPot;
      player.money += pot;
      state.freeParkingPot = 0;
      appendLog(
        state,
        `🎉 ${player.name} caiu na Parada Livre e recolheu ${sym} ${pot}!`,
        'money'
      );
    } else {
      appendLog(state, `${player.name} descansou na Parada Livre.`, 'info');
    }
    state.subPhase = nextPostLandSubPhase(state, uid);
    return;
  }

  if (space.type === 'JAIL') {
    appendLog(state, `${player.name} está apenas de visita na Prisão.`, 'info');
    state.subPhase = nextPostLandSubPhase(state, uid);
    return;
  }

  if (space.type === 'GO_TO_JAIL') {
    player.position = 10;
    player.inJail = true;
    player.jailTurns = 0;
    state.doublesCount = 0;
    state.hasRolled = true;
    state.subPhase = 'END_TURN';
    appendLog(state, `🚔 ${player.name} foi direto para a Prisão!`, 'jail');
    return;
  }

  if (space.type === 'TAX') {
    const tax = space.taxAmount || 100;
    appendLog(state, `${player.name} caiu em ${space.name} (${sym} ${tax}).`, 'money');
    const paid = chargePlayer(state, uid, null, tax, space.name);
    if (paid) state.subPhase = nextPostLandSubPhase(state, uid);
    return;
  }

  if (space.type === 'CHANCE' || space.type === 'CHEST') {
    const deck: DeckCard[] =
      space.type === 'CHANCE' ? state.boardConfig.chanceCards : state.boardConfig.chestCards;
    const card = deck[Math.floor(Math.random() * deck.length)];
    state.lastCardDrawn = {
      deck: space.type,
      text: card.text,
      playerName: player.name,
    };
    appendLog(
      state,
      `🃏 ${player.name} tirou ${space.type === 'CHANCE' ? 'Sorte' : 'Cofre'}: "${card.text}"`,
      'card'
    );
    executeDeckCard(state, uid, card, diceTotal, depth + 1);
    return;
  }

  // PROPERTY | STATION | UTILITY
  const own = state.ownership?.[space.index];
  if (!own) {
    state.pendingSpaceIndex = space.index;
    state.subPhase = 'DECIDE_BUY';
    return;
  }

  if (own.ownerId === uid) {
    appendLog(state, `${player.name} visitou sua própria propriedade (${space.name}).`, 'info');
    state.subPhase = nextPostLandSubPhase(state, uid);
    return;
  }

  const rent = calculateRent(state, space.index, diceTotal);
  if (rent <= 0) {
    appendLog(state, `${player.name} caiu em ${space.name}, mas não há aluguel a pagar.`, 'info');
    state.subPhase = nextPostLandSubPhase(state, uid);
    return;
  }

  const ownerName = state.players[own.ownerId]?.name || 'Dono';
  appendLog(
    state,
    `💸 ${player.name} caiu em ${space.name} e pagou ${sym} ${rent} de aluguel para ${ownerName}.`,
    'money'
  );
  const paid = chargePlayer(state, uid, own.ownerId, rent, `Aluguel de ${space.name}`);
  if (paid) state.subPhase = nextPostLandSubPhase(state, uid);
}

function executeDeckCard(
  state: MonopolyRoomState,
  uid: string,
  card: DeckCard,
  diceTotal: number,
  depth: number
) {
  const player = state.players[uid];
  const sym = state.boardConfig.currencySymbol;

  switch (card.action) {
    case 'RECEIVE_BANK': {
      player.money += card.value || 0;
      state.subPhase = nextPostLandSubPhase(state, uid);
      break;
    }
    case 'PAY_BANK': {
      const paid = chargePlayer(state, uid, null, card.value || 0, card.text);
      if (paid) state.subPhase = nextPostLandSubPhase(state, uid);
      break;
    }
    case 'GO_TO_JAIL': {
      player.position = 10;
      player.inJail = true;
      player.jailTurns = 0;
      state.doublesCount = 0;
      state.hasRolled = true;
      state.subPhase = 'END_TURN';
      break;
    }
    case 'GET_OUT_OF_JAIL_CARD': {
      player.jailCards = (player.jailCards || 0) + 1;
      state.subPhase = nextPostLandSubPhase(state, uid);
      break;
    }
    case 'MOVE_TO': {
      const target = card.targetIndex ?? 0;
      const from = player.position;
      if (target < from || target === 0) {
        player.money += state.boardConfig.passGoAmount;
        appendLog(
          state,
          `${player.name} passou pelo Início e recebeu ${sym} ${state.boardConfig.passGoAmount}.`,
          'money'
        );
      }
      player.position = target;
      handleLandOnSpace(state, uid, diceTotal, depth);
      break;
    }
    case 'MOVE_RELATIVE': {
      const nextPos = (player.position + (card.value || 0) + 40) % 40;
      player.position = nextPos;
      handleLandOnSpace(state, uid, diceTotal, depth);
      break;
    }
    case 'PAY_PER_BUILDING': {
      let houses = 0;
      let hotels = 0;
      Object.values(state.ownership || {}).forEach((own) => {
        if (own.ownerId === uid) {
          if (own.houses === 5) hotels++;
          else houses += own.houses || 0;
        }
      });
      const total = houses * (card.houseCost || 25) + hotels * (card.hotelCost || 100);
      if (total > 0) {
        const paid = chargePlayer(state, uid, null, total, 'Reforma de imóveis');
        if (paid) state.subPhase = nextPostLandSubPhase(state, uid);
      } else {
        state.subPhase = nextPostLandSubPhase(state, uid);
      }
      break;
    }
    case 'COLLECT_FROM_ALL': {
      const each = card.value || 25;
      activePlayerIds(state).forEach((otherId) => {
        if (otherId === uid) return;
        const other = state.players[otherId];
        const take = Math.min(other.money, each);
        other.money -= take;
        player.money += take;
      });
      state.subPhase = nextPostLandSubPhase(state, uid);
      break;
    }
    case 'PAY_ALL': {
      const each = card.value || 50;
      const others = activePlayerIds(state).filter((id) => id !== uid);
      const total = each * others.length;
      if (player.money >= total) {
        player.money -= total;
        others.forEach((id) => {
          state.players[id].money += each;
        });
        state.subPhase = nextPostLandSubPhase(state, uid);
      } else {
        chargePlayer(state, uid, null, total, 'Pagamento aos jogadores');
      }
      break;
    }
    default:
      state.subPhase = nextPostLandSubPhase(state, uid);
  }
}

function advanceTurnInPlace(state: MonopolyRoomState) {
  const order = state.turnOrder || [];
  let nextIdx = state.turnIndex;
  let wrapped = false;

  for (let step = 1; step <= order.length; step++) {
    const cand = (state.turnIndex + step) % order.length;
    if (cand <= state.turnIndex) wrapped = true;
    const p = state.players[order[cand]];
    if (p && !p.bankrupt) {
      nextIdx = cand;
      break;
    }
  }

  if (wrapped) {
    state.roundNumber = (state.roundNumber || 1) + 1;
    if (state.settings.roundLimit > 0 && state.roundNumber > state.settings.roundLimit) {
      applyFinishByNetWorth(state, `Limite de ${state.settings.roundLimit} rodadas atingido!`);
      return;
    }
  }

  if (state.meta.endsAt && Date.now() >= state.meta.endsAt) {
    applyFinishByNetWorth(state, 'Tempo limite da partida atingido!');
    return;
  }

  state.turnIndex = nextIdx;
  state.subPhase = 'ROLL';
  state.doublesCount = 0;
  state.hasRolled = false;
  state.pendingSpaceIndex = null;
  state.lastCardDrawn = null;
  refreshTurnTimer(state);
}

// ==================== EXPORTED PURE TRANSITIONS ====================

export function createInitialMonopolyState(
  code: string,
  hostUid: string,
  hostProfile: PlayerProfile,
  board?: BoardConfig
): MonopolyRoomState {
  const settings = getPresetSettings('CLASSIC');
  return {
    meta: {
      code,
      hostId: hostUid,
      createdAt: Date.now(),
    },
    phase: 'LOBBY',
    settings,
    boardConfig: (board || classicBoard) as BoardConfig,
    players: {
      [hostUid]: {
        id: hostUid,
        name: hostProfile.name.trim() || 'Jogador',
        avatarIcon: hostProfile.avatarIcon,
        avatarColor: hostProfile.avatarColor,
        money: settings.startingMoney,
        position: 0,
        inJail: false,
        jailTurns: 0,
        jailCards: 0,
        bankrupt: false,
        online: true,
        joinedAt: Date.now(),
      },
    },
    turnOrder: [hostUid],
    turnIndex: 0,
    roundNumber: 1,
    subPhase: 'ROLL',
    lastDice: null,
    doublesCount: 0,
    hasRolled: false,
    pendingSpaceIndex: null,
    pendingDebt: null,
    turnEndsAt: null,
    freeParkingPot: 0,
    bankHouses: 32,
    bankHotels: 12,
    ownership: {},
    auction: null,
    activeTrade: null,
    lastCardDrawn: null,
    lastMove: null,
    lastAcquisition: null,
    logs: [{ id: 'init', text: `Sala ${code} criada!`, timestamp: Date.now(), type: 'info' }],
    stats: {
      highestRent: 0,
      highestRentPayer: '',
      highestRentReceiver: '',
      totalTrades: 0,
      totalAuctions: 0,
    },
  };
}

export function applyStartMatch(state: MonopolyRoomState): MonopolyRoomState {
  if (state.phase !== 'LOBBY') return state;
  const playerIds = Object.values(state.players || {})
    .sort((a, b) => a.joinedAt - b.joinedAt)
    .map((p) => p.id);
  if (playerIds.length < 2) return state;

  const order = shuffle(playerIds);
  const now = Date.now();
  const ownership: Record<number, { ownerId: string; houses: number; mortgaged: boolean }> = {};

  order.forEach((uid) => {
    const p = state.players[uid];
    p.money = state.settings.startingMoney;
    p.position = 0;
    p.inJail = false;
    p.jailTurns = 0;
    p.jailCards = 0;
    p.bankrupt = false;
  });

  if (state.settings.preset === 'TURBO' && state.settings.turboInitialProperties > 0) {
    const buyable = shuffle(
      state.boardConfig.spaces.filter(
        (s) => s.type === 'PROPERTY' || s.type === 'STATION' || s.type === 'UTILITY'
      )
    );
    let cursor = 0;
    order.forEach((uid) => {
      for (let k = 0; k < state.settings.turboInitialProperties; k++) {
        const sp = buyable[cursor++];
        if (sp) {
          ownership[sp.index] = { ownerId: uid, houses: 0, mortgaged: false };
        }
      }
    });
  }

  state.phase = 'PLAYING';
  state.meta.startedAt = now;
  state.meta.matchId = `monopoly_${state.meta.code}_${now}`;
  state.meta.endsAt =
    state.settings.timeLimitMin > 0 ? now + state.settings.timeLimitMin * 60_000 : null;
  state.turnOrder = order;
  state.turnIndex = 0;
  state.roundNumber = 1;
  state.subPhase = 'ROLL';
  state.lastDice = null;
  state.doublesCount = 0;
  state.hasRolled = false;
  state.pendingSpaceIndex = null;
  state.pendingDebt = null;
  refreshTurnTimer(state);
  state.freeParkingPot = 0;
  state.bankHouses = 32;
  state.bankHotels = 12;
  state.ownership = ownership;
  state.auction = null;
  state.activeTrade = null;
  state.lastCardDrawn = null;
  state.lastMove = null;
  state.lastAcquisition = null;
  state.winnerId = null;
  state.stats = {
    highestRent: 0,
    highestRentPayer: '',
    highestRentReceiver: '',
    totalTrades: 0,
    totalAuctions: 0,
  };
  appendLog(
    state,
    `🎲 Partida iniciada (${state.settings.preset === 'TURBO' ? 'Modo Turbo' : 'Modo Clássico'})! Vez de ${state.players[order[0]].name}.`,
    'info'
  );
  return state;
}

export function applyRollDice(
  state: MonopolyRoomState,
  uid: string,
  forcedDice?: [number, number]
): MonopolyRoomState {
  if (state.phase !== 'PLAYING') return state;
  if (state.turnOrder[state.turnIndex] !== uid) return state;
  if (state.subPhase !== 'ROLL') return state;

  const player = state.players[uid];
  if (!player || player.bankrupt) return state;

  const d1 = forcedDice ? forcedDice[0] : Math.floor(Math.random() * 6) + 1;
  const d2 = forcedDice ? forcedDice[1] : Math.floor(Math.random() * 6) + 1;
  const total = d1 + d2;
  const isDouble = d1 === d2;
  state.lastDice = [d1, d2];

  const oldPos = player.position;
  const now = Date.now();

  if (player.inJail) {
    if (isDouble) {
      player.inJail = false;
      player.jailTurns = 0;
      state.doublesCount = 0;
      state.hasRolled = true;
      player.position = (oldPos + total) % 40;
      state.lastMove = {
        id: `${now}_${Math.random().toString(36).slice(2, 5)}`,
        uid,
        from: oldPos,
        to: player.position,
        steps: total,
        dice: [d1, d2],
        isDouble,
        timestamp: now,
      };
      appendLog(state, `🔓 ${player.name} tirou duplo (${d1}+${d2}) e saiu da Prisão!`, 'jail');
      handleLandOnSpace(state, uid, total);
      return state;
    }
    player.jailTurns += 1;
    if (player.jailTurns >= 3) {
      player.inJail = false;
      player.jailTurns = 0;
      const paid = chargePlayer(
        state,
        uid,
        null,
        state.boardConfig.jailBailAmount,
        'Fiança obrigatória (3º turno)'
      );
      player.position = (oldPos + total) % 40;
      state.hasRolled = true;
      state.lastMove = {
        id: `${now}_${Math.random().toString(36).slice(2, 5)}`,
        uid,
        from: oldPos,
        to: player.position,
        steps: total,
        dice: [d1, d2],
        isDouble,
        timestamp: now,
      };
      appendLog(
        state,
        `🔓 ${player.name} cumpriu 3 turnos, pagou fiança e avançou ${total}.`,
        'jail'
      );
      if (paid) handleLandOnSpace(state, uid, total);
      return state;
    }
    state.hasRolled = true;
    state.subPhase = 'END_TURN';
    state.lastMove = {
      id: `${now}_${Math.random().toString(36).slice(2, 5)}`,
      uid,
      from: oldPos,
      to: oldPos,
      steps: 0,
      dice: [d1, d2],
      isDouble: false,
      timestamp: now,
    };
    appendLog(
      state,
      `🔒 ${player.name} tirou ${d1}+${d2} e continua na Prisão (${player.jailTurns}/3).`,
      'jail'
    );
    return state;
  }

  if (isDouble) {
    state.doublesCount = (state.doublesCount || 0) + 1;
    if (state.doublesCount >= 3) {
      player.position = 10;
      player.inJail = true;
      player.jailTurns = 0;
      state.doublesCount = 0;
      state.hasRolled = true;
      state.subPhase = 'END_TURN';
      state.lastMove = {
        id: `${now}_${Math.random().toString(36).slice(2, 5)}`,
        uid,
        from: oldPos,
        to: 10,
        steps: 0,
        dice: [d1, d2],
        isDouble: true,
        timestamp: now,
      };
      appendLog(
        state,
        `🚔 ${player.name} tirou 3 duplos seguidos (${d1}+${d2}) e foi para a Prisão!`,
        'jail'
      );
      return state;
    }
  } else {
    state.doublesCount = 0;
    state.hasRolled = true;
  }

  const newPos = (oldPos + total) % 40;
  if (newPos < oldPos) {
    player.money += state.boardConfig.passGoAmount;
    appendLog(
      state,
      `💵 ${player.name} passou pelo Início e recebeu ${state.boardConfig.currencySymbol} ${state.boardConfig.passGoAmount}!`,
      'money'
    );
  }
  player.position = newPos;
  state.lastMove = {
    id: `${now}_${Math.random().toString(36).slice(2, 5)}`,
    uid,
    from: oldPos,
    to: newPos,
    steps: total,
    dice: [d1, d2],
    isDouble,
    timestamp: now,
  };
  const spaceName = state.boardConfig.spaces[newPos]?.name || '';
  appendLog(
    state,
    `🎲 ${player.name} tirou ${total} (${d1}+${d2})${isDouble ? ' DUPLO!' : ''} e caiu em ${spaceName}.`,
    'info'
  );
  handleLandOnSpace(state, uid, total);
  return state;
}

export function applyPayJailBail(state: MonopolyRoomState, uid: string): MonopolyRoomState {
  if (state.phase !== 'PLAYING' || state.turnOrder[state.turnIndex] !== uid) return state;
  const player = state.players[uid];
  if (!player?.inJail || state.subPhase !== 'ROLL') return state;
  const bail = state.boardConfig.jailBailAmount;
  if (player.money < bail) return state;
  player.money -= bail;
  if (state.settings.freeParkingPot) state.freeParkingPot = (state.freeParkingPot || 0) + bail;
  player.inJail = false;
  player.jailTurns = 0;
  appendLog(
    state,
    `🔓 ${player.name} pagou ${state.boardConfig.currencySymbol} ${bail} de fiança e saiu da Prisão!`,
    'jail'
  );
  return state;
}

export function applyUseJailCard(state: MonopolyRoomState, uid: string): MonopolyRoomState {
  if (state.phase !== 'PLAYING' || state.turnOrder[state.turnIndex] !== uid) return state;
  const player = state.players[uid];
  if (!player?.inJail || player.jailCards <= 0 || state.subPhase !== 'ROLL') return state;
  player.jailCards -= 1;
  player.inJail = false;
  player.jailTurns = 0;
  appendLog(state, `🃏 ${player.name} usou a carta "Saia Livre da Prisão"!`, 'jail');
  return state;
}

export function applyBuyPending(state: MonopolyRoomState, uid: string): MonopolyRoomState {
  if (state.turnOrder[state.turnIndex] !== uid || state.subPhase !== 'DECIDE_BUY') return state;
  const idx = state.pendingSpaceIndex;
  if (idx === null || idx === undefined) return state;
  const space = state.boardConfig.spaces[idx];
  const player = state.players[uid];
  const price = space?.price || 0;
  if (!space || !player || player.money < price || state.ownership?.[idx]) return state;

  player.money -= price;
  state.ownership = {
    ...(state.ownership || {}),
    [idx]: { ownerId: uid, houses: 0, mortgaged: false },
  };
  state.pendingSpaceIndex = null;
  state.lastAcquisition = {
    id: `${Date.now()}_${idx}`,
    uid,
    spaceIndex: idx,
    source: 'BUY',
    price,
    timestamp: Date.now(),
  };
  state.subPhase = nextPostLandSubPhase(state, uid);
  appendLog(
    state,
    `🏠 ${player.name} comprou a escritura de ${space.name} por ${state.boardConfig.currencySymbol} ${price}!`,
    'money'
  );
  return state;
}

export function applyDeclinePending(state: MonopolyRoomState, uid: string): MonopolyRoomState {
  if (state.turnOrder[state.turnIndex] !== uid || state.subPhase !== 'DECIDE_BUY') return state;
  const idx = state.pendingSpaceIndex;
  if (idx === null || idx === undefined) return state;
  const space = state.boardConfig.spaces[idx];

  if (state.settings.mandatoryAuction) {
    state.subPhase = 'AUCTION';
    state.auction = {
      spaceIndex: idx,
      highestBid: 0,
      highestBidderId: null,
      foldedIds: {},
      endsAt: Date.now() + 12_000,
      active: true,
    };
    const stats = ensureStats(state);
    state.stats = { ...stats, totalAuctions: (stats.totalAuctions || 0) + 1 };
    appendLog(state, `🔨 ${space.name} foi para LEILÃO!`, 'auction');
  } else {
    state.pendingSpaceIndex = null;
    state.subPhase = nextPostLandSubPhase(state, uid);
    appendLog(state, `${state.players[uid].name} recusou comprar ${space.name}.`, 'info');
  }
  return state;
}

export function applyPlaceAuctionBid(
  state: MonopolyRoomState,
  uid: string,
  increment: number
): MonopolyRoomState {
  if (state.subPhase !== 'AUCTION' || !state.auction?.active) return state;
  const player = state.players[uid];
  if (!player || player.bankrupt || state.auction.foldedIds?.[uid]) return state;
  const nextBid = (state.auction.highestBid || 0) + increment;
  if (player.money < nextBid) return state;

  state.auction.highestBid = nextBid;
  state.auction.highestBidderId = uid;
  state.auction.endsAt = Date.now() + 10_000;
  appendLog(
    state,
    `🔨 ${player.name} deu lance de ${state.boardConfig.currencySymbol} ${nextBid}!`,
    'auction'
  );
  return state;
}

export function applyFinalizeAuction(state: MonopolyRoomState): MonopolyRoomState {
  const auction = state.auction;
  if (!auction) return state;
  const space = state.boardConfig.spaces[auction.spaceIndex];
  const currentUid = state.turnOrder[state.turnIndex];

  if (auction.highestBidderId && auction.highestBid > 0) {
    const winner = state.players[auction.highestBidderId];
    if (winner && winner.money >= auction.highestBid) {
      winner.money -= auction.highestBid;
      state.ownership = {
        ...(state.ownership || {}),
        [auction.spaceIndex]: { ownerId: winner.id, houses: 0, mortgaged: false },
      };
      state.lastAcquisition = {
        id: `${Date.now()}_${auction.spaceIndex}`,
        uid: winner.id,
        spaceIndex: auction.spaceIndex,
        source: 'AUCTION',
        price: auction.highestBid,
        timestamp: Date.now(),
      };
      appendLog(
        state,
        `🔨 ${winner.name} arrematou ${space?.name} no leilão por ${state.boardConfig.currencySymbol} ${auction.highestBid}!`,
        'auction'
      );
    }
  } else {
    appendLog(state, `🔨 Ninguém deu lance por ${space?.name}. Permanece com o banco.`, 'auction');
  }
  state.auction = null;
  state.pendingSpaceIndex = null;
  state.subPhase = nextPostLandSubPhase(state, currentUid);
  return state;
}

export function applyFoldAuction(state: MonopolyRoomState, uid: string): MonopolyRoomState {
  if (state.subPhase !== 'AUCTION' || !state.auction?.active) return state;
  if (state.auction.highestBidderId === uid) return state;
  state.auction.foldedIds = { ...(state.auction.foldedIds || {}), [uid]: true };

  const alive = activePlayerIds(state);
  const remaining = alive.filter((id) => !state.auction!.foldedIds?.[id]);
  if ((remaining.length <= 1 && state.auction.highestBidderId) || remaining.length === 0) {
    applyFinalizeAuction(state);
  }
  return state;
}

export function applyBuildHouse(
  state: MonopolyRoomState,
  uid: string,
  spaceIndex: number
): MonopolyRoomState {
  if (state.phase !== 'PLAYING') return state;
  const check = canBuildOnSpace(state, uid, spaceIndex);
  if (!check.ok) return state;

  const space = state.boardConfig.spaces[spaceIndex];
  const own = state.ownership[spaceIndex];
  const cost = space.houseCost || 100;
  state.players[uid].money -= cost;

  if (own.houses === 4) {
    own.houses = 5;
    if (state.settings.limitedBankStock) {
      state.bankHotels = Math.max(0, state.bankHotels - 1);
      state.bankHouses += 4;
    }
    appendLog(
      state,
      `🏨 ${state.players[uid].name} construiu um HOTEL em ${space.name}!`,
      'money'
    );
  } else {
    own.houses += 1;
    if (state.settings.limitedBankStock) {
      state.bankHouses = Math.max(0, state.bankHouses - 1);
    }
    appendLog(
      state,
      `🏡 ${state.players[uid].name} construiu casa #${own.houses} em ${space.name}.`,
      'money'
    );
  }
  return state;
}

export function applySellHouse(
  state: MonopolyRoomState,
  uid: string,
  spaceIndex: number
): MonopolyRoomState {
  if (state.phase !== 'PLAYING') return state;
  const check = canSellBuildingOnSpace(state, uid, spaceIndex);
  if (!check.ok) return state;

  const space = state.boardConfig.spaces[spaceIndex];
  const own = state.ownership[spaceIndex];
  const refund = Math.floor((space.houseCost || 100) / 2);
  state.players[uid].money += refund;

  if (own.houses === 5) {
    own.houses = 4;
    if (state.settings.limitedBankStock) {
      state.bankHotels += 1;
      state.bankHouses = Math.max(0, state.bankHouses - 4);
    }
  } else {
    own.houses -= 1;
    if (state.settings.limitedBankStock) state.bankHouses += 1;
  }
  appendLog(
    state,
    `💰 ${state.players[uid].name} vendeu construção em ${space.name} (+${state.boardConfig.currencySymbol} ${refund}).`,
    'money'
  );
  return state;
}

export function applyToggleMortgage(
  state: MonopolyRoomState,
  uid: string,
  spaceIndex: number
): MonopolyRoomState {
  if (state.phase !== 'PLAYING') return state;
  const space = state.boardConfig.spaces[spaceIndex];
  const own = state.ownership?.[spaceIndex];
  const player = state.players[uid];
  if (!space || !own || own.ownerId !== uid || !player) return state;

  const mv = space.mortgageValue || Math.floor((space.price || 100) / 2);
  if (!own.mortgaged) {
    if (groupHasAnyBuildings(state, space.group)) return state;
    own.mortgaged = true;
    player.money += mv;
    appendLog(
      state,
      `🏦 ${player.name} hipotecou ${space.name} (+${state.boardConfig.currencySymbol} ${mv}).`,
      'money'
    );
  } else {
    const cost = Math.ceil(mv * 1.1);
    if (player.money < cost) return state;
    own.mortgaged = false;
    player.money -= cost;
    appendLog(
      state,
      `🏦 ${player.name} quitou a hipoteca de ${space.name} (-${state.boardConfig.currencySymbol} ${cost}).`,
      'money'
    );
  }
  return state;
}

export function applySettleDebt(state: MonopolyRoomState, uid: string): MonopolyRoomState {
  if (!state.pendingDebt || state.pendingDebt.debtorId !== uid) return state;
  const { creditorId, amount, reason } = state.pendingDebt;
  const debtor = state.players[uid];
  if (!debtor || debtor.money < amount) return state;

  debtor.money -= amount;
  if (creditorId && state.players[creditorId]) {
    state.players[creditorId].money += amount;
  } else if (state.settings.freeParkingPot) {
    state.freeParkingPot = (state.freeParkingPot || 0) + amount;
  }
  state.pendingDebt = null;
  state.subPhase = nextPostLandSubPhase(state, uid);
  appendLog(
    state,
    `✅ ${debtor.name} quitou a dívida de ${state.boardConfig.currencySymbol} ${amount} (${reason}).`,
    'money'
  );
  return state;
}

export function applyDeclareBankruptcy(state: MonopolyRoomState, uid: string): MonopolyRoomState {
  if (state.phase !== 'PLAYING') return state;
  const player = state.players[uid];
  if (!player || player.bankrupt) return state;

  const creditorId = state.pendingDebt?.debtorId === uid ? state.pendingDebt.creditorId : null;
  player.bankrupt = true;

  if (creditorId && state.players[creditorId]) {
    state.players[creditorId].money += Math.max(0, player.money);
    state.players[creditorId].jailCards += player.jailCards;
    Object.entries(state.ownership || {}).forEach(([idx, own]) => {
      if (own.ownerId === uid) {
        state.ownership[Number(idx)] = { ...own, ownerId: creditorId, houses: 0 };
      }
    });
    appendLog(
      state,
      `💀 ${player.name} declarou FALÊNCIA! Seus bens foram transferidos para ${state.players[creditorId].name}.`,
      'money'
    );
  } else {
    Object.entries(state.ownership || {}).forEach(([idx, own]) => {
      if (own.ownerId === uid) {
        delete state.ownership[Number(idx)];
      }
    });
    appendLog(
      state,
      `💀 ${player.name} declarou FALÊNCIA! Seus imóveis voltaram ao banco.`,
      'money'
    );
  }

  player.money = 0;
  player.jailCards = 0;
  state.pendingDebt = null;

  if (!checkWinnerIfOneLeft(state)) {
    advanceTurnInPlace(state);
  }
  return state;
}

export function applyProposeTrade(
  state: MonopolyRoomState,
  offer: Omit<TradeOffer, 'id' | 'status' | 'createdAt'>
): MonopolyRoomState {
  if (state.phase !== 'PLAYING') return state;
  state.activeTrade = {
    ...offer,
    id: `tr_${Date.now()}`,
    status: 'PENDING',
    createdAt: Date.now(),
  };
  appendLog(
    state,
    `🤝 ${state.players[offer.fromUid]?.name} propôs uma negociação para ${state.players[offer.toUid]?.name}.`,
    'trade'
  );
  return state;
}

export function applyRespondTrade(
  state: MonopolyRoomState,
  uid: string,
  accept: boolean
): MonopolyRoomState {
  if (!state.activeTrade || state.activeTrade.status !== 'PENDING') return state;
  const t = state.activeTrade;
  if (t.toUid !== uid && t.fromUid !== uid) return state;

  if (!accept) {
    appendLog(
      state,
      `❌ Negociação entre ${state.players[t.fromUid]?.name} e ${state.players[t.toUid]?.name} foi recusada.`,
      'trade'
    );
    state.activeTrade = null;
    return state;
  }

  if (t.toUid !== uid) return state;
  const fromP = state.players[t.fromUid];
  const toP = state.players[t.toUid];
  if (!fromP || !toP) return state;
  if (fromP.money < t.offerMoney || toP.money < t.requestMoney) return state;
  if (fromP.jailCards < t.offerJailCards || toP.jailCards < t.requestJailCards) return state;

  const allTradedSpaces = [...(t.offerSpaces || []), ...(t.requestSpaces || [])];
  for (const sIdx of allTradedSpaces) {
    const sp = state.boardConfig.spaces[sIdx];
    if (sp?.group && groupHasAnyBuildings(state, sp.group)) return state;
  }

  fromP.money = fromP.money - t.offerMoney + t.requestMoney;
  toP.money = toP.money - t.requestMoney + t.offerMoney;
  fromP.jailCards = fromP.jailCards - t.offerJailCards + t.requestJailCards;
  toP.jailCards = toP.jailCards - t.requestJailCards + t.offerJailCards;

  (t.offerSpaces || []).forEach((sIdx) => {
    if (state.ownership?.[sIdx]?.ownerId === t.fromUid) {
      state.ownership[sIdx].ownerId = t.toUid;
    }
  });
  (t.requestSpaces || []).forEach((sIdx) => {
    if (state.ownership?.[sIdx]?.ownerId === t.toUid) {
      state.ownership[sIdx].ownerId = t.fromUid;
    }
  });

  if (t.offerSpaces?.length) {
    state.lastAcquisition = {
      id: `${Date.now()}_tr_${t.offerSpaces[0]}`,
      uid: t.toUid,
      spaceIndex: t.offerSpaces[0],
      source: 'TRADE',
      price: t.requestMoney,
      timestamp: Date.now(),
    };
  } else if (t.requestSpaces?.length) {
    state.lastAcquisition = {
      id: `${Date.now()}_tr_${t.requestSpaces[0]}`,
      uid: t.fromUid,
      spaceIndex: t.requestSpaces[0],
      source: 'TRADE',
      price: t.offerMoney,
      timestamp: Date.now(),
    };
  }

  const stats = ensureStats(state);
  state.stats = { ...stats, totalTrades: (stats.totalTrades || 0) + 1 };
  appendLog(state, `🤝 Negociação fechada entre ${fromP.name} e ${toP.name}!`, 'trade');
  state.activeTrade = null;
  return state;
}

export function applyEndTurn(
  state: MonopolyRoomState,
  uid: string,
  forceByHost = false
): MonopolyRoomState {
  if (state.phase !== 'PLAYING') return state;
  const isCurrent = state.turnOrder[state.turnIndex] === uid;
  if (!isCurrent && !(forceByHost && state.meta.hostId === uid)) return state;
  if (!forceByHost && state.subPhase !== 'END_TURN') return state;
  advanceTurnInPlace(state);
  return state;
}

export function applyResetToLobby(state: MonopolyRoomState): MonopolyRoomState {
  state.phase = 'LOBBY';
  state.subPhase = 'ROLL';
  state.lastDice = null;
  state.doublesCount = 0;
  state.hasRolled = false;
  state.pendingSpaceIndex = null;
  state.pendingDebt = null;
  state.turnEndsAt = null;
  state.freeParkingPot = 0;
  state.bankHouses = 32;
  state.bankHotels = 12;
  state.ownership = {};
  state.auction = null;
  state.activeTrade = null;
  state.lastCardDrawn = null;
  state.lastMove = null;
  state.lastAcquisition = null;
  state.winnerId = null;
  state.meta.endsAt = null;
  Object.values(state.players || {}).forEach((p) => {
    p.money = state.settings.startingMoney;
    p.position = 0;
    p.inJail = false;
    p.jailTurns = 0;
    p.jailCards = 0;
    p.bankrupt = false;
  });
  appendLog(state, `🔁 Sala reiniciada para nova partida!`, 'info');
  return state;
}
