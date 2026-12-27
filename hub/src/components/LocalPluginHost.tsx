import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  FolderOpen,
  Loader2,
  Moon,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  isSfxMuted,
  QuickRulesModal,
  toggleSfxMuted,
  type HubGamePlugin,
  type ThemeMode,
} from '@hub/game-sdk';
import { loadEmbeddedPlugin } from '../registry/pluginRegistry';
import HubDeckManagerModal from './HubDeckManagerModal';

interface LocalPluginHostProps {
  gameId: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onExit: () => void;
}

export default function LocalPluginHost({
  gameId,
  theme,
  onToggleTheme,
  onExit,
}: LocalPluginHostProps) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [plugin, setPlugin] = useState<HubGamePlugin<any, any, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [muted, setMuted] = useState(isSfxMuted);
  const [showRules, setShowRules] = useState(false);
  const [showDecks, setShowDecks] = useState(false);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError('');
    loadEmbeddedPlugin(gameId)
      .then((loaded) => {
        if (!mounted) return;
        if (!loaded || !loaded.renderLocal) {
          setError(`Modo Local indisponível para "${gameId}".`);
        } else {
          setPlugin(loaded);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err?.message || 'Erro ao carregar modo local.');
        setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [gameId]);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-[#7C3AED]" />
        <p className="text-sm font-bold">Abrindo Modo Local Offline...</p>
      </div>
    );
  }

  if (error || !plugin || !plugin.renderLocal) {
    return (
      <div className="max-w-lg mx-auto surface-card p-6 text-center space-y-4">
        <p className="text-sm font-bold text-rose-500">{error || 'Modo Local indisponível.'}</p>
        <button type="button" onClick={onExit} className="btn-primary text-sm">
          <ArrowLeft className="w-4 h-4" /> Voltar ao Hub
        </button>
      </div>
    );
  }

  const LocalComp = plugin.renderLocal;

  return (
    <div className="space-y-4">
      {showRules && (
        <QuickRulesModal
          title={plugin.manifest.name}
          rules={plugin.manifest.quickRules}
          onClose={() => setShowRules(false)}
        />
      )}
      {showDecks && (
        <HubDeckManagerModal
          initialGameId={gameId}
          onClose={() => setShowDecks(false)}
        />
      )}

      <div className="surface-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={onExit} className="btn-ghost text-xs py-1.5 px-3">
            <ArrowLeft className="w-3.5 h-3.5" /> Hub
          </button>
          <span className="font-display font-bold text-base">{plugin.manifest.name}</span>
          <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            Offline
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {plugin.deckConfig && (
            <button
              type="button"
              onClick={() => setShowDecks(true)}
              className="btn-lilac text-xs py-1.5 px-3"
            >
              <FolderOpen className="w-3.5 h-3.5" /> Baralhos
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="btn-ghost text-xs py-1.5 px-3"
          >
            <BookOpen className="w-3.5 h-3.5" /> Regras
          </button>
          <button
            type="button"
            onClick={() => setMuted(toggleSfxMuted())}
            className="p-2 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300"
            aria-label="Alternar som"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2 rounded-xl bg-slate-100 dark:bg-white/5"
            aria-label="Alternar tema"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-[#6D28D9]" />
            )}
          </button>
        </div>
      </div>

      <LocalComp onExit={onExit} />
    </div>
  );
}
