import type { BoardConfig, MonopolyRoomState, MonopolyPlayer } from '../types';

export function validateBoardConfig(raw: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['O JSON do tabuleiro deve ser um objeto válido.'] };
  }
  const b = raw as Partial<BoardConfig>;
  if (!b.name || typeof b.name !== 'string') errors.push('Campo "name" obrigatório.');
  if (!b.currencySymbol || typeof b.currencySymbol !== 'string')
    errors.push('Campo "currencySymbol" obrigatório.');
  if (typeof b.passGoAmount !== 'number' || b.passGoAmount < 0)
    errors.push('Campo "passGoAmount" deve ser um número >= 0.');
  if (typeof b.jailBailAmount !== 'number' || b.jailBailAmount < 0)
    errors.push('Campo "jailBailAmount" deve ser um número >= 0.');

  if (!Array.isArray(b.spaces) || b.spaces.length !== 40) {
    errors.push('O tabuleiro precisa ter exatamente 40 casas ("spaces").');
  } else {
    b.spaces.forEach((s, idx) => {
      if (!s || typeof s.name !== 'string' || !s.type) {
        errors.push(`Casa #${idx}: campos "name" e "type" obrigatórios.`);
      }
      if (s?.type === 'PROPERTY' && (!Array.isArray(s.rents) || s.rents.length < 6)) {
        errors.push(`Propriedade #${idx} (${s.name}): "rents" precisa ter 6 valores (base, 1–4 casas, hotel).`);
      }
    });
  }

  if (!Array.isArray(b.chanceCards) || b.chanceCards.length < 8) {
    errors.push('Baralho "chanceCards" (Sorte) precisa ter pelo menos 8 cartas.');
  }
  if (!Array.isArray(b.chestCards) || b.chestCards.length < 8) {
    errors.push('Baralho "chestCards" (Cofre) precisa ter pelo menos 8 cartas.');
  }

  return { valid: errors.length === 0, errors: errors.slice(0, 10) };
}

export function exportBoardAsJson(board: BoardConfig): void {
  const blob = new Blob([JSON.stringify(board, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safe = board.name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_');
  a.href = url;
  a.download = `${safe || 'tabuleiro_monopoly'}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function hasMonopoly(
  state: MonopolyRoomState,
  ownerId: string,
  group?: string
): boolean {
  if (!group) return false;
  const groupSpaces = state.boardConfig.spaces.filter(
    (s) => s.type === 'PROPERTY' && s.group === group
  );
  if (groupSpaces.length === 0) return false;
  return groupSpaces.every((s) => state.ownership?.[s.index]?.ownerId === ownerId);
}

export function groupHasAnyBuildings(state: MonopolyRoomState, group?: string): boolean {
  if (!group) return false;
  return state.boardConfig.spaces
    .filter((s) => s.type === 'PROPERTY' && s.group === group)
    .some((s) => (state.ownership?.[s.index]?.houses || 0) > 0);
}

export function canBuildOnSpace(
  state: MonopolyRoomState,
  uid: string,
  spaceIndex: number
): { ok: boolean; reason?: string } {
  const space = state.boardConfig.spaces[spaceIndex];
  const own = state.ownership?.[spaceIndex];
  const player = state.players?.[uid];
  if (!space || space.type !== 'PROPERTY' || !own || own.ownerId !== uid || !player) {
    return { ok: false, reason: 'Propriedade não pertence a você.' };
  }
  if (own.mortgaged) return { ok: false, reason: 'Propriedade hipotecada.' };
  if (own.houses >= 5) return { ok: false, reason: 'Já possui hotel (máximo).' };

  const groupSpaces = state.boardConfig.spaces.filter(
    (s) => s.type === 'PROPERTY' && s.group === space.group
  );

  if (!state.settings.fastBuild) {
    if (!hasMonopoly(state, uid, space.group)) {
      return { ok: false, reason: 'Precisa ter o monopólio completo da cor.' };
    }
    if (groupSpaces.some((s) => state.ownership?.[s.index]?.mortgaged)) {
      return { ok: false, reason: 'Não pode construir com outra propriedade da cor hipotecada.' };
    }
    // Uniform building rule
    const minHouses = Math.min(...groupSpaces.map((s) => state.ownership?.[s.index]?.houses || 0));
    if (own.houses > minHouses) {
      return { ok: false, reason: 'Construção uniforme: construa nas outras propriedades desta cor primeiro.' };
    }
  }

  const cost = space.houseCost || 100;
  if (player.money < cost) return { ok: false, reason: `Saldo insuficiente (${state.boardConfig.currencySymbol} ${cost}).` };

  if (state.settings.limitedBankStock) {
    if (own.houses === 4 && state.bankHotels <= 0) {
      return { ok: false, reason: 'Sem hotéis disponíveis no estoque do banco (máx. 12).' };
    }
    if (own.houses < 4 && state.bankHouses <= 0) {
      return { ok: false, reason: 'Sem casas disponíveis no estoque do banco (máx. 32).' };
    }
  }

  return { ok: true };
}

export function canSellBuildingOnSpace(
  state: MonopolyRoomState,
  uid: string,
  spaceIndex: number
): { ok: boolean; reason?: string } {
  const space = state.boardConfig.spaces[spaceIndex];
  const own = state.ownership?.[spaceIndex];
  if (!space || space.type !== 'PROPERTY' || !own || own.ownerId !== uid) {
    return { ok: false, reason: 'Propriedade não pertence a você.' };
  }
  if (own.houses <= 0) return { ok: false, reason: 'Sem construções para vender.' };

  if (!state.settings.fastBuild) {
    const groupSpaces = state.boardConfig.spaces.filter(
      (s) => s.type === 'PROPERTY' && s.group === space.group
    );
    const maxHouses = Math.max(...groupSpaces.map((s) => state.ownership?.[s.index]?.houses || 0));
    if (own.houses < maxHouses) {
      return { ok: false, reason: 'Venda uniforme: venda da propriedade com mais casas primeiro.' };
    }
  }

  return { ok: true };
}

export function calculateRent(
  state: MonopolyRoomState,
  spaceIndex: number,
  diceTotal: number
): number {
  const space = state.boardConfig.spaces[spaceIndex];
  const own = state.ownership?.[spaceIndex];
  if (!space || !own || own.mortgaged) return 0;

  const owner = state.players?.[own.ownerId];
  if (!owner || owner.bankrupt) return 0;
  if (owner.inJail && !state.settings.rentInJail) return 0;

  if (space.type === 'PROPERTY' && space.rents) {
    if (own.houses > 0) {
      return space.rents[Math.min(5, own.houses)] || space.rents[0];
    }
    const base = space.rents[0] || 0;
    return hasMonopoly(state, own.ownerId, space.group) ? base * 2 : base;
  }

  if (space.type === 'STATION' && space.rents) {
    const ownedStations = state.boardConfig.spaces.filter(
      (s) => s.type === 'STATION' && state.ownership?.[s.index]?.ownerId === own.ownerId
    ).length;
    return space.rents[Math.max(0, Math.min(3, ownedStations - 1))] || 25;
  }

  if (space.type === 'UTILITY') {
    const ownedUtilities = state.boardConfig.spaces.filter(
      (s) => s.type === 'UTILITY' && state.ownership?.[s.index]?.ownerId === own.ownerId
    ).length;
    return diceTotal * (ownedUtilities >= 2 ? 10 : 4);
  }

  return 0;
}

export function calculateNetWorth(state: MonopolyRoomState, player: MonopolyPlayer): number {
  if (player.bankrupt) return 0;
  let total = player.money;
  Object.entries(state.ownership || {}).forEach(([idxStr, own]) => {
    if (own.ownerId !== player.id) return;
    const space = state.boardConfig.spaces[Number(idxStr)];
    if (!space) return;
    total += own.mortgaged ? space.mortgageValue || 0 : space.price || 0;
    total += (own.houses || 0) * (space.houseCost || 0);
  });
  return total;
}
