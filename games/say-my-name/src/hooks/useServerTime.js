import { useState, useEffect } from 'react';
import { ref, onValue } from 'firebase/database';
import { db } from '../firebase';

export function useServerTimeOffset() {
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    if (!db) return undefined;
    const offsetRef = ref(db, '.info/serverTimeOffset');
    const unsubscribe = onValue(offsetRef, (snap) => {
      const val = snap.val();
      if (typeof val === 'number') {
        setOffset(val);
      }
    });
    return () => unsubscribe();
  }, []);

  return offset;
}

export function getServerNow(offset = 0) {
  return Date.now() + offset;
}
