export type ThemeMode = 'light' | 'dark';

export type GameCategory = 'party' | 'deduction' | 'cards' | 'dice' | 'board';

export interface PlayerProfile {
  name: string;
  avatarIcon: string;
  avatarColor: string;
}

export interface HubTeam {
  id: string;
  name: string;
  color: string;
}

export interface HubRoomPlayer {
  id: string;
  name: string;
  avatarIcon: string;
  avatarColor: string;
  online: boolean;
  joinedAt: number;
  ready?: boolean;
  teamId?: string | null;
  role?: 'player' | 'spectator';
}

export interface HubActiveGame {
  gameId: string;
  launchedAt: number;
  launchId: string;
  runtime?: 'embedded' | 'standalone';
}

export interface HubRoomReaction {
  id: string;
  emoji: string;
  senderId: string;
  senderName: string;
  createdAt: number;
}

export interface HubSessionScoreEntry {
  uid: string;
  name: string;
  avatarIcon: string;
  avatarColor: string;
  wins: number;
  gamesPlayed: number;
  totalPoints: number;
  lastWonAt?: number;
}

export interface HubRoom {
  meta: {
    code: string;
    hostId: string;
    createdAt: number;
    status?: 'LOBBY' | 'IN_GAME';
  };
  players: Record<string, HubRoomPlayer>;
  teams?: Record<string, HubTeam>;
  selectedGameId: string;
  houseRules?: Record<string, Record<string, unknown>>;
  activeGame?: HubActiveGame | null;
  reactions?: { latest?: HubRoomReaction | null } | null;
  sessionScores?: Record<string, HubSessionScoreEntry> | null;
}

export interface GameManifest {
  id: string;
  name: string;
  tagline: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  avgDuration: string;
  accentGradient: string;
  badgeText: string;
  path: string;
  devPort: number;
  status: 'ready' | 'beta' | 'coming_soon';
  runtime?: 'embedded' | 'standalone';
  category?: GameCategory;
  supportsTeams?: boolean;
  supportsLocalMode?: boolean;
  quickRules?: string[];
}

export interface GameResultPlayerEntry {
  uid: string;
  name: string;
  avatarIcon: string;
  avatarColor: string;
  score: number;
  won: boolean;
}

export interface GameResultPayload {
  matchId: string;
  roomCode: string;
  gameId: string;
  gameName: string;
  winnerLabel: string;
  players: GameResultPlayerEntry[];
  playedAt?: number;
}

export interface HubRankingEntry {
  uid: string;
  name: string;
  avatarIcon: string;
  avatarColor: string;
  wins: number;
  gamesPlayed: number;
  totalPoints: number;
  lastPlayedAt: number;
}
