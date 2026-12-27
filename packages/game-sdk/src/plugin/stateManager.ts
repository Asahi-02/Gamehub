import { useEffect, useRef, useState } from 'react';
import { ref, onValue, set, push, remove, update, get } from 'firebase/database';
import { db } from '../firebase';
import type { HubRoom } from '../types';
import type { GameAction, GameStateSnapshot, HubGamePlugin } from './types';

function roomPath(roomCode: string) {
  return `hubRooms/${roomCode.trim().toUpperCase()}`;
}

function gameStatePath(roomCode: string) {
  return `hubGameStates/${roomCode.trim().toUpperCase()}`;
}

/**
 * Checks Firebase directly whether an embedded game's public state already exists.
 * Must be called by the Host before `plugin.init()` to prevent F5 reloads from wiping live matches.
 */
export async function hasEmbeddedGameState(roomCode: string): Promise<boolean> {
  if (!db || !roomCode) return false;
  const snap = await get(ref(db, `${gameStatePath(roomCode)}/public`));
  return snap.exists();
}

/**
 * Initializes the isolated gameState under `hubGameStates/{roomCode}`.
 * Keeping game state outside `hubRooms/{roomCode}` prevents parent `.read`
 * cascades from exposing `private/$uid` or host-only `secret` nodes.
 */
export async function initEmbeddedGameState<TPublic, TPrivate, TSecret>(
  roomCode: string,
  snapshot: GameStateSnapshot<TPublic, TPrivate, TSecret>
): Promise<void> {
  if (!db) throw new Error('Firebase não configurado.');
  const base = gameStatePath(roomCode);
  const updates: Record<string, unknown> = {
    [`${base}/public`]: snapshot.publicState,
    [`${base}/actions`]: null,
    [`${base}/secret`]: snapshot.secretState ?? null,
  };

  if (snapshot.privateByPlayer) {
    Object.entries(snapshot.privateByPlayer).forEach(([uid, privData]) => {
      updates[`${base}/private/${uid}`] = privData;
    });
  }

  await update(ref(db), updates);
}

/**
 * Dispatches a lightweight player action to the room's action queue.
 * Processed sequentially by the room Host to guarantee consistency and anti-cheat.
 */
export async function dispatchEmbeddedAction<T = Record<string, unknown>>(
  roomCode: string,
  senderId: string,
  type: string,
  payload: T = {} as T
): Promise<void> {
  if (!db) return;
  const actionsRef = ref(db, `${gameStatePath(roomCode)}/actions`);
  const newRef = push(actionsRef);
  await set(newRef, {
    id: newRef.key || `${Date.now()}`,
    type,
    senderId,
    payload,
    timestamp: Date.now(),
  });
}

/**
 * Returns every player in the Hub room back to the shared Lobby without disconnecting anyone.
 * Clears `hubGameStates/{roomCode}` and resets player `ready` flags with disjoint paths.
 */
export async function returnEmbeddedRoomToLobby(
  roomCode: string,
  players: HubRoom['players']
): Promise<void> {
  if (!db) return;
  const base = roomPath(roomCode);
  const stateBase = gameStatePath(roomCode);
  const updates: Record<string, unknown> = {
    [`${base}/meta/status`]: 'LOBBY',
    [`${base}/activeGame`]: null,
    [stateBase]: null,
  };
  Object.keys(players || {}).forEach((uid) => {
    updates[`${base}/players/${uid}/ready`] = false;
  });
  await update(ref(db), updates);
}

/**
 * Free-Tier optimized hook:
 * Every client attaches ONLY 2 listeners (`hubGameStates/{code}/public` and `private/${uid}`).
 * Exposes `stateLoaded` so Host never calls `plugin.init()` before the initial snapshot resolves.
 * The Host also subscribes to `actions` and processes them serially through a queue lock
 * so simultaneous player submissions never overwrite each other.
 */
export function useEmbeddedGameState<TPublic, TPrivate, TSecret>(
  roomCode: string,
  room: HubRoom | null,
  uid: string | null,
  isHost: boolean,
  plugin: HubGamePlugin<TPublic, TPrivate, TSecret> | null,
  serverOffset = 0
): { publicState: TPublic | null; privateState: TPrivate | null; stateLoaded: boolean } {
  const [publicState, setPublicState] = useState<TPublic | null>(null);
  const [privateState, setPrivateState] = useState<TPrivate | null>(null);
  const [stateLoaded, setStateLoaded] = useState<boolean>(false);

  const publicRefObj = useRef<TPublic | null>(null);
  const roomRefObj = useRef<HubRoom | null>(room);
  const pluginRefObj = useRef<HubGamePlugin<TPublic, TPrivate, TSecret> | null>(plugin);
  const serverOffsetRef = useRef<number>(serverOffset);

  const processingIdsRef = useRef<Set<string>>(new Set());
  const isProcessingQueueRef = useRef<boolean>(false);
  const pendingEntriesRef = useRef<Array<[string, GameAction]>>([]);

  publicRefObj.current = publicState;
  roomRefObj.current = room;
  pluginRefObj.current = plugin;
  serverOffsetRef.current = serverOffset;

  useEffect(() => {
    if (!db || !roomCode || !uid) {
      setPublicState(null);
      setPrivateState(null);
      setStateLoaded(false);
      return undefined;
    }

    setStateLoaded(false);
    const stateBase = gameStatePath(roomCode);
    const u1 = onValue(
      ref(db, `${stateBase}/public`),
      (snap) => {
        const val = snap.exists() ? (snap.val() as TPublic) : null;
        publicRefObj.current = val;
        setPublicState(val);
        setStateLoaded(true);
      },
      (err) => {
        console.error('[HubGameSDK] Erro ao ler gameState/public:', err);
        setStateLoaded(true);
      }
    );
    const u2 = onValue(ref(db, `${stateBase}/private/${uid}`), (snap) => {
      setPrivateState(snap.exists() ? (snap.val() as TPrivate) : null);
    });

    return () => {
      u1();
      u2();
    };
  }, [roomCode, uid]);

  // Host-only serialized action queue processor
  useEffect(() => {
    if (!db || !roomCode || !isHost || !plugin) return undefined;
    const stateBase = gameStatePath(roomCode);
    const actionsRef = ref(db, `${stateBase}/actions`);

    const drainQueue = async () => {
      if (isProcessingQueueRef.current) return;
      isProcessingQueueRef.current = true;

      try {
        while (pendingEntriesRef.current.length > 0) {
          const next = pendingEntriesRef.current.shift();
          if (!next) continue;
          const [key, action] = next;
          if (processingIdsRef.current.has(key)) continue;
          processingIdsRef.current.add(key);

          try {
            const currentRoom = roomRefObj.current;
            const currentPlugin = pluginRefObj.current;
            let currentPub = publicRefObj.current;
            if (!currentRoom || !currentPlugin) continue;

            if (currentPub === null) {
              const pubSnap = await get(ref(db!, `${stateBase}/public`));
              if (pubSnap.exists()) {
                currentPub = pubSnap.val() as TPublic;
                publicRefObj.current = currentPub;
              }
            }
            if (currentPub === null) continue;

            const secSnap = await get(ref(db!, `${stateBase}/secret`));
            let secretState = secSnap.exists() ? (secSnap.val() as TSecret) : null;

            await currentPlugin.onAction(
              {
                roomCode,
                room: currentRoom,
                publicState: currentPub,
                secretState,
                serverOffset: serverOffsetRef.current,
                updatePublic: async (nextPub) => {
                  publicRefObj.current = nextPub;
                  setPublicState(nextPub);
                  await set(ref(db!, `${stateBase}/public`), nextPub);
                },
                updatePrivate: async (targetUid, data) => {
                  await set(ref(db!, `${stateBase}/private/${targetUid}`), data);
                },
                updateAllPrivate: async (privateByPlayer) => {
                  const updates: Record<string, unknown> = {};
                  Object.entries(privateByPlayer).forEach(([targetUid, data]) => {
                    updates[`${stateBase}/private/${targetUid}`] = data;
                  });
                  if (Object.keys(updates).length > 0) {
                    await update(ref(db!), updates);
                  }
                },
                updateSecret: async (data) => {
                  secretState = data;
                  await set(ref(db!, `${stateBase}/secret`), data);
                },
              },
              action
            );
          } catch (err) {
            console.error('[HubGameSDK] Erro ao processar ação:', action?.type, err);
          } finally {
            await remove(ref(db!, `${stateBase}/actions/${key}`)).catch(() => {});
            processingIdsRef.current.delete(key);
          }
        }
      } finally {
        isProcessingQueueRef.current = false;
        if (pendingEntriesRef.current.length > 0) {
          void drainQueue();
        }
      }
    };

    const unsub = onValue(actionsRef, (snap) => {
      if (!snap.exists()) return;
      const raw = snap.val() as Record<string, GameAction>;
      const entries = Object.entries(raw).sort(
        (a, b) => (a[1].timestamp || 0) - (b[1].timestamp || 0)
      );

      const queuedKeys = new Set(pendingEntriesRef.current.map(([k]) => k));
      for (const entry of entries) {
        if (!processingIdsRef.current.has(entry[0]) && !queuedKeys.has(entry[0])) {
          pendingEntriesRef.current.push(entry);
          queuedKeys.add(entry[0]);
        }
      }
      pendingEntriesRef.current.sort((a, b) => (a[1].timestamp || 0) - (b[1].timestamp || 0));
      void drainQueue();
    });

    return () => {
      unsub();
      pendingEntriesRef.current = [];
    };
  }, [roomCode, isHost, plugin]);

  return { publicState, privateState, stateLoaded };
}
