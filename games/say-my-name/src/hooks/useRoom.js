import { useState, useEffect, useRef } from 'react';
import { ref, onValue, onDisconnect, set, runTransaction } from 'firebase/database';
import { db, ensureAnonymousAuth, isFirebaseConfigured } from '../firebase';

export function useRoom(roomCode) {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState(null);

  const [meta, setMeta] = useState(null);
  const [settings, setSettings] = useState(null);
  const [players, setPlayers] = useState({});
  const [teams, setTeams] = useState({});
  const [game, setGame] = useState(null);
  const [turn, setTurn] = useState(null);
  const [lightning, setLightning] = useState(null);
  const [scores, setScores] = useState(null);
  const [stats, setStats] = useState(null);
  const [latestReaction, setLatestReaction] = useState(null);
  const [draftStatus, setDraftStatus] = useState({});
  const [privateData, setPrivateData] = useState(null);
  const [secretState, setSecretState] = useState(null);
  const [roomLoaded, setRoomLoaded] = useState(false);
  const [roomExists, setRoomExists] = useState(true);

  const hasJoinedPresenceRef = useRef(false);

  // 1. Anonymous Auth
  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      return;
    }
    let mounted = true;
    ensureAnonymousAuth()
      .then((u) => {
        if (mounted) {
          setUser(u);
          setAuthReady(true);
        }
      })
      .catch((err) => {
        if (mounted) {
          setAuthError(err.message || 'Erro ao autenticar anonimamente no Firebase.');
          setAuthReady(true);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  // 2. Subscribe to public room slices
  useEffect(() => {
    if (!roomCode || !user || !db) {
      setMeta(null);
      setSettings(null);
      setPlayers({});
      setTeams({});
      setGame(null);
      setTurn(null);
      setLightning(null);
      setScores(null);
      setStats(null);
      setLatestReaction(null);
      setDraftStatus({});
      setPrivateData(null);
      setSecretState(null);
      setRoomLoaded(false);
      setRoomExists(true);
      return undefined;
    }

    const code = roomCode.toUpperCase();
    const unsubs = [];

    unsubs.push(
      onValue(ref(db, `rooms/${code}/meta`), (snap) => {
        const val = snap.val();
        setMeta(val);
        setRoomExists(Boolean(val));
        setRoomLoaded(true);
      })
    );
    unsubs.push(onValue(ref(db, `rooms/${code}/settings`), (snap) => setSettings(snap.val())));
    unsubs.push(onValue(ref(db, `rooms/${code}/players`), (snap) => setPlayers(snap.val() || {})));
    unsubs.push(onValue(ref(db, `rooms/${code}/teams`), (snap) => setTeams(snap.val() || {})));
    unsubs.push(onValue(ref(db, `rooms/${code}/game`), (snap) => setGame(snap.val())));
    unsubs.push(onValue(ref(db, `rooms/${code}/turn`), (snap) => setTurn(snap.val())));
    unsubs.push(onValue(ref(db, `rooms/${code}/lightning`), (snap) => setLightning(snap.val())));
    unsubs.push(onValue(ref(db, `rooms/${code}/scores`), (snap) => setScores(snap.val() || {})));
    unsubs.push(onValue(ref(db, `rooms/${code}/stats`), (snap) => setStats(snap.val() || {})));
    unsubs.push(onValue(ref(db, `rooms/${code}/reactions/latest`), (snap) => setLatestReaction(snap.val())));
    unsubs.push(onValue(ref(db, `rooms/${code}/draftStatus`), (snap) => setDraftStatus(snap.val() || {})));

    // Subscribe to own private hand
    unsubs.push(
      onValue(ref(db, `rooms/${code}/private/${user.uid}`), (snap) => {
        setPrivateData(snap.val());
      })
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [roomCode, user]);

  // 3. Subscribe to secretState ONLY when this user is the activePlayer (anti-spoiler)
  const isActivePlayer = Boolean(user && turn?.activePlayerId === user.uid);
  useEffect(() => {
    if (!roomCode || !user || !db || !isActivePlayer) {
      setSecretState(null);
      return undefined;
    }
    const code = roomCode.toUpperCase();
    const unsub = onValue(
      ref(db, `rooms/${code}/secretState`),
      (snap) => {
        setSecretState(snap.val());
      },
      () => {
        setSecretState(null);
      }
    );
    return () => unsub();
  }, [roomCode, user, isActivePlayer]);

  // 4. Presence management via /.info/connected + onDisconnect
  const amInRoom = Boolean(user && players && players[user.uid]);
  useEffect(() => {
    if (!roomCode || !user || !db || !amInRoom) {
      hasJoinedPresenceRef.current = false;
      return undefined;
    }
    const code = roomCode.toUpperCase();
    const connectedRef = ref(db, '.info/connected');
    const onlineRef = ref(db, `rooms/${code}/players/${user.uid}/online`);

    const unsub = onValue(connectedRef, (snap) => {
      if (snap.val() === true) {
        hasJoinedPresenceRef.current = true;
        onDisconnect(onlineRef)
          .set(false)
          .then(() => set(onlineRef, true))
          .catch(() => {});
      }
    });

    return () => {
      unsub();
      if (hasJoinedPresenceRef.current) {
        set(onlineRef, false).catch(() => {});
      }
    };
  }, [roomCode, user, amInRoom]);

  // 5. Automatic Host Migration if current Host goes offline
  useEffect(() => {
    if (!roomCode || !user || !db || !meta?.hostId || !players) return;
    const currentHost = players[meta.hostId];
    if (currentHost && currentHost.online !== false) return;

    const onlinePlayers = Object.values(players)
      .filter((p) => p.online === true)
      .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));

    if (onlinePlayers.length === 0) return;
    const nextHost = onlinePlayers[0];
    if (nextHost.id !== user.uid) return;

    const code = roomCode.toUpperCase();
    const hostRef = ref(db, `rooms/${code}/meta/hostId`);
    runTransaction(hostRef, (curr) => {
      if (curr === meta.hostId) {
        return user.uid;
      }
      return curr;
    }).catch(() => {});
  }, [roomCode, user, meta?.hostId, players]);

  const isHost = Boolean(user && meta?.hostId === user.uid);

  return {
    user,
    authReady,
    authError,
    roomLoaded,
    roomExists,
    isHost,
    isActivePlayer,
    amInRoom,
    room: meta
      ? {
          meta,
          settings,
          players,
          teams,
          game,
          turn,
          lightning,
          scores,
          stats,
          latestReaction,
          draftStatus,
        }
      : null,
    privateData,
    secretState,
  };
}
