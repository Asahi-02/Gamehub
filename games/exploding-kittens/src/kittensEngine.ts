import {
  shuffleItems,
  type ActionLogItem,
  type GameStateSnapshot,
  type HubRoomPlayer,
} from '@hub/game-sdk';

export type KittenCardKind =
  | 'exploding_kitten'
  | 'defuse'
  | 'nope'
  | 'attack'
  | 'skip'
  | 'see_future'
  | 'shuffle'
  | 'favor'
  | 'cat_taco'
  | 'cat_melon'
  | 'cat_beard'
  | 'cat_rainbow';

export interface KittenCard {
  id: string;
  kind: KittenCardKind;
}

export const KITTEN_META: Record<
  KittenCardKind,
  { name: string; emoji: string; color: string; desc: string; isCat?: boolean }
> = {
  exploding_kitten: { name: 'Bomba!', emoji: '💣', color: 'bg-rose-600 text-white border-rose-300', desc: 'Sem Desarme = explode!' },
  defuse: { name: 'Desarme', emoji: '🛠️', color: 'bg-emerald-600 text-white border-emerald-300', desc: 'Salva da bomba e reinsere.' },
  nope: { name: 'NOPE!', emoji: '✋', color: 'bg-zinc-900 text-amber-300 border-amber-400', desc: 'Anula qualquer ação.' },
  attack: { name: 'Ataque', emoji: '⚡', color: 'bg-amber-500 text-zinc-950 border-amber-200', desc: 'Passa +2 turnos ao próximo.' },
  skip: { name: 'Pular', emoji: '⏭️', color: 'bg-sky-600 text-white border-sky-300', desc: 'Encerra turno sem comprar.' },
  see_future: { name: 'Ver Futuro', emoji: '🔮', color: 'bg-purple-600 text-white border-purple-300', desc: 'Espia topo (3 cartas).' },
  shuffle: { name: 'Embaralhar', emoji: '🔀', color: 'bg-indigo-600 text-white border-indigo-300', desc: 'Embaralha o monte.' },
  favor: { name: 'Favor', emoji: '🤝', color: 'bg-pink-600 text-white border-pink-300', desc: 'Alvo te entrega 1 carta.' },
  cat_taco: { name: 'TacoCat', emoji: '🌮', color: 'bg-orange-100 text-orange-900 border-orange-400', desc: 'Par rouba carta.', isCat: true },
  cat_melon: { name: 'MelãoCat', emoji: '🍉', color: 'bg-lime-100 text-lime-900 border-lime-400', desc: 'Par rouba carta.', isCat: true },
  cat_beard: { name: 'BarbaCat', emoji: '🧔', color: 'bg-slate-200 text-slate-900 border-slate-400', desc: 'Par rouba carta.', isCat: true },
  cat_rainbow: { name: 'Arco-Íris', emoji: '🌈', color: 'bg-fuchsia-100 text-fuchsia-900 border-fuchsia-400', desc: 'Par rouba carta.', isCat: true },
};

export type KittenPhase =
  | 'PLAYING'
  | 'NOPE_WINDOW'
  | 'FAVOR_GIVE'
  | 'DEFUSE_REINSERT'
  | 'FINISHED';

export interface KittenPendingAction {
  actorId: string;
  kind: 'attack' | 'skip' | 'see_future' | 'shuffle' | 'favor' | 'cat_pair';
  targetId?: string | null;
  noped: boolean;
  label: string;
}

export interface KittenPublicState {
  matchId: string;
  phase: KittenPhase;
  playerOrder: string[];
  eliminatedIds: string[];
  activePlayerId: string;
  turnsRemaining: number;
  deckCount: number;
  bombsInDeck: number;
  handCounts: Record<string, number>;
  topDiscard: KittenCard | null;
  pendingAction: KittenPendingAction | null;
  passedNopeIds: string[];
  favorGiverId: string | null;
  favorRequesterId: string | null;
  defusingPlayerId: string | null;
  nopeWindowSec: number;
  turnEndsAt: number | null;
  pausedRemainingMs: number | null;
  log: ActionLogItem[];
}

export interface KittenPrivateState {
  hand: KittenCard[];
  peekCards?: KittenCard[] | null;
}

export interface KittenSecretState {
  deck: KittenCard[];
  hands: Record<string, KittenCard[]>;
  peekByPlayer?: Record<string, KittenCard[]>;
}

function pushLog(
  list: ActionLogItem[],
  text: string,
  tone: ActionLogItem['tone'] = 'info'
): ActionLogItem[] {
  return [
    {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text,
      tone,
      timestamp: Date.now(),
    },
    ...(list || []),
  ].slice(0, 22);
}

function aliveIds(pub: KittenPublicState): string[] {
  return pub.playerOrder.filter((id) => !pub.eliminatedIds.includes(id));
}

function nextAliveId(pub: KittenPublicState, fromId: string): string {
  const idx = pub.playerOrder.indexOf(fromId);
  for (let i = 1; i <= pub.playerOrder.length; i++) {
    const cand = pub.playerOrder[(idx + i) % pub.playerOrder.length];
    if (!pub.eliminatedIds.includes(cand)) return cand;
  }
  return fromId;
}

function buildHandCounts(hands: Record<string, KittenCard[]>): Record<string, number> {
  const out: Record<string, number> = {};
  Object.entries(hands).forEach(([uid, h]) => { out[uid] = h.length; });
  return out;
}

function buildPrivateMap(secret: KittenSecretState): Record<string, KittenPrivateState> {
  const map: Record<string, KittenPrivateState> = {};
  Object.entries(secret.hands).forEach(([uid, h]) => {
    map[uid] = { hand: [...h], peekCards: secret.peekByPlayer?.[uid] || null };
  });
  return map;
}

function syncBase(pub: KittenPublicState, secret: KittenSecretState, logText?: string, tone: ActionLogItem['tone'] = 'info') {
  const bombs = secret.deck.filter((c) => c.kind === 'exploding_kitten').length;
  const alive = aliveIds(pub);
  return {
    publicState: {
      ...pub,
      phase: (alive.length <= 1 ? 'FINISHED' : pub.phase) as KittenPhase,
      deckCount: secret.deck.length,
      bombsInDeck: bombs,
      handCounts: buildHandCounts(secret.hands),
      log: logText ? pushLog(pub.log, logText, tone) : pub.log,
    },
    secretState: secret,
    privateByPlayer: buildPrivateMap(secret),
  };
}

export function createKittensMatch(
  players: HubRoomPlayer[],
  houseRules: Record<string, unknown>
): GameStateSnapshot<KittenPublicState, KittenPrivateState, KittenSecretState> {
  const ordered = shuffleItems(players.filter((p) => p.role !== 'spectator').slice(0, 6).map((p) => p.id));
  const handSize = Number(houseRules.startingHandSize || 5);
  const nopeWindowSec = Number(houseRules.nopeWindowSec || 8);

  const nonBombs: KittenCard[] = [];
  const pushMany = (kind: KittenCardKind, count: number) => {
    for (let i = 0; i < count; i++) nonBombs.push({ id: `ek_${kind}_${i}`, kind });
  };
  pushMany('nope', 5);
  pushMany('attack', 4);
  pushMany('skip', 4);
  pushMany('see_future', 5);
  pushMany('shuffle', 4);
  pushMany('favor', 4);
  pushMany('cat_taco', 4);
  pushMany('cat_melon', 4);
  pushMany('cat_beard', 4);
  pushMany('cat_rainbow', 4);

  const shuffled = shuffleItems(nonBombs);
  const hands: Record<string, KittenCard[]> = {};
  ordered.forEach((uid, idx) => {
    hands[uid] = [
      { id: `ek_defuse_init_${idx}`, kind: 'defuse' },
      ...shuffled.splice(0, handSize),
    ];
  });

  // Add bombs (players - 1) and extra defuses (2)
  const deckPool: KittenCard[] = [
    ...shuffled,
    { id: 'ek_defuse_extra_1', kind: 'defuse' },
    { id: 'ek_defuse_extra_2', kind: 'defuse' },
  ];
  for (let i = 0; i < Math.max(1, ordered.length - 1); i++) {
    deckPool.push({ id: `ek_bomb_${i}`, kind: 'exploding_kitten' });
  }
  const deck = shuffleItems(deckPool);

  const secret: KittenSecretState = { deck, hands, peekByPlayer: {} };
  const pub: KittenPublicState = {
    matchId: `ek_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    phase: 'PLAYING',
    playerOrder: ordered,
    eliminatedIds: [],
    activePlayerId: ordered[0],
    turnsRemaining: 1,
    deckCount: deck.length,
    bombsInDeck: Math.max(1, ordered.length - 1),
    handCounts: buildHandCounts(hands),
    topDiscard: null,
    pendingAction: null,
    passedNopeIds: [],
    favorGiverId: null,
    favorRequesterId: null,
    defusingPlayerId: null,
    nopeWindowSec,
    turnEndsAt: null,
    pausedRemainingMs: null,
    log: [],
  };

  return syncBase(pub, secret, `Exploding Kittens iniciado! ${Math.max(1, ordered.length - 1)} bomba(s) no monte.`, 'info');
}

function advanceTurn(pub: KittenPublicState, secret: KittenSecretState, logText: string, tone: ActionLogItem['tone'] = 'info') {
  const remainingTurns = pub.turnsRemaining - 1;
  if (remainingTurns > 0 && !pub.eliminatedIds.includes(pub.activePlayerId)) {
    return syncBase(
      { ...pub, phase: 'PLAYING', turnsRemaining: remainingTurns, pendingAction: null, passedNopeIds: [], turnEndsAt: null },
      secret,
      logText,
      tone
    );
  }
  const nextId = nextAliveId(pub, pub.activePlayerId);
  return syncBase(
    { ...pub, phase: 'PLAYING', activePlayerId: nextId, turnsRemaining: 1, pendingAction: null, passedNopeIds: [], turnEndsAt: null },
    secret,
    logText,
    tone
  );
}

export function applyPlayKittenCard(
  pub: KittenPublicState,
  secret: KittenSecretState,
  uid: string,
  cardId: string,
  targetId: string | null,
  playersMap: Record<string, HubRoomPlayer>,
  serverOffset: number
) {
  if (pub.phase !== 'PLAYING' || pub.activePlayerId !== uid) return syncBase(pub, secret);
  const hand = [...(secret.hands[uid] || [])];
  const idx = hand.findIndex((c) => c.id === cardId);
  if (idx === -1) return syncBase(pub, secret);
  const card = hand[idx];
  if (!['attack', 'skip', 'see_future', 'shuffle', 'favor'].includes(card.kind)) {
    return syncBase(pub, secret);
  }
  hand.splice(idx, 1);
  const nextSec = { ...secret, hands: { ...secret.hands, [uid]: hand } };
  const pName = playersMap[uid]?.name || 'Jogador';
  const tName = targetId ? playersMap[targetId]?.name || 'Alvo' : '';
  const meta = KITTEN_META[card.kind];
  const label = `${pName} jogou ${meta.emoji} ${meta.name}${targetId ? ` em ${tName}` : ''}!`;

  return syncBase(
    {
      ...pub,
      phase: 'NOPE_WINDOW',
      topDiscard: card,
      pendingAction: {
        actorId: uid,
        kind: card.kind as KittenPendingAction['kind'],
        targetId,
        noped: false,
        label,
      },
      passedNopeIds: [uid],
      turnEndsAt: Date.now() + serverOffset + pub.nopeWindowSec * 1000,
    },
    nextSec,
    label,
    'warning'
  );
}

export function applyPlayCatPair(
  pub: KittenPublicState,
  secret: KittenSecretState,
  uid: string,
  cardIds: [string, string],
  targetId: string,
  playersMap: Record<string, HubRoomPlayer>,
  serverOffset: number
) {
  if (pub.phase !== 'PLAYING' || pub.activePlayerId !== uid || !targetId || targetId === uid) {
    return syncBase(pub, secret);
  }
  const hand = [...(secret.hands[uid] || [])];
  const c1 = hand.find((c) => c.id === cardIds[0]);
  const c2 = hand.find((c) => c.id === cardIds[1]);
  if (!c1 || !c2 || c1.id === c2.id || c1.kind !== c2.kind || !KITTEN_META[c1.kind].isCat) {
    return syncBase(pub, secret);
  }
  const remaining = hand.filter((c) => c.id !== c1.id && c.id !== c2.id);
  const nextSec = { ...secret, hands: { ...secret.hands, [uid]: remaining } };
  const pName = playersMap[uid]?.name || 'Jogador';
  const tName = playersMap[targetId]?.name || 'Alvo';
  const label = `${pName} jogou Par de ${KITTEN_META[c1.kind].name} para roubar de ${tName}!`;

  return syncBase(
    {
      ...pub,
      phase: 'NOPE_WINDOW',
      topDiscard: c1,
      pendingAction: { actorId: uid, kind: 'cat_pair', targetId, noped: false, label },
      passedNopeIds: [uid],
      turnEndsAt: Date.now() + serverOffset + pub.nopeWindowSec * 1000,
    },
    nextSec,
    label,
    'warning'
  );
}

export function applyPlayNope(
  pub: KittenPublicState,
  secret: KittenSecretState,
  uid: string,
  playersMap: Record<string, HubRoomPlayer>,
  serverOffset: number
) {
  if (pub.phase !== 'NOPE_WINDOW' || !pub.pendingAction || pub.eliminatedIds.includes(uid)) {
    return syncBase(pub, secret);
  }
  const hand = [...(secret.hands[uid] || [])];
  const nopeIdx = hand.findIndex((c) => c.kind === 'nope');
  if (nopeIdx === -1) return syncBase(pub, secret);
  const [nopeCard] = hand.splice(nopeIdx, 1);
  const nextNoped = !pub.pendingAction.noped;
  const pName = playersMap[uid]?.name || 'Jogador';
  return syncBase(
    {
      ...pub,
      topDiscard: nopeCard,
      pendingAction: { ...pub.pendingAction, noped: nextNoped },
      passedNopeIds: [uid],
      turnEndsAt: Date.now() + serverOffset + pub.nopeWindowSec * 1000,
    },
    { ...secret, hands: { ...secret.hands, [uid]: hand } },
    `${pName} jogou ${nextNoped ? 'NOPE! ✋ (Ação ANULADA)' : 'YUP! (Reverteu o NOPE!)'}`,
    'warning'
  );
}

export function applyResolveNopeWindow(
  pub: KittenPublicState,
  secret: KittenSecretState,
  uid: string,
  playersMap: Record<string, HubRoomPlayer>,
  force = false
) {
  if (pub.phase !== 'NOPE_WINDOW' || !pub.pendingAction) return syncBase(pub, secret);
  const alive = aliveIds(pub);
  const passed = Array.from(new Set([...pub.passedNopeIds, uid]));
  if (!force && !alive.every((id) => passed.includes(id))) {
    return syncBase({ ...pub, passedNopeIds: passed }, secret);
  }

  const pending = pub.pendingAction;
  if (pending.noped) {
    return syncBase(
      { ...pub, phase: 'PLAYING', pendingAction: null, passedNopeIds: [], turnEndsAt: null },
      secret,
      'Ação cancelada por NOPE!',
      'info'
    );
  }

  const actorName = playersMap[pending.actorId]?.name || 'Jogador';
  switch (pending.kind) {
    case 'skip':
      return advanceTurn(pub, secret, `${actorName} pulou o turno!`, 'success');
    case 'attack': {
      const nextId = nextAliveId(pub, pending.actorId);
      const extraTurns = pub.turnsRemaining > 1 ? pub.turnsRemaining + 2 : 2;
      return syncBase(
        {
          ...pub,
          phase: 'PLAYING',
          activePlayerId: nextId,
          turnsRemaining: extraTurns,
          pendingAction: null,
          passedNopeIds: [],
          turnEndsAt: null,
        },
        secret,
        `${actorName} atacou! ${playersMap[nextId]?.name || 'Próximo'} joga ${extraTurns} turno(s).`,
        'warning'
      );
    }
    case 'shuffle':
      return syncBase(
        { ...pub, phase: 'PLAYING', pendingAction: null, passedNopeIds: [], turnEndsAt: null },
        { ...secret, deck: shuffleItems(secret.deck) },
        `${actorName} embaralhou o monte!`,
        'info'
      );
    case 'see_future': {
      const top3 = secret.deck.slice(0, 3);
      return syncBase(
        { ...pub, phase: 'PLAYING', pendingAction: null, passedNopeIds: [], turnEndsAt: null },
        { ...secret, peekByPlayer: { ...(secret.peekByPlayer || {}), [pending.actorId]: top3 } },
        `${actorName} espiou as 3 cartas do topo!`,
        'info'
      );
    }
    case 'favor': {
      const tid = pending.targetId;
      if (!tid || (secret.hands[tid] || []).length === 0) {
        return syncBase({ ...pub, phase: 'PLAYING', pendingAction: null, passedNopeIds: [], turnEndsAt: null }, secret, 'Alvo sem cartas para dar Favor.');
      }
      return syncBase(
        {
          ...pub,
          phase: 'FAVOR_GIVE',
          pendingAction: null,
          passedNopeIds: [],
          favorGiverId: tid,
          favorRequesterId: pending.actorId,
          turnEndsAt: null,
        },
        secret,
        `${playersMap[tid]?.name || 'Alvo'} deve escolher 1 carta para dar a ${actorName}.`,
        'warning'
      );
    }
    case 'cat_pair': {
      const tid = pending.targetId;
      if (!tid || (secret.hands[tid] || []).length === 0) {
        return syncBase({ ...pub, phase: 'PLAYING', pendingAction: null, passedNopeIds: [], turnEndsAt: null }, secret, 'Alvo sem cartas para roubar.');
      }
      const targetHand = [...(secret.hands[tid] || [])];
      const stealIdx = Math.floor(Math.random() * targetHand.length);
      const [stolen] = targetHand.splice(stealIdx, 1);
      const nextHands = {
        ...secret.hands,
        [tid]: targetHand,
        [pending.actorId]: [...(secret.hands[pending.actorId] || []), stolen],
      };
      return syncBase(
        { ...pub, phase: 'PLAYING', pendingAction: null, passedNopeIds: [], turnEndsAt: null },
        { ...secret, hands: nextHands },
        `${actorName} roubou 1 carta aleatória de ${playersMap[tid]?.name || 'alvo'}!`,
        'success'
      );
    }
  }
}

export function applyGiveFavorCard(
  pub: KittenPublicState,
  secret: KittenSecretState,
  giverId: string,
  cardId: string,
  playersMap: Record<string, HubRoomPlayer>
) {
  if (pub.phase !== 'FAVOR_GIVE' || pub.favorGiverId !== giverId || !pub.favorRequesterId) {
    return syncBase(pub, secret);
  }
  const giverHand = [...(secret.hands[giverId] || [])];
  const idx = giverHand.findIndex((c) => c.id === cardId);
  if (idx === -1) return syncBase(pub, secret);
  const [given] = giverHand.splice(idx, 1);
  const nextHands = {
    ...secret.hands,
    [giverId]: giverHand,
    [pub.favorRequesterId]: [...(secret.hands[pub.favorRequesterId] || []), given],
  };
  return syncBase(
    { ...pub, phase: 'PLAYING', favorGiverId: null, favorRequesterId: null },
    { ...secret, hands: nextHands },
    `${playersMap[giverId]?.name || 'Alvo'} entregou 1 carta para ${playersMap[pub.favorRequesterId]?.name || 'jogador'}.`,
    'info'
  );
}

export function applyDrawKittenCard(
  pub: KittenPublicState,
  secret: KittenSecretState,
  uid: string,
  playersMap: Record<string, HubRoomPlayer>
) {
  if (pub.phase !== 'PLAYING' || pub.activePlayerId !== uid) return syncBase(pub, secret);
  const deck = [...secret.deck];
  const card = deck.shift();
  const clearPeek = { ...(secret.peekByPlayer || {}) };
  delete clearPeek[uid];

  if (!card) return advanceTurn(pub, { ...secret, peekByPlayer: clearPeek }, 'Monte vazio!');
  const pName = playersMap[uid]?.name || 'Jogador';

  if (card.kind === 'exploding_kitten') {
    const myHand = [...(secret.hands[uid] || [])];
    const defuseIdx = myHand.findIndex((c) => c.kind === 'defuse');
    if (defuseIdx !== -1) {
      const [defuseCard] = myHand.splice(defuseIdx, 1);
      return syncBase(
        { ...pub, phase: 'DEFUSE_REINSERT', defusingPlayerId: uid, topDiscard: defuseCard },
        { ...secret, deck, hands: { ...secret.hands, [uid]: myHand }, peekByPlayer: clearPeek },
        `${pName} puxou a BOMBA, mas DESARMOU! 🛠️ Escolha onde esconder no monte.`,
        'warning'
      );
    }
    const nextElim = Array.from(new Set([...pub.eliminatedIds, uid]));
    const nextPub: KittenPublicState = { ...pub, eliminatedIds: nextElim, topDiscard: card };
    const nextSec = { ...secret, deck, hands: { ...secret.hands, [uid]: [] }, peekByPlayer: clearPeek };
    return advanceTurn(nextPub, nextSec, `💥 ${pName} EXPLODIU e foi eliminado(a)!`, 'danger');
  }

  const nextHands = { ...secret.hands, [uid]: [...(secret.hands[uid] || []), card] };
  return advanceTurn(pub, { ...secret, deck, hands: nextHands, peekByPlayer: clearPeek }, `${pName} comprou 1 carta em segurança.`);
}

export function applyReinsertBomb(
  pub: KittenPublicState,
  secret: KittenSecretState,
  uid: string,
  positionIndex: number,
  playersMap: Record<string, HubRoomPlayer>
) {
  if (pub.phase !== 'DEFUSE_REINSERT' || pub.defusingPlayerId !== uid) return syncBase(pub, secret);
  const deck = [...secret.deck];
  const pos = Math.max(0, Math.min(deck.length, Math.floor(positionIndex)));
  deck.splice(pos, 0, { id: `ek_bomb_re_${Date.now()}`, kind: 'exploding_kitten' });
  return advanceTurn(
    { ...pub, defusingPlayerId: null },
    { ...secret, deck },
    `${playersMap[uid]?.name || 'Jogador'} devolveu a bomba secretamente ao monte!`,
    'success'
  );
}
