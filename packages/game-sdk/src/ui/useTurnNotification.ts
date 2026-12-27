import { useEffect, useRef, useState } from 'react';
import { playSfx } from '../audio/sfx';

/**
 * Plays a gentle turn chime on false -> true transition and prefixes
 * the browser tab title while it is the player's turn.
 */
export function useTurnNotification(isMyTurn: boolean, turnLabel = 'Sua vez!'): boolean {
  const prevTurnRef = useRef<boolean>(false);
  const baseTitleRef = useRef<string>('');
  const [justNotified, setJustNotified] = useState(false);

  useEffect(() => {
    if (typeof document !== 'undefined' && !baseTitleRef.current) {
      baseTitleRef.current = document.title.replace(/^🔔\s.*?·\s/, '');
    }

    if (isMyTurn && !prevTurnRef.current) {
      playSfx('turn');
      setJustNotified(true);
      const t = setTimeout(() => setJustNotified(false), 3000);
      prevTurnRef.current = isMyTurn;
      return () => clearTimeout(t);
    }

    prevTurnRef.current = isMyTurn;
    return undefined;
  }, [isMyTurn]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const base = baseTitleRef.current || document.title.replace(/^🔔\s.*?·\s/, '');
    if (isMyTurn) {
      document.title = `🔔 ${turnLabel} · ${base}`;
    } else {
      document.title = base;
    }
    return () => {
      document.title = base;
    };
  }, [isMyTurn, turnLabel]);

  return justNotified;
}
