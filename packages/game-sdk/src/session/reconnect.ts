import { useEffect, useState } from 'react';
import { ref, onValue } from 'firebase/database';
import { db } from '../firebase';

const SESSION_KEY = 'heid_gameboard_active_session';
const HANDLED_LAUNCH_KEY = 'heid_handled_launch_ids';
const MAX_HANDLED_LAUNCHES = 20;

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
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed) ||
      typeof (parsed as ReconnectSession).roomCode !== 'string'
    ) {
      clearReconnectSession();
      return null;
    }
    const rec = parsed as ReconnectSession;
    const code = rec.roomCode.trim().toUpperCase();
    if (!code) {
      clearReconnectSession();
      return null;
    }
    if (Date.now() - (rec.savedAt || 0) > maxAgeMs) {
      clearReconnectSession();
      return null;
    }
    return { ...rec, roomCode: code };
  } catch {
    clearReconnectSession();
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

function readHandledLaunchIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem(HANDLED_LAUNCH_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

export function markLaunchIdHandled(launchId: string): void {
  if (typeof window === 'undefined' || !launchId) return;
  try {
    const existing = readHandledLaunchIds().filter((id) => id !== launchId);
    existing.push(launchId);
    const trimmed = existing.slice(-MAX_HANDLED_LAUNCHES);
    sessionStorage.setItem(HANDLED_LAUNCH_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage errors
  }
}

export function hasHandledLaunchId(launchId: string): boolean {
  if (typeof window === 'undefined' || !launchId) return false;
  return readHandledLaunchIds().includes(launchId);
}

/**
 * Safely clears local Hub/game session keys (preserving unrelated keys).
 * Used by AppErrorBoundary fallback and manual recovery buttons.
 */
export function clearAllLocalHubSession(): void {
  if (typeof window === 'undefined') return;
  const shouldRemove = (key: string) =>
    key.startsWith('heid_') || key.startsWith('guesswho_');

  try {
    const localKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && shouldRemove(k)) localKeys.push(k);
    }
    localKeys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore blocked storage
  }

  try {
    const sessionKeys: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && shouldRemove(k)) sessionKeys.push(k);
    }
    sessionKeys.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // ignore blocked storage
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
