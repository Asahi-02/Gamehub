import React, { useEffect, useState } from 'react';
import {
  Moon,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Vibrate,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  getSavedPreferences,
  savePreferences,
  subscribePreferences,
  triggerHaptic,
  type HubPreferences,
} from '../preferences';
import { playSfx } from '../audio/sfx';
import type { ThemeMode } from '../types';

export interface PreferencesModalProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onClose: () => void;
}

export const PreferencesModal: React.FC<PreferencesModalProps> = ({
  theme,
  onToggleTheme,
  onClose,
}) => {
  const [prefs, setPrefs] = useState<HubPreferences>(getSavedPreferences);

  useEffect(() => {
    return subscribePreferences(setPrefs);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const update = (partial: Partial<HubPreferences>) => {
    setPrefs(savePreferences(partial));
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Preferências e Áudio"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-white dark:bg-[#14141C] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden"
      >
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-[#7C3AED] dark:text-[#C084FC]" />
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Preferências e Áudio
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Theme */}
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10">
            <div className="flex items-center gap-2.5">
              {theme === 'dark' ? (
                <Moon className="w-4 h-4 text-[#C084FC]" />
              ) : (
                <Sun className="w-4 h-4 text-amber-500" />
              )}
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">Tema Visual</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {theme === 'dark' ? 'Modo Escuro ativo' : 'Modo Claro ativo'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="px-3.5 py-2 rounded-xl bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300/70 dark:hover:bg-white/20 text-xs font-extrabold text-slate-800 dark:text-white transition-colors"
            >
              Alternar
            </button>
          </div>

          {/* SFX Volume & Mute */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {prefs.sfxMuted ? (
                  <VolumeX className="w-4 h-4 text-rose-500" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-500" />
                )}
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Efeitos Sonoros (SFX)
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {prefs.sfxMuted ? 'Silenciado' : `Volume: ${Math.round(prefs.sfxVolume * 100)}%`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => update({ sfxMuted: !prefs.sfxMuted })}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-colors ${
                  prefs.sfxMuted
                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {prefs.sfxMuted ? 'Ativar' : 'Silenciar'}
              </button>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(prefs.sfxVolume * 100)}
                onChange={(e) => {
                  const vol = Number(e.target.value) / 100;
                  update({ sfxVolume: vol, sfxMuted: vol === 0 ? true : false });
                }}
                aria-label="Volume dos efeitos sonoros"
                className="flex-1 accent-[#7C3AED]"
              />
              <button
                type="button"
                onClick={() => playSfx('correct')}
                className="px-3 py-1.5 rounded-xl bg-[#E9D5FF] dark:bg-[#C084FC]/20 text-[#5B21B6] dark:text-[#E9D5FF] text-xs font-extrabold shrink-0"
              >
                Testar
              </button>
            </div>
          </div>

          {/* Haptics */}
          <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 cursor-pointer">
            <div className="flex items-center gap-2.5">
              <Vibrate className="w-4 h-4 text-[#7C3AED] dark:text-[#C084FC]" />
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Vibração no Celular
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Feedback tátil em acertos e na sua vez
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.hapticsEnabled}
              onChange={(e) => {
                const enabled = e.target.checked;
                update({ hapticsEnabled: enabled });
                if (enabled) triggerHaptic(15);
              }}
              className="w-5 h-5 accent-[#7C3AED] rounded"
            />
          </label>

          {/* Reduced Motion */}
          <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 cursor-pointer">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-emerald-500" />
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Reduzir Animações
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Transições instantâneas para maior conforto
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.reducedMotion}
              onChange={(e) => update({ reducedMotion: e.target.checked })}
              className="w-5 h-5 accent-[#7C3AED] rounded"
            />
          </label>
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-white/10 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white font-bold text-sm"
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
};
