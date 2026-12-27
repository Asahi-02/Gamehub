import React, { useEffect, useRef, useState } from 'react';
import { Pause } from 'lucide-react';
import { sound } from '../utils/sound';

export default function TimerRing({
  turnEndTime,
  durationSec = 30,
  status = 'WAITING',
  pausedRemainingMs = null,
  serverOffset = 0,
  onTimeUp,
  isController = false,
  size = 'lg',
}) {
  const [remainingMs, setRemainingMs] = useState(durationSec * 1000);
  const lastSecRef = useRef(null);
  const firedRef = useRef(false);

  useEffect(() => {
    firedRef.current = false;
    lastSecRef.current = null;
  }, [turnEndTime, status]);

  useEffect(() => {
    if (status === 'WAITING') {
      setRemainingMs(durationSec * 1000);
      return undefined;
    }

    if (status === 'PAUSED') {
      setRemainingMs(pausedRemainingMs ?? durationSec * 1000);
      return undefined;
    }

    if (status !== 'ACTIVE' || !turnEndTime) {
      return undefined;
    }

    const tick = () => {
      const serverNow = Date.now() + serverOffset;
      const diff = Math.max(0, turnEndTime - serverNow);
      setRemainingMs(diff);

      const sec = Math.ceil(diff / 1000);
      if (sec <= 5 && sec > 0 && lastSecRef.current !== sec) {
        lastSecRef.current = sec;
        sound.playTick(sec <= 3);
      }

      if (diff <= 0 && !firedRef.current) {
        firedRef.current = true;
        sound.playTurnEnd();
        if (isController && onTimeUp) {
          onTimeUp();
        }
      }
    };

    tick();
    const interval = setInterval(tick, 100);
    return () => clearInterval(interval);
  }, [turnEndTime, status, pausedRemainingMs, serverOffset, durationSec, isController, onTimeUp]);

  const totalMs = Math.max(1000, durationSec * 1000);
  const seconds = Math.ceil(remainingMs / 1000);
  const progress = Math.min(1, Math.max(0, remainingMs / totalMs));
  const isUrgent = status === 'ACTIVE' && seconds <= 5 && seconds > 0;
  const isPaused = status === 'PAUSED';

  const radius = size === 'sm' ? 32 : 52;
  const stroke = size === 'sm' ? 6 : 8;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);
  const boxSize = (radius + stroke) * 2;

  const strokeColor = isPaused
    ? '#C084FC'
    : isUrgent
    ? '#F43F5E'
    : progress > 0.35
    ? '#10B981'
    : '#7C3AED';

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${
        isUrgent ? 'animate-pulse-urgent' : ''
      }`}
    >
      <svg width={boxSize} height={boxSize} className="-rotate-90">
        <circle
          cx={boxSize / 2}
          cy={boxSize / 2}
          r={radius}
          fill="transparent"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-slate-200 dark:text-white/10"
        />
        <circle
          cx={boxSize / 2}
          cy={boxSize / 2}
          r={radius}
          fill="transparent"
          stroke={strokeColor}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset,stroke] duration-100"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {isPaused ? (
          <>
            <Pause className="w-5 h-5 text-[#C084FC] mb-0.5" />
            <span className="text-xs font-bold text-slate-500 dark:text-slate-300">
              {seconds}s
            </span>
          </>
        ) : (
          <span
            className={`font-display font-bold tabular-nums leading-none ${
              size === 'sm' ? 'text-xl' : 'text-4xl'
            } ${
              isUrgent
                ? 'text-rose-500'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {seconds}
          </span>
        )}
      </div>
    </div>
  );
}
