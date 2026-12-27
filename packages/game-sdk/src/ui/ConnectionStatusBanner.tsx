import React, { useEffect, useRef, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { Wifi, WifiOff } from 'lucide-react';
import { db, isFirebaseConfigured } from '../firebase';

export interface ConnectionStatusBannerProps {
  disabled?: boolean;
}

export const ConnectionStatusBanner: React.FC<ConnectionStatusBannerProps> = ({
  disabled = false,
}) => {
  const [status, setStatus] = useState<'ok' | 'offline' | 'reconnected'>('ok');
  const everOfflineRef = useRef(false);
  const graceReadyRef = useRef(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (disabled) {
      setStatus('ok');
      return undefined;
    }

    const markOffline = () => {
      if (!graceReadyRef.current) return;
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      everOfflineRef.current = true;
      setStatus('offline');
    };

    const markOnline = () => {
      if (everOfflineRef.current) {
        everOfflineRef.current = false;
        setStatus('reconnected');
        if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
        hideTimerRef.current = setTimeout(() => {
          setStatus('ok');
        }, 2500);
      } else {
        setStatus('ok');
      }
    };

    let firebaseOnline = true;
    let browserOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    const syncState = () => {
      if (browserOnline && firebaseOnline) {
        markOnline();
      } else {
        markOffline();
      }
    };

    const graceTimer = setTimeout(() => {
      graceReadyRef.current = true;
      syncState();
    }, 1800);

    const onBrowserOnline = () => {
      browserOnline = true;
      syncState();
    };
    const onBrowserOffline = () => {
      browserOnline = false;
      syncState();
    };

    window.addEventListener('online', onBrowserOnline);
    window.addEventListener('offline', onBrowserOffline);

    let unsubFirebase: (() => void) | null = null;
    if (isFirebaseConfigured && db) {
      try {
        unsubFirebase = onValue(ref(db, '.info/connected'), (snap) => {
          firebaseOnline = snap.val() === true;
          syncState();
        });
      } catch {
        // ignore listener failure
      }
    }

    return () => {
      clearTimeout(graceTimer);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      window.removeEventListener('online', onBrowserOnline);
      window.removeEventListener('offline', onBrowserOffline);
      unsubFirebase?.();
    };
  }, [disabled]);

  if (status === 'ok') return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[70] px-4 py-2 rounded-2xl shadow-2xl border text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap backdrop-blur-md transition-all"
      style={
        status === 'offline'
          ? {
              backgroundColor: 'rgba(245, 158, 11, 0.96)',
              borderColor: 'rgba(217, 119, 6, 0.6)',
              color: '#18181B',
            }
          : {
              backgroundColor: 'rgba(16, 185, 129, 0.96)',
              borderColor: 'rgba(5, 150, 105, 0.6)',
              color: '#FFFFFF',
            }
      }
    >
      {status === 'offline' ? (
        <>
          <WifiOff className="w-4 h-4 shrink-0" />
          Sem conexão — reconectando automaticamente...
        </>
      ) : (
        <>
          <Wifi className="w-4 h-4 shrink-0" />
          Conexão restabelecida!
        </>
      )}
    </div>
  );
};
