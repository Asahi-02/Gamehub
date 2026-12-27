export type SpaceType =
  | 'GO'
  | 'PROPERTY'
  | 'STATION'
  | 'UTILITY'
  | 'TAX'
  | 'CHANCE'
  | 'CHEST'
  | 'JAIL'
  | 'FREE_PARKING'
  | 'GO_TO_JAIL';

export interface BoardSpace {
  index: number;
  type: SpaceType;
  name: string;
  group?: string;
  colorHex?: string;
  price?: number;
  rents?: number[]; // [base, 1h, 2h, 3h, 4h, hotel] for PROPERTY; [1,2,3,4] for STATION
  houseCost?: number;
  mortgageValue?: number;
  taxAmount?: number;
}

export type CardActionType =
  | 'MOVE_TO'
  | 'MOVE_RELATIVE'
  | 'PAY_BANK'
  | 'RECEIVE_BANK'
  | 'PAY_PER_BUILDING'
  | 'COLLECT_FROM_ALL'
  | 'PAY_ALL'
  | 'GO_TO_JAIL'
  | 'GET_OUT_OF_JAIL_CARD';

export interface DeckCard {
  id: string;
  text: string;
  action: CardActionType;
  value?: number;
  houseCost?: number;
  hotelCost?: number;
  targetIndex?: number;
}

export interface BoardConfig {
  id: string;
  name: string;
  currencySymbol: string;
  passGoAmount: number;
  jailBailAmount: number;
  groupNames: Record<string, string>;
  spaces: BoardSpace[];
  chanceCards: DeckCard[];
  chestCards: DeckCard[];
}

export type MonopolyPreset = 'CLASSIC' | 'TURBO';

export interface MonopolySettings {
  preset: MonopolyPreset;
  startingMoney: number;
  freeParkingPot: boolean;
  doubleGoBonus: boolean;
  mandatoryAuction: boolean;
  rentInJail: boolean;
  turnTimerSec: number; // 0 | 45 | 60 | 90
  // Turbo options
  turboInitialProperties: number; // 0 | 2 | 3
  timeLimitMin: number; // 0 | 30 | 45 | 60
  roundLimit: number; // 0 | 15 | 25 | 40
  fastBuild: boolean; // allows building even without monopoly in Turbo if enabled
  limitedBankStock: boolean; // classic 32 houses / 12 hotels
}

export interface MonopolyPlayer {
  id: string;
  name: string;
  avatarIcon: string;
  avatarColor: string;
  money: number;
  position: number;
  inJail: boolean;
  jailTurns: number;
  jailCards: number;
  bankrupt: boolean;
  online: boolean;
  joinedAt: number;
}

export interface PropertyOwnership {
  ownerId: string;
  houses: number; // 0..4 houses, 5 = hotel
  mortgaged: boolean;
}

export interface AuctionState {
  spaceIndex: number;
  highestBid: number;
  highestBidderId: string | null;
  foldedIds: Record<string, boolean>;
  endsAt: number;
  active: boolean;
}

export interface TradeOffer {
  id: string;
  fromUid: string;
  toUid: string;
  offerMoney: number;
  requestMoney: number;
  offerSpaces: number[];
  requestSpaces: number[];
  offerJailCards: number;
  requestJailCards: number;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED';
  createdAt: number;
}

export interface GameLogEntry {
  id: string;
  text: string;
  timestamp: number;
  type?: 'info' | 'money' | 'jail' | 'trade' | 'auction' | 'card';
}

export interface MonopolyStats {
  highestRent: number;
  highestRentPayer: string;
  highestRentReceiver: string;
  totalTrades: number;
  totalAuctions: number;
}

export type MonopolyPhase = 'LOBBY' | 'PLAYING' | 'FINISHED';
export type TurnSubPhase =
  | 'ROLL'
  | 'DECIDE_BUY'
  | 'AUCTION'
  | 'PAY_DEBT'
  | 'END_TURN';

export interface LastMoveInfo {
  id: string;
  uid: string;
  from: number;
  to: number;
  steps: number;
  dice: [number, number];
  isDouble: boolean;
  timestamp: number;
}

export interface LastAcquisitionInfo {
  id: string;
  uid: string;
  spaceIndex: number;
  source: 'BUY' | 'AUCTION' | 'TRADE';
  price: number;
  timestamp: number;
}

export interface MonopolyRoomState {
  meta: {
    code: string;
    hostId: string;
    createdAt: number;
    startedAt?: number;
    endsAt?: number | null;
    matchId?: string;
  };
  phase: MonopolyPhase;
  settings: MonopolySettings;
  boardConfig: BoardConfig;
  players: Record<string, MonopolyPlayer>;
  turnOrder: string[];
  turnIndex: number;
  roundNumber: number;
  subPhase: TurnSubPhase;
  lastDice: [number, number] | null;
  doublesCount: number;
  hasRolled: boolean;
  pendingSpaceIndex: number | null;
  pendingDebt: {
    debtorId: string;
    creditorId: string | null; // null = bank
    amount: number;
    reason: string;
  } | null;
  turnEndsAt: number | null;
  freeParkingPot: number;
  bankHouses: number;
  bankHotels: number;
  ownership: Record<number, PropertyOwnership>;
  auction: AuctionState | null;
  activeTrade: TradeOffer | null;
  lastCardDrawn: { deck: 'CHANCE' | 'CHEST'; text: string; playerName: string } | null;
  lastMove?: LastMoveInfo | null;
  lastAcquisition?: LastAcquisitionInfo | null;
  logs: GameLogEntry[];
  stats: MonopolyStats;
  winnerId?: string | null;
}
