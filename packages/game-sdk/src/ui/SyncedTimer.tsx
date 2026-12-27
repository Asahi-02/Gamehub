import React, { useEffect, useRef, useState } from 'react';
import { Clock, Pause } from 'lucide-react';

export interface SyncedTimerProps {
  endsAt: number | null | undefined;
  pausedRemainingMs?: number | null;
  durationSec?: number;
  serverOffset?: number;
  onExpire?: () => void;
  compact?: boolean;
  label?: string;
}

export const SyncedTimer: React.FC<SyncedTimerProps> = ({
  endsAt,
  pausedRemainingMs = null,
  durationSec = 30,
  serverOffset = 0,
  onExpire,
  compact = false,
  label,
}) => {
  const [remainingMs, setRemainingMs] = useState(durationSec * 1000);
  const firedRef = useRef(false);
  const isPaused = typeof pausedRemainingMs === 'number';

  useEffect(() => {
    firedRef.current = false;
  }, [endsAt]);

  useEffect(() => {
    if (isPaused) {
      setRemainingMs(Math.max(0, pausedRemainingMs ?? 0));
      return undefined;
    }
    if (!endsAt) {
      setRemainingMs(durationSec * 1000);
      return undefined;
    }

    const tick = () => {
      const diff = Math.max(0, endsAt - (Date.now() + serverOffset));
      setRemainingMs(diff);
      if (diff <= 0 && !firedRef.current) {
        firedRef.current = true;
        onExpire?.();
      }
    };

    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [endsAt, pausedRemainingMs, isPaused, serverOffset, durationSec, onExpire]);

  const seconds = Math.ceil(remainingMs / 1000);
  const urgent = Boolean(!isPaused && endsAt && seconds <= 5 && seconds > 0);
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const formatted = mins > 0 ? `${mins}:${String(secs).padStart(2, '0')}` : `${seconds}s`;
  const progress = Math.min(100, Math.max(0, (remainingMs / Math.max(1000, durationSec * 1000)) * 100));

  if (compact) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold tabular-nums transition-colors ${
          isPaused
            ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
            : urgent
            ? 'bg-rose-500 text-white animate-pulse'
            : 'bg-violet-500/15 text-[#7C3AED] dark:text-[#C084FC]'
        }`}
      >
        {isPaused ? <Pause className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
        {isPaused ? `PAUSADO · ${formatted}` : formatted}
      </span>
    );
  }

  return (
    <div className="space-y-1.5 w-full">
      <div className="flex items-center justify-between text-xs font-extrabold">
        <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
          {isPaused ? <Pause className="w-3.5 h-3.5 text-amber-500" /> : <Clock className="w-3.5 h-3.5" />}
          {isPaused ? 'Pausado' : label || 'Tempo restante'}
        </span>
        <span
          className={`tabular-nums ${
            isPaused
              ? 'text-amber-600 dark:text-amber-400'
              : urgent
              ? 'text-rose-500 animate-pulse'
              : 'text-emerald-600 dark:text-emerald-400'
          }`}
        >
          {formatted}
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-150 ${
            isPaused
              ? 'bg-amber-500'
              : urgent
              ? 'bg-rose-500'
              : 'bg-gradient-to-r from-[#6D28D9] to-[#10B981]'
          }`}
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
};
