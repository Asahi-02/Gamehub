import React, { useEffect, useRef, useState } from 'react';
import { Smile } from 'lucide-react';

export const HUB_REACTION_EMOJIS = ['😂', '🔥', '😱', '👏', '💀'];

export interface ReactionBarProps {
  onSend: (emoji: string) => void | Promise<void>;
  disabled?: boolean;
  compact?: boolean;
}

export const ReactionBar: React.FC<ReactionBarProps> = ({
  onSend,
  disabled = false,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [coolingDown, setCoolingDown] = useState(false);
  const cooldownRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (cooldownRef.current) clearTimeout(cooldownRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const handlePick = (emoji: string) => {
    if (disabled || coolingDown) return;
    setOpen(false);
    setCoolingDown(true);
    Promise.resolve(onSend(emoji)).catch(() => {});
    if (cooldownRef.current) clearTimeout(cooldownRef.current);
    cooldownRef.current = setTimeout(() => setCoolingDown(false), 1200);
  };

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        type="button"
        disabled={disabled || coolingDown}
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center gap-1.5 rounded-2xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 font-bold transition-all disabled:opacity-50 ${
          compact ? 'text-xs py-1.5 px-2.5' : 'text-xs sm:text-sm py-2 px-3'
        }`}
        aria-label="Reagir com emoji"
        title="Enviar reação rápida"
      >
        <Smile className="w-4 h-4 text-amber-500" />
        <span className="hidden sm:inline">Reagir</span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-2 z-50 flex items-center gap-1 p-1.5 rounded-2xl bg-white dark:bg-[#1A1A26] border border-slate-200 dark:border-white/15 shadow-2xl animate-pop-badge"
        >
          {HUB_REACTION_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              role="menuitem"
              onClick={() => handlePick(emoji)}
              className="w-9 h-9 rounded-xl text-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/10 active:scale-125 transition-transform"
              aria-label={`Reagir ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
