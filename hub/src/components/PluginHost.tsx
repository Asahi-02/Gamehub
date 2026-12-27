import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Eye,
  Loader2,
  Pause,
  Play,
} from 'lucide-react';
import {
  dispatchEmbeddedAction,
  getDefaultHouseRules,
  hasEmbeddedGameState,
  initEmbeddedGameState,
  QuickRulesModal,
  ReactionBar,
  returnEmbeddedRoomToLobby,
  useEmbeddedGameState,
  useServerTimeOffset,
  type HubGamePlugin,
  type HubRoom,
} from '@hub/game-sdk';
import { loadEmbeddedPlugin } from '../registry/pluginRegistry';
import { sendHubReaction } from '../services/hubRoomService';

interface PluginHostProps {
  roomCode: string;
  room: HubRoom;
  gameId: string;
  uid: string;
  isHost: boolean;
}

export default function PluginHost({ roomCode, room, gameId, uid, isHost }: PluginHostProps) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [plugin, setPlugin] = useState<HubGamePlugin<any, any, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showRules, setShowRules] = useState(false);
  const serverOffset = useServerTimeOffset();

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError('');

    loadEmbeddedPlugin(gameId)
      .then((loaded) => {
        if (!mounted) return;
        if (!loaded) {
          setError(`Plugin "${gameId}" não encontrado no registro do Hub.`);
        } else {
          setPlugin(loaded);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err?.message || 'Falha ao carregar o jogo.');
        setLoading(false);
      });

    return () => {
      mounted = false;
      plugin?.cleanup?.(roomCode);
    };
  }, [gameId, roomCode]);

  const { publicState, privateState, stateLoaded } = useEmbeddedGameState(
    roomCode,
    room,
    uid,
    isHost,
    plugin,
    serverOffset
  );

  const initStartedKeyRef = useRef<string | null>(null);

  const houseRules = {
    ...(plugin ? getDefaultHouseRules(plugin.houseRulesSchema) : {}),
    ...(room.houseRules?.[gameId] || {}),
  };

  // Host initializes state ONLY after initial snapshot resolved AND verified absent via get()
  // Prevents F5 reload or Host migration from wiping an active match.
  useEffect(() => {
    if (!isHost || !plugin || !stateLoaded || publicState !== null) return;
    const initKey = `${roomCode}:${room.activeGame?.launchId || gameId}`;
    if (initStartedKeyRef.current === initKey) return;
    initStartedKeyRef.current = initKey;

    let cancelled = false;
    hasEmbeddedGameState(roomCode)
      .then((exists) => {
        if (cancelled || exists) return undefined;
        const players = Object.values(room.players || {}).filter((p) => p.role !== 'spectator');
        const teams = Object.values(room.teams || {});
        return plugin.init({
          roomCode,
          room,
          players,
          teams,
          houseRules,
          serverOffset,
          setState: (snapshot) => initEmbeddedGameState(roomCode, snapshot),
        });
      })
      .catch((err) => {
        if (cancelled) return;
        initStartedKeyRef.current = null;
        setError(err?.message || 'Erro ao inicializar partida.');
      });

    return () => {
      cancelled = true;
    };
  }, [isHost, plugin, stateLoaded, publicState, roomCode, gameId, room.activeGame?.launchId]);

  const isSpectator = room.players?.[uid]?.role === 'spectator';

  const handleReturnToLobby = async () => {
    if (isHost) {
      await returnEmbeddedRoomToLobby(roomCode, room.players);
    }
  };

  if (loading || (!stateLoaded && !error)) {
    return (
      <div className="min-h-[55vh] flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-[#7C3AED]" />
        <p className="text-sm font-bold">
          {loading ? 'Carregando módulo do jogo...' : 'Sincronizando partida...'}
        </p>
      </div>
    );
  }

  if (error || !plugin) {
    return (
      <div className="max-w-lg mx-auto surface-card p-6 text-center space-y-4">
        <p className="text-sm font-bold text-rose-500">{error || 'Jogo indisponível.'}</p>
        {isHost && (
          <button type="button" onClick={handleReturnToLobby} className="btn-primary text-sm">
            <ArrowLeft className="w-4 h-4" /> Voltar ao Lobby da Sala
          </button>
        )}
      </div>
    );
  }

  const GameComponent = plugin.render;
  const pubObj = (publicState || {}) as {
    turnEndsAt?: number | null;
    pausedRemainingMs?: number | null;
  };
  const hasActiveTimer = Boolean(
    pubObj.turnEndsAt || typeof pubObj.pausedRemainingMs === 'number'
  );
  const isPaused = typeof pubObj.pausedRemainingMs === 'number';

  return (
    <div className="space-y-4">
      {showRules && (
        <QuickRulesModal
          title={plugin.manifest.name}
          rules={plugin.manifest.quickRules}
          onClose={() => setShowRules(false)}
        />
      )}

      {/* Persistent In-Hub Bar */}
      <div className="surface-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="font-display font-bold text-base">{plugin.manifest.name}</span>
          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10">
            Sala {roomCode}
          </span>
          {isSpectator && (
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#E9D5FF] dark:bg-[#6D28D9]/30 text-[#6D28D9] dark:text-[#E9D5FF]">
              <Eye className="w-3 h-3" /> Espectador
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {isHost && hasActiveTimer && (
            <button
              type="button"
              onClick={() => dispatchEmbeddedAction(roomCode, uid, 'TOGGLE_PAUSE', {})}
              className="btn-ghost text-xs py-1.5 px-3"
              title={isPaused ? 'Retomar cronômetro' : 'Pausar cronômetro'}
            >
              {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isPaused ? 'Retomar' : 'Pausar'}</span>
            </button>
          )}
          <ReactionBar
            compact
            onSend={(emoji) =>
              sendHubReaction(
                roomCode,
                uid,
                room.players?.[uid]?.name || 'Jogador',
                emoji
              )
            }
          />
          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="btn-ghost text-xs py-1.5 px-3"
          >
            <BookOpen className="w-3.5 h-3.5" /> Regras
          </button>
          {isHost && (
            <button
              type="button"
              onClick={handleReturnToLobby}
              className="btn-lilac text-xs py-1.5 px-3"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Voltar ao Lobby
            </button>
          )}
        </div>
      </div>

      {/* Rendered Plugin */}
      <GameComponent
        roomCode={roomCode}
        room={room}
        uid={uid}
        isHost={isHost}
        isSpectator={isSpectator}
        publicState={publicState}
        privateState={privateState}
        houseRules={houseRules}
        serverOffset={serverOffset}
        dispatchAction={(type, payload) =>
          dispatchEmbeddedAction(roomCode, uid, type, payload)
        }
        returnToLobby={handleReturnToLobby}
      />
    </div>
  );
}
