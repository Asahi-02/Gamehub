import type React from 'react';
import type { CustomDeckPack } from '../decks/deckEngine';
import type { GameManifest, HubRoom, HubRoomPlayer, HubTeam } from '../types';

export interface HouseRuleOption {
  value: string | number;
  label: string;
}

export interface HouseRuleField {
  key: string;
  label: string;
  description?: string;
  type: 'boolean' | 'number' | 'select';
  defaultValue: boolean | number | string;
  options?: HouseRuleOption[];
  min?: number;
  max?: number;
  step?: number;
}

export interface PluginDeckFieldSpec {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'select' | 'string-list' | 'number';
  placeholder?: string;
  required?: boolean;
  options?: { value: string | number; label: string }[];
  listLength?: number;
}

export interface PluginDeckConfig<TItem = Record<string, unknown>> {
  gameId: string;
  gameName: string;
  itemLabel: string;
  requiredFields: string[];
  fields: PluginDeckFieldSpec[];
  builtInPacks: CustomDeckPack<TItem>[];
  sampleTemplate: CustomDeckPack<TItem>;
  normalizeImportedRaw?: (raw: unknown) => unknown;
  validateItem?: (item: TItem, index: number) => string | null;
}

export interface GameAction<TPayload = Record<string, unknown>> {
  id: string;
  type: string;
  senderId: string;
  payload: TPayload;
  timestamp: number;
}

export interface GameStateSnapshot<TPublic = unknown, TPrivate = unknown, TSecret = unknown> {
  publicState: TPublic;
  privateByPlayer?: Record<string, TPrivate>;
  secretState?: TSecret;
}

export interface GameInitContext {
  roomCode: string;
  room: HubRoom;
  players: HubRoomPlayer[];
  teams: HubTeam[];
  houseRules: Record<string, unknown>;
  serverOffset: number;
  setState: <TPub, TPriv, TSec>(snapshot: GameStateSnapshot<TPub, TPriv, TSec>) => Promise<void>;
}

export interface GameActionContext<TPublic = unknown, TSecret = unknown> {
  roomCode: string;
  room: HubRoom;
  publicState: TPublic;
  secretState: TSecret | null;
  serverOffset: number;
  updatePublic: (next: TPublic) => Promise<void>;
  updatePrivate: (uid: string, data: unknown) => Promise<void>;
  updateAllPrivate: (privateByPlayer: Record<string, unknown>) => Promise<void>;
  updateSecret: (data: TSecret) => Promise<void>;
}

export interface GameRenderProps<TPublic = unknown, TPrivate = unknown> {
  roomCode: string;
  room: HubRoom;
  uid: string;
  isHost: boolean;
  isSpectator: boolean;
  publicState: TPublic | null;
  privateState: TPrivate | null;
  houseRules: Record<string, unknown>;
  serverOffset: number;
  dispatchAction: <T = Record<string, unknown>>(type: string, payload?: T) => Promise<void>;
  returnToLobby: () => Promise<void>;
}

export interface LocalGameRenderProps {
  onExit: () => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface HubGamePlugin<TPublic = unknown, TPrivate = unknown, TSecret = unknown> {
  id: string;
  manifest: GameManifest & {
    runtime: 'embedded' | 'standalone';
    supportsTeams?: boolean;
    supportsLocalMode?: boolean;
    quickRules: string[];
  };
  houseRulesSchema: HouseRuleField[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  deckConfig?: PluginDeckConfig<any>;
  init: (ctx: GameInitContext) => Promise<void>;
  onAction: (
    ctx: GameActionContext<TPublic, TSecret>,
    action: GameAction
  ) => Promise<void>;
  render: React.ComponentType<GameRenderProps<TPublic, TPrivate>>;
  renderLocal?: React.ComponentType<LocalGameRenderProps>;
  cleanup?: (roomCode: string) => void;
}

export function getDefaultHouseRules(schema: HouseRuleField[]): Record<string, unknown> {
  const defaults: Record<string, unknown> = {};
  schema.forEach((field) => {
    defaults[field.key] = field.defaultValue;
  });
  return defaults;
}
