import React, { useEffect, useRef, useState } from 'react';
import type { HubRoomReaction } from '../types';

interface FloatingReactionItem extends HubRoomReaction {
  rightPct: number;
}

export interface ReactionOverlayProps {
  latestReaction?: HubRoomReaction | null;
}

export const ReactionOverlay: React.FC<ReactionOverlayProps> = ({ latestReaction }) => {
  const [items, setItems] = useState<FloatingReactionItem[]>([]);
  const lastIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!latestReaction?.id || latestReaction.id === lastIdRef.current) return;
    if (Date.now() - (latestReaction.createdAt || 0) > 6000) return;
    lastIdRef.current = latestReaction.id;

    const item: FloatingReactionItem = {
      ...latestReaction,
      rightPct: 10 + Math.floor(Math.random() * 55),
    };

    setItems((prev) => [...prev.slice(-5), item]);
    const timer = setTimeout(() => {
      setItems((prev) => prev.filter((x) => x.id !== item.id));
    }, 2400);

    return () => clearTimeout(timer);
  }, [latestReaction]);

  if (items.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 bottom-16 z-[65] h-48 overflow-hidden"
    >
      {items.map((item) => (
        <div
          key={item.id}
          className="absolute bottom-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 dark:bg-[#14141C]/95 border border-slate-200/80 dark:border-white/15 shadow-xl animate-float-reaction"
          style={{ right: `${item.rightPct}%` }}
        >
          <span className="text-2xl leading-none">{item.emoji}</span>
          <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100 max-w-[100px] truncate">
            {item.senderName}
          </span>
        </div>
      ))}
    </div>
  );
};
