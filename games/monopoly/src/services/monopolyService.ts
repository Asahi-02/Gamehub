import { ref, get, set, update, onValue, onDisconnect, runTransaction } from 'firebase/database';
import { db, type PlayerProfile } from '@hub/game-sdk';
import type { BoardConfig, MonopolyRoomState, MonopolySettings, TradeOffer } from '../types';
import {
  applyBuyPending,
  applyDeclareBankruptcy,
  applyDeclinePending,
  applyEndTurn,
  applyFinalizeAuction,
  applyFinishByNetWorth,
  applyFoldAuction,
  applyBuildHouse,
  applyPayJailBail,
  applyPlaceAuctionBid,
  applyProposeTrade,
  applyResetToLobby,
  applyRespondTrade,
  applyRollDice,
  applySellHouse,
  applySettleDebt,
  applyStartMatch,
  applyToggleMortgage,
  applyUseJailCard,
  createInitialMonopolyState,
  getPresetSettings,
} from '../utils/monopolyEngine';

export { getPresetSettings };

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ';

export function generateCode(len = 5): string {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

export async function createOrJoinMonopolyRoom(
  roomCode: string | null,
  uid: string,
  profile: PlayerProfile
): Promise<string> {
  if (!db) throw new Error('Firebase não configurado.');
  const code = roomCode ? roomCode.trim().toUpperCase() : generateCode(5);
  const roomRef = ref(db, `games/monopoly/${code}`);
  const snap = await get(roomRef);

  if (!snap.exists()) {
    const initial = createInitialMonopolyState(code, uid, profile);
    await set(roomRef, initial);
    return code;
  }

  const state = snap.val() as MonopolyRoomState;
  const existing = state.players?.[uid];
  if (existing) {
    await update(ref(db, `games/monopoly/${code}/players/${uid}`), {
      name: profile.name.trim() || existing.name,
      avatarIcon: profile.avatarIcon || existing.avatarIcon,
      avatarColor: profile.avatarColor || existing.avatarColor,
      online: true,
    });
    return code;
  }

  // Late join while playing -> allow entering as read-only spectator!
  if (state.phase !== 'LOBBY') {
    return code;
  }

  if (Object.keys(state.players || {}).length >= 8) {
    throw new Error('Limite máximo de 8 jogadores atingido.');
  }

  await set(ref(db, `games/monopoly/${code}/players/${uid}`), {
    id: uid,
    name: profile.name.trim() || 'Jogador',
    avatarIcon: profile.avatarIcon,
    avatarColor: profile.avatarColor,
    money: state.settings.startingMoney,
    position: 0,
    inJail: false,
    jailTurns: 0,
    jailCards: 0,
    bankrupt: false,
    online: true,
    joinedAt: Date.now(),
  });

  return code;
}

export function subscribeMonopolyRoom(
  code: string,
  cb: (state: MonopolyRoomState | null) => void
): () => void {
  if (!db) return () => {};
  return onValue(ref(db, `games/monopoly/${code.toUpperCase()}`), (snap) => {
    cb(snap.exists() ? (snap.val() as MonopolyRoomState) : null);
  });
}

export function attachMonopolyPresence(code: string, uid: string): () => void {
  if (!db) return () => {};
  const onlineRef = ref(db, `games/monopoly/${code.toUpperCase()}/players/${uid}/online`);
  const unsub = onValue(ref(db, '.info/connected'), (snap) => {
    if (snap.val() === true) {
      onDisconnect(onlineRef)
        .set(false)
        .then(() => set(onlineRef, true))
        .catch(() => {});
    }
  });
  return () => {
    unsub();
    set(onlineRef, false).catch(() => {});
  };
}

export function maybeMigrateMonopolyHost(
  state: MonopolyRoomState | null,
  uid: string | null
): void {
  if (!db || !state?.meta?.hostId || !uid) return;
  const currentHost = state.players?.[state.meta.hostId];
  if (currentHost && currentHost.online !== false) return;

  const online = Object.values(state.players || {})
    .filter((p) => p.online === true)
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
  if (online.length === 0 || online[0].id !== uid) return;

  const hostRef = ref(db, `games/monopoly/${state.meta.code}/meta/hostId`);
  runTransaction(hostRef, (curr) => (curr === state.meta.hostId ? uid : curr)).catch(() => {});
}

export async function updateMonopolySettings(code: string, settings: MonopolySettings) {
  if (!db) return;
  await set(ref(db, `games/monopoly/${code.toUpperCase()}/settings`), settings);
}

export async function updateBoardConfig(code: string, boardConfig: BoardConfig) {
  if (!db) return;
  await set(ref(db, `games/monopoly/${code.toUpperCase()}/boardConfig`), boardConfig);
}

export async function startMonopolyMatch(code: string) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) =>
    s ? applyStartMatch(s as MonopolyRoomState) : s
  );
}

export async function rollDiceAction(code: string, uid: string) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) =>
    s ? applyRollDice(s as MonopolyRoomState, uid) : s
  );
}

export async function payJailBailAction(code: string, uid: string) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) =>
    s ? applyPayJailBail(s as MonopolyRoomState, uid) : s
  );
}

export async function useJailCardAction(code: string, uid: string) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) =>
    s ? applyUseJailCard(s as MonopolyRoomState, uid) : s
  );
}

export async function buyPendingPropertyAction(code: string, uid: string) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) =>
    s ? applyBuyPending(s as MonopolyRoomState, uid) : s
  );
}

export async function declinePendingPropertyAction(code: string, uid: string) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) =>
    s ? applyDeclinePending(s as MonopolyRoomState, uid) : s
  );
}

export async function placeAuctionBidAction(code: string, uid: string, increment: number) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) =>
    s ? applyPlaceAuctionBid(s as MonopolyRoomState, uid, increment) : s
  );
}

export async function foldAuctionAction(code: string, uid: string) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) =>
    s ? applyFoldAuction(s as MonopolyRoomState, uid) : s
  );
}

export async function resolveAuctionIfExpiredAction(code: string) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) => {
    const st = s as MonopolyRoomState | null;
    if (!st || st.subPhase !== 'AUCTION' || !st.auction?.active) return st;
    if (Date.now() < st.auction.endsAt) return st;
    return applyFinalizeAuction(st);
  });
}

export async function buildHouseAction(code: string, uid: string, spaceIndex: number) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) =>
    s ? applyBuildHouse(s as MonopolyRoomState, uid, spaceIndex) : s
  );
}

export async function sellHouseAction(code: string, uid: string, spaceIndex: number) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) =>
    s ? applySellHouse(s as MonopolyRoomState, uid, spaceIndex) : s
  );
}

export async function toggleMortgageAction(code: string, uid: string, spaceIndex: number) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) =>
    s ? applyToggleMortgage(s as MonopolyRoomState, uid, spaceIndex) : s
  );
}

export async function settlePendingDebtAction(code: string, uid: string) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) =>
    s ? applySettleDebt(s as MonopolyRoomState, uid) : s
  );
}

export async function declareBankruptcyAction(code: string, uid: string) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) =>
    s ? applyDeclareBankruptcy(s as MonopolyRoomState, uid) : s
  );
}

export async function proposeTradeAction(
  code: string,
  offer: Omit<TradeOffer, 'id' | 'status' | 'createdAt'>
) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) =>
    s ? applyProposeTrade(s as MonopolyRoomState, offer) : s
  );
}

export async function respondTradeAction(code: string, uid: string, accept: boolean) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) =>
    s ? applyRespondTrade(s as MonopolyRoomState, uid, accept) : s
  );
}

export async function endTurnAction(code: string, uid: string, forceByHost = false) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) =>
    s ? applyEndTurn(s as MonopolyRoomState, uid, forceByHost) : s
  );
}

export async function finishMatchNowAction(code: string, uid: string) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) => {
    const st = s as MonopolyRoomState | null;
    if (!st || st.meta.hostId !== uid) return st;
    return applyFinishByNetWorth(st, 'Partida encerrada pelo anfitrião!');
  });
}

export async function resetMonopolyToLobbyAction(code: string, uid: string) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) => {
    const st = s as MonopolyRoomState | null;
    if (!st || st.meta.hostId !== uid) return st;
    return applyResetToLobby(st);
  });
}

export async function checkMonopolyTimersAction(code: string, uid: string) {
  if (!db) return;
  await runTransaction(ref(db, `games/monopoly/${code.toUpperCase()}`), (s) => {
    const st = s as MonopolyRoomState | null;
    if (!st || st.phase !== 'PLAYING') return st;
    const now = Date.now();
    const isHost = st.meta.hostId === uid;
    const activeUid = st.turnOrder[st.turnIndex];
    const isActive = activeUid === uid;

    if (st.meta.endsAt && now >= st.meta.endsAt && (isHost || isActive)) {
      return applyFinishByNetWorth(st, 'Tempo limite da partida atingido!');
    }

    if (st.turnEndsAt && now >= st.turnEndsAt && (isHost || isActive)) {
      if (st.subPhase === 'DECIDE_BUY') {
        return applyDeclinePending(st, activeUid);
      }
      if (st.subPhase === 'ROLL') {
        return applyRollDice(st, activeUid);
      }
      if (st.subPhase === 'END_TURN') {
        return applyEndTurn(st, activeUid, false);
      }
    }
    return st;
  });
}
