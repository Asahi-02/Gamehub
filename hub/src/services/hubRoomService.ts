import { ref, get, set, update, onValue, onDisconnect, runTransaction } from 'firebase/database';
import {
  db,
  type GameResultPayload,
  type HubRankingEntry,
  type HubRoom,
  type HubTeam,
  type PlayerProfile,
} from '@hub/game-sdk';

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ';

const DEFAULT_TEAM_PRESETS: HubTeam[] = [
  { id: 'team_1', name: 'Equipe Esmeralda', color: '#10B981' },
  { id: 'team_2', name: 'Equipe Roxo', color: '#7C3AED' },
  { id: 'team_3', name: 'Equipe Lilás', color: '#C084FC' },
  { id: 'team_4', name: 'Equipe Turquesa', color: '#14B8A6' },
];

function generateRoomCode(length = 5): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export async function createHubRoom(
  uid: string,
  profile: PlayerProfile,
  initialGameId = 'say-my-name'
): Promise<string> {
  if (!db) throw new Error('Firebase não configurado.');
  let code = generateRoomCode(5);
  for (let i = 0; i < 6; i++) {
    const snap = await get(ref(db, `hubRooms/${code}/meta`));
    if (!snap.exists()) break;
    code = generateRoomCode(5);
  }

  const now = Date.now();
  await set(ref(db, `hubRooms/${code}/meta`), {
    code,
    hostId: uid,
    createdAt: now,
    status: 'LOBBY',
  });

  await update(ref(db), {
    [`hubRooms/${code}/selectedGameId`]: initialGameId,
    [`hubRooms/${code}/activeGame`]: null,
    [`hubRooms/${code}/teams`]: {
      team_1: DEFAULT_TEAM_PRESETS[0],
      team_2: DEFAULT_TEAM_PRESETS[1],
    },
    [`hubRooms/${code}/players/${uid}`]: {
      id: uid,
      name: profile.name.trim(),
      avatarIcon: profile.avatarIcon,
      avatarColor: profile.avatarColor,
      online: true,
      ready: false,
      role: 'player',
      teamId: 'team_1',
      joinedAt: now,
    },
  });

  return code;
}

export async function joinHubRoom(
  roomCode: string,
  uid: string,
  profile: PlayerProfile
): Promise<string> {
  if (!db) throw new Error('Firebase não configurado.');
  const code = roomCode.trim().toUpperCase();
  if (!code) throw new Error('Digite um código de sala válido.');

  const [metaSnap, playersSnap] = await Promise.all([
    get(ref(db, `hubRooms/${code}/meta`)),
    get(ref(db, `hubRooms/${code}/players`)),
  ]);

  if (!metaSnap.exists()) {
    throw new Error(`Sala do Hub "${code}" não encontrada.`);
  }

  const meta = metaSnap.val() as HubRoom['meta'];
  const players = (playersSnap.val() || {}) as HubRoom['players'];
  const existing = players[uid];
  const isLateJoin = meta.status === 'IN_GAME';

  if (!existing && !isLateJoin && Object.keys(players).length >= 10) {
    throw new Error('A sala do Hub atingiu o limite de 10 jogadores.');
  }

  const activePlayers = Object.values(players).filter((p) => p.role !== 'spectator');
  const team1Count = activePlayers.filter((p) => p.teamId === 'team_1').length;
  const team2Count = activePlayers.filter((p) => p.teamId === 'team_2').length;
  const assignedTeam = existing?.teamId || (team1Count <= team2Count ? 'team_1' : 'team_2');

  await set(ref(db, `hubRooms/${code}/players/${uid}`), {
    id: uid,
    name: profile.name.trim() || existing?.name || 'Jogador',
    avatarIcon: profile.avatarIcon || existing?.avatarIcon || '🦊',
    avatarColor: profile.avatarColor || existing?.avatarColor || '#7C3AED',
    online: true,
    ready: existing?.ready ?? false,
    role: existing?.role || (isLateJoin ? 'spectator' : 'player'),
    teamId: assignedTeam,
    joinedAt: existing?.joinedAt || Date.now(),
  });

  return code;
}

export async function selectHubGame(roomCode: string, gameId: string): Promise<void> {
  if (!db) return;
  await set(ref(db, `hubRooms/${roomCode.toUpperCase()}/selectedGameId`), gameId);
}

export async function toggleHubPlayerReady(
  roomCode: string,
  uid: string,
  ready: boolean
): Promise<void> {
  if (!db) return;
  await set(ref(db, `hubRooms/${roomCode.toUpperCase()}/players/${uid}/ready`), ready);
}

export async function toggleHubSpectatorRole(
  roomCode: string,
  uid: string,
  role: 'player' | 'spectator'
): Promise<void> {
  if (!db) return;
  await update(ref(db, `hubRooms/${roomCode.toUpperCase()}/players/${uid}`), {
    role,
    ready: role === 'spectator' ? false : false,
  });
}

export async function updateHubHouseRules(
  roomCode: string,
  gameId: string,
  rules: Record<string, unknown>
): Promise<void> {
  if (!db) return;
  await set(ref(db, `hubRooms/${roomCode.toUpperCase()}/houseRules/${gameId}`), rules);
}

export async function moveHubPlayerToTeam(
  roomCode: string,
  uid: string,
  teamId: string
): Promise<void> {
  if (!db) return;
  await set(ref(db, `hubRooms/${roomCode.toUpperCase()}/players/${uid}/teamId`), teamId);
}

export async function shuffleHubRoomTeams(
  roomCode: string,
  teams: Record<string, HubTeam>,
  players: HubRoom['players']
): Promise<void> {
  if (!db) return;
  const code = roomCode.toUpperCase();
  const teamIds = Object.keys(teams || {});
  if (teamIds.length < 2) return;

  const list = Object.values(players || {}).filter((p) => p.role !== 'spectator');
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }

  const updates: Record<string, unknown> = {};
  list.forEach((p, idx) => {
    updates[`hubRooms/${code}/players/${p.id}/teamId`] = teamIds[idx % teamIds.length];
  });
  await update(ref(db), updates);
}

export async function launchHubGame(
  roomCode: string,
  gameId: string,
  runtime: 'embedded' | 'standalone' = 'standalone'
): Promise<void> {
  if (!db) return;
  const code = roomCode.toUpperCase();
  await update(ref(db), {
    [`hubRooms/${code}/meta/status`]: runtime === 'embedded' ? 'IN_GAME' : 'LOBBY',
    [`hubRooms/${code}/activeGame`]: {
      gameId,
      launchedAt: Date.now(),
      launchId: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      runtime,
    },
  });
}

export async function leaveHubRoom(
  roomCode: string,
  uid: string,
  isHost: boolean,
  players: HubRoom['players']
): Promise<void> {
  if (!db) return;
  const code = roomCode.toUpperCase();
  const others = Object.values(players || {})
    .filter((p) => p.id !== uid && p.online !== false)
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));

  const updates: Record<string, unknown> = {
    [`hubRooms/${code}/players/${uid}/online`]: false,
  };
  if (isHost && others.length > 0) {
    updates[`hubRooms/${code}/meta/hostId`] = others[0].id;
  }
  await update(ref(db), updates);
}

export function attachHubPresence(roomCode: string, uid: string): () => void {
  if (!db) return () => {};
  const code = roomCode.toUpperCase();
  const connectedRef = ref(db, '.info/connected');
  const onlineRef = ref(db, `hubRooms/${code}/players/${uid}/online`);

  const unsub = onValue(connectedRef, (snap) => {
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

export function maybeMigrateHubHost(room: HubRoom | null, uid: string | null): void {
  if (!db || !room?.meta?.hostId || !uid) return;
  const currentHost = room.players?.[room.meta.hostId];
  if (currentHost && currentHost.online !== false) return;

  const online = Object.values(room.players || {})
    .filter((p) => p.online === true)
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
  if (online.length === 0 || online[0].id !== uid) return;

  const hostRef = ref(db, `hubRooms/${room.meta.code}/meta/hostId`);
  runTransaction(hostRef, (curr) => (curr === room.meta.hostId ? uid : curr)).catch(() => {});
}

export function subscribeHubRankings(
  cb: (data: { leaderboard: HubRankingEntry[]; recentMatches: GameResultPayload[] }) => void
): () => void {
  if (!db) {
    cb({ leaderboard: [], recentMatches: [] });
    return () => {};
  }
  let leaderboard: HubRankingEntry[] = [];
  let recentMatches: GameResultPayload[] = [];

  const emit = () => cb({ leaderboard, recentMatches });

  const u1 = onValue(ref(db, 'hubRankings/players'), (snap) => {
    const raw = (snap.val() || {}) as Record<string, HubRankingEntry>;
    leaderboard = Object.values(raw).sort(
      (a, b) => b.wins - a.wins || b.totalPoints - a.totalPoints
    );
    emit();
  });

  const u2 = onValue(ref(db, 'hubRankings/matches'), (snap) => {
    const raw = (snap.val() || {}) as Record<string, GameResultPayload>;
    recentMatches = Object.values(raw)
      .sort((a, b) => (b.playedAt || 0) - (a.playedAt || 0))
      .slice(0, 15);
    emit();
  });

  return () => {
    u1();
    u2();
  };
}

export async function sendHubReaction(
  roomCode: string,
  uid: string,
  senderName: string,
  emoji: string
): Promise<void> {
  if (!db || !roomCode || !uid || !emoji) return;
  const code = roomCode.trim().toUpperCase();
  await set(ref(db, `hubRooms/${code}/reactions/latest`), {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    emoji,
    senderId: uid,
    senderName: (senderName || 'Jogador').trim().slice(0, 24),
    createdAt: Date.now(),
  });
}

export async function updateHubPlayerProfileInRoom(
  roomCode: string,
  uid: string,
  profile: PlayerProfile
): Promise<void> {
  if (!db || !roomCode || !uid) return;
  const code = roomCode.trim().toUpperCase();
  await update(ref(db, `hubRooms/${code}/players/${uid}`), {
    name: (profile.name || 'Jogador').trim(),
    avatarIcon: profile.avatarIcon,
    avatarColor: profile.avatarColor,
  });
}

export async function resetHubSessionScores(roomCode: string): Promise<void> {
  if (!db || !roomCode) return;
  const code = roomCode.trim().toUpperCase();
  await set(ref(db, `hubRooms/${code}/sessionScores`), null);
}
