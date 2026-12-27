import { useEffect, useState } from 'react';
import { ref, onValue } from 'firebase/database';
import { db } from '../firebase';

const SESSION_KEY = 'heid_gameboard_active_session';

export interface ReconnectSession {
  roomCode: string;
  gameId?: string;
  savedAt: number;
}

export function saveReconnectSession(session: Omit<ReconnectSession, 'savedAt'>): void {
  if (typeof window === 'undefined') return;
  const payload: ReconnectSession = {
    roomCode: session.roomCode.trim().toUpperCase(),
    gameId: session.gameId,
    savedAt: Date.now(),
  };
  const str = JSON.stringify(payload);
  try {
    sessionStorage.setItem(SESSION_KEY, str);
    localStorage.setItem(SESSION_KEY, str);
  } catch {
    // ignore storage quota errors
  }
}

export function getReconnectSession(maxAgeMs = 6 * 60 * 60 * 1000): ReconnectSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ReconnectSession;
    if (!parsed?.roomCode) return null;
    if (Date.now() - (parsed.savedAt || 0) > maxAgeMs) {
      clearReconnectSession();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearReconnectSession(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

/**
 * Syncs client clock with Firebase server time offset (/.info/serverTimeOffset).
 */
export function useServerTimeOffset(): number {
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    if (!db) return undefined;
    return onValue(ref(db, '.info/serverTimeOffset'), (snap) => {
      const val = snap.val();
      if (typeof val === 'number') setOffset(val);
    });
  }, []);

  return offset;
}
