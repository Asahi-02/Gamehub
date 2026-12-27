import React, { useState } from 'react';
import {
  Sun,
  Moon,
  Volume2,
  VolumeX,
  Layers,
  Copy,
  Check,
  LogOut,
  Sparkles,
  Home,
} from 'lucide-react';
import { returnToHubLobby } from '@hub/game-sdk';
import { APP_NAME } from '../utils/constants';
import { sound } from '../utils/sound';

export default function Navbar({
  isDark,
  toggleTheme,
  roomCode,
  isHost = false,
  onOpenDeckManager,
  onLeaveRoom,
  showDeckButton = true,
}) {
  const [muted, setMuted] = useState(sound.isMuted());
  const [copied, setCopied] = useState(false);

  const handleToggleMute = () => {
    const next = sound.toggleMute();
    setMuted(next);
    if (!next) sound.playTick(false);
  };

  const handleCopyInvite = async () => {
    if (!roomCode) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#09090B]/85 backdrop-blur-lg">
      <div className="max-w-5xl mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-2">
        {/* Brand */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#6D28D9] via-[#7C3AED] to-[#10B981] flex items-center justify-center shadow-md shadow-violet-600/20 shrink-0">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div className="leading-tight truncate">
            <h1 className="font-display font-bold text-lg sm:text-xl tracking-tight bg-gradient-to-r from-[#6D28D9] via-[#9333EA] to-[#10B981] dark:from-[#C084FC] dark:via-[#E9D5FF] dark:to-[#10B981] bg-clip-text text-transparent">
              {APP_NAME}
            </h1>
            {roomCode && (
              <button
                type="button"
                onClick={handleCopyInvite}
                className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-[#7C3AED] dark:hover:text-[#C084FC] transition-colors"
                title="Copiar link de convite"
              >
                <span>Sala {roomCode}</span>
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => returnToHubLobby(roomCode || '', isHost)}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200/80 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 transition-colors"
            title="Voltar ao Heid Gameboard Hub"
          >
            <Home className="w-4 h-4" />
            <span className="hidden sm:inline">Hub</span>
          </button>
          {showDeckButton && onOpenDeckManager && (
            <button
              type="button"
              onClick={onOpenDeckManager}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-bold bg-[#E9D5FF]/60 hover:bg-[#E9D5FF] dark:bg-[#C084FC]/15 dark:hover:bg-[#C084FC]/25 text-[#6D28D9] dark:text-[#E9D5FF] transition-colors"
              title="Gerenciador de Baralhos"
            >
              <Layers className="w-4 h-4" />
              <span className="hidden sm:inline">Baralhos</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleMute}
            className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 transition-colors"
            title={muted ? 'Ativar sons' : 'Silenciar sons'}
            aria-label={muted ? 'Ativar sons' : 'Silenciar sons'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 transition-colors"
            title={isDark ? 'Modo Claro' : 'Modo Escuro'}
            aria-label="Alternar tema"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-[#6D28D9]" />}
          </button>

          {roomCode && onLeaveRoom && (
            <button
              type="button"
              onClick={onLeaveRoom}
              className="p-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 transition-colors"
              title="Sair da sala"
              aria-label="Sair da sala"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
