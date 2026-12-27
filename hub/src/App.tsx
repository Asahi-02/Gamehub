import React, { useEffect, useState, useRef } from 'react';
import {
  Gamepad2,
  Sun,
  Moon,
  Trophy,
  Plus,
  LogIn,
  Copy,
  Check,
  Play,
  Users,
  Clock,
  Crown,
  LogOut,
  ExternalLink,
  AlertTriangle,
  Sparkles,
  Medal,
  Eye,
  Shuffle,
  CheckCircle2,
  Smartphone,
  FolderOpen,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  applyTheme,
  clearReconnectSession,
  ensureAnonymousAuth,
  getDefaultHouseRules,
  getGameLaunchUrl,
  getReconnectSession,
  getSavedProfile,
  getSavedTheme,
  HouseRulesForm,
  HUB_AVATAR_COLORS,
  HUB_AVATAR_ICONS,
  HUB_GAMES_CATALOG,
  isFirebaseConfigured,
  isSfxMuted,
  loadCustomDeckPacks,
  saveProfile,
  saveReconnectSession,
  subscribeHubRoom,
  toggleSavedTheme,
  toggleSfxMuted,
  type GameCategory,
  type GameResultPayload,
  type HubRankingEntry,
  type HubRoom,
  type PlayerProfile,
  type ThemeMode,
} from '@hub/game-sdk';
import {
  attachHubPresence,
  createHubRoom,
  joinHubRoom,
  launchHubGame,
  leaveHubRoom,
  maybeMigrateHubHost,
  moveHubPlayerToTeam,
  selectHubGame,
  shuffleHubRoomTeams,
  subscribeHubRankings,
  toggleHubPlayerReady,
  toggleHubSpectatorRole,
  updateHubHouseRules,
} from './services/hubRoomService';
import { getEmbeddedPluginEntry } from './registry/pluginRegistry';
import PluginHost from './components/PluginHost';
import LocalPluginHost from './components/LocalPluginHost';
import HubDeckManagerModal from './components/HubDeckManagerModal';

function getInitialHubRoomParam(): string {
  const params = new URLSearchParams(window.location.search);
  return (params.get('hubRoom') || '').trim().toUpperCase();
}

function getInitialLocalGameParam(): string {
  const params = new URLSearchParams(window.location.search);
  const localParam = (params.get('local') || '').trim().toLowerCase();
  if (localParam && getEmbeddedPluginEntry(localParam)) return localParam;
  const match = window.location.pathname.match(/^\/games\/([^/]+)/);
  if (match && getEmbeddedPluginEntry(match[1])) return match[1];
  return '';
}

const CATEGORY_TABS: { id: 'all' | GameCategory; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'party', label: 'Party' },
  { id: 'deduction', label: 'Dedução' },
  { id: 'cards', label: 'Cartas' },
  { id: 'dice', label: 'Dados' },
  { id: 'board', label: 'Tabuleiro' },
];

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getSavedTheme);
  const [tab, setTab] = useState<'hub' | 'ranking'>('hub');
  const [categoryFilter, setCategoryFilter] = useState<'all' | GameCategory>('all');
  const [uid, setUid] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [profile, setProfile] = useState<PlayerProfile>(getSavedProfile);
  const [joinCode, setJoinCode] = useState(getInitialHubRoomParam);
  const [activeRoomCode, setActiveRoomCode] = useState('');
  const [room, setRoom] = useState<HubRoom | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const [leaderboard, setLeaderboard] = useState<HubRankingEntry[]>([]);
  const [recentMatches, setRecentMatches] = useState<GameResultPayload[]>([]);
  const [localGameId, setLocalGameId] = useState<string>(getInitialLocalGameParam);
  const [deckModalGameId, setDeckModalGameId] = useState<string | null>(null);
  const [decksVersion, setDecksVersion] = useState(0);
  const [muted, setMuted] = useState(isSfxMuted);
  const lastLaunchIdRef = useRef<string | null>(null);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      return;
    }
    ensureAnonymousAuth()
      .then((u) => {
        setUid(u.uid);
        setAuthReady(true);
      })
      .catch((err) => {
        setError(err.message || 'Erro de autenticação Firebase.');
        setAuthReady(true);
      });
  }, []);

  useEffect(() => {
    if (!uid) return undefined;
    return subscribeHubRankings(({ leaderboard: lb, recentMatches: rm }) => {
      setLeaderboard(lb);
      setRecentMatches(rm);
    });
  }, [uid]);

  // Auto-reconnect via URL param (?hubRoom=CODE) or saved sessionStorage/localStorage session
  useEffect(() => {
    if (!uid || !profile.name.trim() || activeRoomCode) return;
    const paramCode = getInitialHubRoomParam();
    const savedSession = getReconnectSession();
    const targetCode = paramCode || savedSession?.roomCode || '';
    if (!targetCode) return;

    joinHubRoom(targetCode, uid, profile)
      .then((code) => {
        setActiveRoomCode(code);
        saveReconnectSession({ roomCode: code });
        window.history.replaceState({}, '', `/?hubRoom=${code}`);
      })
      .catch(() => {
        if (!paramCode) clearReconnectSession();
      });
  }, [uid]);

  // Subscribe active Hub room
  useEffect(() => {
    if (!activeRoomCode || !uid) {
      setRoom(null);
      return undefined;
    }
    const unsubRoom = subscribeHubRoom(activeRoomCode, (r) => {
      setRoom(r);
      maybeMigrateHubHost(r, uid);
    });
    const unsubPresence = attachHubPresence(activeRoomCode, uid);
    return () => {
      unsubRoom();
      unsubPresence();
    };
  }, [activeRoomCode, uid]);

  // Redirect standalone games when launched by Host (embedded games render in-place!)
  useEffect(() => {
    const activeGame = room?.activeGame;
    if (!activeGame?.launchId || !activeRoomCode) return;
    if (activeGame.runtime === 'embedded' || getEmbeddedPluginEntry(activeGame.gameId)) return;
    if (lastLaunchIdRef.current === activeGame.launchId) return;
    if (Date.now() - activeGame.launchedAt > 20000) return;

    lastLaunchIdRef.current = activeGame.launchId;
    window.location.href = getGameLaunchUrl(activeGame.gameId, activeRoomCode);
  }, [room?.activeGame, activeRoomCode]);

  const handleToggleTheme = () => {
    const next = toggleSavedTheme();
    setTheme(next);
  };

  const handleCreateRoom = async (initialGameId?: string) => {
    setError('');
    if (!profile.name.trim()) {
      setError('Digite seu apelido antes de criar uma sala.');
      return;
    }
    if (!uid) return;
    setLoading(true);
    try {
      const saved = saveProfile(profile);
      setProfile(saved);
      const code = await createHubRoom(uid, saved, initialGameId || 'wavelength');
      setActiveRoomCode(code);
      saveReconnectSession({ roomCode: code });
      window.history.replaceState({}, '', `/?hubRoom=${code}`);
    } catch (err: unknown) {
      setError((err as Error).message || 'Erro ao criar sala do Hub.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!profile.name.trim()) {
      setError('Digite seu apelido antes de entrar na sala.');
      return;
    }
    if (!uid) return;
    setLoading(true);
    try {
      const saved = saveProfile(profile);
      setProfile(saved);
      const code = await joinHubRoom(joinCode, uid, saved);
      setActiveRoomCode(code);
      saveReconnectSession({ roomCode: code });
      window.history.replaceState({}, '', `/?hubRoom=${code}`);
    } catch (err: unknown) {
      setError((err as Error).message || 'Erro ao entrar na sala.');
    } finally {
      setLoading(false);
    }
  };

  const handleLeaveRoom = async () => {
    if (activeRoomCode && uid && room) {
      await leaveHubRoom(activeRoomCode, uid, room.meta.hostId === uid, room.players);
    }
    clearReconnectSession();
    setActiveRoomCode('');
    setRoom(null);
    window.history.replaceState({}, '', '/');
  };

  const handleCopyInvite = async () => {
    if (!activeRoomCode) return;
    const url = `${window.location.origin}/?hubRoom=${activeRoomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const isHost = Boolean(uid && room?.meta?.hostId === uid);
  const myRoomPlayer = uid && room?.players ? room.players[uid] : null;
  const roomPlayers = Object.values(room?.players || {}).sort(
    (a, b) => (a.joinedAt || 0) - (b.joinedAt || 0)
  );
  const activePlayersOnly = roomPlayers.filter((p) => p.role !== 'spectator');
  const readyCount = activePlayersOnly.filter((p) => p.ready).length;
  const selectedGame =
    HUB_GAMES_CATALOG.find((g) => g.id === (room?.selectedGameId || 'say-my-name')) ||
    HUB_GAMES_CATALOG[0];
  const selectedEmbeddedEntry = getEmbeddedPluginEntry(selectedGame.id);
  const currentHouseRules = selectedEmbeddedEntry
    ? {
        ...getDefaultHouseRules(selectedEmbeddedEntry.houseRulesSchema),
        ...(room?.houseRules?.[selectedGame.id] || {}),
      }
    : {};

  const isEmbeddedActive = Boolean(
    room?.meta?.status === 'IN_GAME' &&
      room.activeGame?.gameId &&
      getEmbeddedPluginEntry(room.activeGame.gameId)
  );

  const filteredCatalog =
    categoryFilter === 'all'
      ? HUB_GAMES_CATALOG
      : HUB_GAMES_CATALOG.filter((g) => g.category === categoryFilter);

  return (
    <div className="min-h-dvh flex flex-col">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#09090B]/85 backdrop-blur-lg">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#6D28D9] via-[#7C3AED] to-[#10B981] flex items-center justify-center shadow-md">
              <Gamepad2 className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg sm:text-xl bg-gradient-to-r from-[#6D28D9] via-[#9333EA] to-[#10B981] dark:from-[#C084FC] dark:via-[#E9D5FF] dark:to-[#10B981] bg-clip-text text-transparent">
                Heid Gameboard
              </h1>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 leading-none">
                Hub Multiplayer de Jogos de Mesa
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('hub')}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors ${
                tab === 'hub'
                  ? 'bg-[#7C3AED] text-white'
                  : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
              }`}
            >
              Catálogo & Sala
            </button>
            <button
              type="button"
              onClick={() => setTab('ranking')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors ${
                tab === 'ranking'
                  ? 'bg-emerald-500 text-white'
                  : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Trophy className="w-4 h-4" />
              <span className="hidden sm:inline">Ranking</span>
            </button>

            <button
              type="button"
              onClick={() => setDeckModalGameId(selectedEmbeddedEntry?.id || 'wavelength')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-bold bg-[#E9D5FF]/70 hover:bg-[#DDD6FE] dark:bg-[#C084FC]/15 dark:hover:bg-[#C084FC]/25 text-[#5B21B6] dark:text-[#E9D5FF] transition-colors"
              title="Gerenciar Baralhos JSON"
            >
              <FolderOpen className="w-4 h-4" />
              <span className="hidden sm:inline">Baralhos</span>
            </button>

            <button
              type="button"
              onClick={() => setMuted(toggleSfxMuted())}
              className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/5 dark:hover:bg-white/10"
              aria-label="Alternar som"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-slate-500" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-500" />
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/5 dark:hover:bg-white/10"
              aria-label="Alternar tema"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-[#6D28D9]" />
              )}
            </button>

            {activeRoomCode && (
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-500"
                title="Sair da sala do Hub"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 sm:py-8 space-y-6">
        {!isFirebaseConfigured && (
          <div className="rounded-2xl border-2 border-amber-400/60 bg-amber-50 dark:bg-amber-500/10 p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <p className="text-sm text-amber-900 dark:text-amber-200">
              Configure o arquivo <code>.env</code> na raiz do monorepo com suas chaves do Firebase para usar salas multiplayer.
            </p>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {deckModalGameId !== null && (
          <HubDeckManagerModal
            initialGameId={deckModalGameId}
            onClose={() => setDeckModalGameId(null)}
            onDecksChanged={() => setDecksVersion((v) => v + 1)}
          />
        )}

        {localGameId ? (
          <LocalPluginHost
            gameId={localGameId}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onExit={() => {
              setLocalGameId('');
              window.history.replaceState({}, '', '/');
            }}
          />
        ) : tab === 'ranking' ? (
          /* ==================== RANKING GERAL ==================== */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 surface-card p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Trophy className="w-6 h-6 text-amber-500" />
                <h2 className="font-display font-bold text-2xl">Ranking Geral do Hub</h2>
              </div>
              {leaderboard.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  Nenhuma partida finalizada ainda. Jogue no Hub para aparecer no ranking!
                </p>
              ) : (
                <div className="space-y-2.5">
                  {leaderboard.map((entry, idx) => (
                    <div
                      key={entry.uid}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 text-center font-extrabold text-sm">
                          {idx < 3 ? (
                            <Medal
                              className={`w-5 h-5 mx-auto ${
                                idx === 0
                                  ? 'text-amber-500'
                                  : idx === 1
                                  ? 'text-slate-400'
                                  : 'text-amber-700'
                              }`}
                            />
                          ) : (
                            `${idx + 1}º`
                          )}
                        </span>
                        <div
                          className="w-10 h-10 rounded-2xl flex items-center justify-center text-xl shrink-0"
                          style={{
                            backgroundColor: `${entry.avatarColor}33`,
                            border: `2px solid ${entry.avatarColor}`,
                          }}
                        >
                          {entry.avatarIcon}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-sm truncate">{entry.name}</p>
                          <p className="text-xs text-slate-500">
                            {entry.gamesPlayed} partida{entry.gamesPlayed === 1 ? '' : 's'} • {entry.totalPoints} pts
                          </p>
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-extrabold text-sm shrink-0">
                        {entry.wins} vitória{entry.wins === 1 ? '' : 's'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 surface-card p-5 sm:p-6 space-y-4">
              <h3 className="font-display font-bold text-xl">Partidas Recentes</h3>
              {recentMatches.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  O histórico de partidas aparecerá aqui automaticamente.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
                  {recentMatches.map((m) => (
                    <div
                      key={m.matchId}
                      className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold uppercase text-[#7C3AED] dark:text-[#C084FC]">
                          {m.gameName}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Sala {m.roomCode}
                        </span>
                      </div>
                      <p className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                        🏆 {m.winnerLabel}
                      </p>
                      <p className="text-xs text-slate-500">
                        {m.players?.length || 0} jogadores
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : activeRoomCode && room && isEmbeddedActive ? (
          /* ==================== EMBEDDED PLUGIN HOST (ZERO RELOAD) ==================== */
          <PluginHost
            roomCode={activeRoomCode}
            room={room}
            gameId={room.activeGame!.gameId}
            uid={uid!}
            isHost={isHost}
          />
        ) : activeRoomCode && room ? (
          /* ==================== PERSISTENT HUB SHARED LOBBY ==================== */
          <div className="space-y-5">
            <div className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#E9D5FF] dark:bg-[#6D28D9]/30 text-[#6D28D9] dark:text-[#E9D5FF]">
                  Lobby Persistente do Hub
                </span>
                <div className="flex items-center gap-3 mt-1">
                  <h2 className="font-display font-bold text-3xl tracking-[0.18em]">
                    {activeRoomCode}
                  </h2>
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    {readyCount}/{activePlayersOnly.length} prontos
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={handleCopyInvite} className="btn-lilac text-sm">
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Link Copiado!' : 'Copiar Link'}
                </button>
                {myRoomPlayer && myRoomPlayer.role !== 'spectator' && (
                  <button
                    type="button"
                    onClick={() =>
                      toggleHubPlayerReady(activeRoomCode, uid!, !myRoomPlayer.ready)
                    }
                    className={myRoomPlayer.ready ? 'btn-ghost text-sm text-emerald-600' : 'btn-primary text-sm'}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {myRoomPlayer.ready ? 'Pronto!' : 'Estou Pronto'}
                  </button>
                )}
                {isHost && (
                  <button
                    type="button"
                    onClick={() =>
                      launchHubGame(
                        activeRoomCode,
                        selectedGame.id,
                        selectedEmbeddedEntry ? 'embedded' : 'standalone'
                      )
                    }
                    className="btn-emerald text-sm px-6"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Iniciar {selectedGame.name}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Game Selector + Dynamic House Rules */}
              <div className="lg:col-span-7 space-y-5">
                <div className="surface-card p-5 space-y-4">
                  <h3 className="font-display font-bold text-lg">
                    Escolha o Jogo {!isHost && <span className="text-xs text-slate-400 font-normal">(Host seleciona)</span>}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {HUB_GAMES_CATALOG.map((g) => {
                      const selected = selectedGame.id === g.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          disabled={!isHost}
                          onClick={() => selectHubGame(activeRoomCode, g.id)}
                          className={`text-left rounded-3xl p-4 border-2 transition-all space-y-2.5 ${
                            selected
                              ? 'border-emerald-500 bg-emerald-500/10 shadow-lg'
                              : 'border-slate-200 dark:border-white/10 hover:border-[#7C3AED]/50'
                          } disabled:cursor-default`}
                        >
                          <div className={`h-2 w-full rounded-full bg-gradient-to-r ${g.accentGradient}`} />
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="font-display font-bold text-lg">{g.name}</h4>
                            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC]">
                              {g.badgeText}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{g.description}</p>
                          <div className="flex items-center gap-3 text-[11px] font-bold text-slate-500 pt-1">
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3.5 h-3.5" /> {g.minPlayers}–{g.maxPlayers}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" /> {g.avgDuration}
                            </span>
                            {g.supportsLocalMode && (
                              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                <Smartphone className="w-3 h-3" /> Local
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Dynamic House Rules + Deck Manager Bar for Embedded Plugins */}
                {selectedEmbeddedEntry && (
                  <div className="surface-card p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#E9D5FF]/40 dark:bg-[#6D28D9]/20 border border-[#C084FC]/40 px-4 py-2.5">
                      <div className="text-xs">
                        <p className="font-extrabold text-[#5B21B6] dark:text-[#E9D5FF]">
                          Baralhos JSON — {selectedGame.name}
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          Padrão PT-BR +{' '}
                          <strong data-decks-v={decksVersion}>
                            {loadCustomDeckPacks(selectedGame.id).length} customizado(s)
                          </strong>{' '}
                          neste navegador
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDeckModalGameId(selectedGame.id)}
                        className="btn-lilac text-xs py-1.5 px-3"
                      >
                        <FolderOpen className="w-3.5 h-3.5" /> Gerenciar Baralhos
                      </button>
                    </div>
                    <HouseRulesForm
                      schema={selectedEmbeddedEntry.houseRulesSchema}
                      values={currentHouseRules}
                      disabled={!isHost}
                      onChange={(next) =>
                        updateHubHouseRules(activeRoomCode, selectedGame.id, next)
                      }
                    />
                  </div>
                )}

                {/* Team Management when selected game supports teams */}
                {selectedGame.supportsTeams && room.teams && (
                  <div className="surface-card p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-bold text-base">Times da Sala</h3>
                      {isHost && (
                        <button
                          type="button"
                          onClick={() =>
                            shuffleHubRoomTeams(activeRoomCode, room.teams!, room.players)
                          }
                          className="btn-lilac text-xs py-1.5 px-3"
                        >
                          <Shuffle className="w-3.5 h-3.5" /> Sortear Times
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {Object.values(room.teams).map((team) => {
                        const members = activePlayersOnly.filter((p) => p.teamId === team.id);
                        const isMine = myRoomPlayer?.teamId === team.id;
                        return (
                          <div
                            key={team.id}
                            className="rounded-2xl border-2 p-3 space-y-2 bg-slate-50/70 dark:bg-white/[0.03]"
                            style={{ borderColor: `${team.color}66` }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-display font-bold text-sm flex items-center gap-1.5">
                                <span
                                  className="w-3 h-3 rounded-full"
                                  style={{ backgroundColor: team.color }}
                                />
                                {team.name}
                              </span>
                              {!isMine && myRoomPlayer?.role !== 'spectator' && (
                                <button
                                  type="button"
                                  onClick={() => moveHubPlayerToTeam(activeRoomCode, uid!, team.id)}
                                  className="text-[11px] font-bold text-[#7C3AED] dark:text-[#C084FC] hover:underline"
                                >
                                  Entrar
                                </button>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {members.map((m) => (
                                <span
                                  key={m.id}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-[#14141C] border border-slate-200 dark:border-white/10 text-xs font-bold"
                                >
                                  {m.avatarIcon} {m.name}
                                </span>
                              ))}
                              {members.length === 0 && (
                                <span className="text-[11px] text-slate-400 italic">Vazio</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Players in Hub Lobby */}
              <div className="lg:col-span-5 surface-card p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-lg">
                    Na Sala ({roomPlayers.length})
                  </h3>
                  {myRoomPlayer && (
                    <button
                      type="button"
                      onClick={() =>
                        toggleHubSpectatorRole(
                          activeRoomCode,
                          uid!,
                          myRoomPlayer.role === 'spectator' ? 'player' : 'spectator'
                        )
                      }
                      className="btn-ghost text-xs py-1.5 px-2.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {myRoomPlayer.role === 'spectator' ? 'Virar Jogador' : 'Espectador'}
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {roomPlayers.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0"
                          style={{
                            backgroundColor: `${p.avatarColor}33`,
                            border: `2px solid ${p.avatarColor}`,
                          }}
                        >
                          {p.avatarIcon}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-sm truncate flex items-center gap-1.5">
                            {p.name}
                            {p.id === uid && <span className="text-xs text-[#7C3AED]">(você)</span>}
                            {p.id === room.meta.hostId && (
                              <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            )}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-500">
                            {p.role === 'spectator'
                              ? '👀 Espectador'
                              : p.ready
                              ? '✅ Pronto'
                              : '⏳ Aguardando'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          p.online ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                    </div>
                  ))}
                </div>
                {!isHost && (
                  <p className="text-xs text-center font-semibold text-slate-500 pt-2">
                    Aguardando o anfitrião iniciar <strong>{selectedGame.name}</strong>...
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* ==================== HUB HOME: PROFILE + CATALOG + LOBBY ENTRY ==================== */
          <div className="space-y-7">
            <div className="text-center space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#E9D5FF]/70 dark:bg-[#6D28D9]/25 text-[#6D28D9] dark:text-[#E9D5FF] text-xs font-extrabold uppercase">
                <Sparkles className="w-3.5 h-3.5" />
                Um único lobby, vários jogos em call
              </div>
              <h2 className="font-display font-bold text-4xl sm:text-5xl">
                Heid{' '}
                <span className="bg-gradient-to-r from-[#6D28D9] via-[#A855F7] to-[#10B981] bg-clip-text text-transparent">
                  Gameboard
                </span>
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
                Reúna a galera em uma sala do Hub e troque de jogo sem precisar recriar links, ou abra qualquer jogo diretamente (com Modo Local offline!).
              </p>
            </div>

            {/* Profile + Hub Room Actions */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-7 surface-card p-5 space-y-4">
                <div className="flex items-center gap-4">
                  <div
                    className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl shrink-0"
                    style={{
                      backgroundColor: `${profile.avatarColor}33`,
                      border: `2px solid ${profile.avatarColor}`,
                    }}
                  >
                    {profile.avatarIcon}
                  </div>
                  <div className="flex-1">
                    <label className="block text-xs font-extrabold uppercase text-slate-500 mb-1">
                      Seu Apelido no Hub
                    </label>
                    <input
                      type="text"
                      maxLength={20}
                      value={profile.name}
                      onChange={(e) => {
                        const next = { ...profile, name: e.target.value };
                        setProfile(next);
                        saveProfile(next);
                      }}
                      placeholder="Ex.: Pedro, Ana..."
                      className="input-field font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-8 gap-1.5">
                  {HUB_AVATAR_ICONS.map((icon) => (
                    <button
                      key={icon}
                      type="button"
                      onClick={() => {
                        const next = { ...profile, avatarIcon: icon };
                        setProfile(next);
                        saveProfile(next);
                      }}
                      className={`h-9 rounded-xl text-lg flex items-center justify-center ${
                        profile.avatarIcon === icon
                          ? 'bg-[#7C3AED]/20 ring-2 ring-[#7C3AED]'
                          : 'bg-slate-100 dark:bg-white/5'
                      }`}
                    >
                      {icon}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  {HUB_AVATAR_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => {
                        const next = { ...profile, avatarColor: color };
                        setProfile(next);
                        saveProfile(next);
                      }}
                      className={`w-7 h-7 rounded-full ${
                        profile.avatarColor === color
                          ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#14141C] ring-slate-900 dark:ring-white scale-110'
                          : ''
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>

              <div className="md:col-span-5 flex flex-col gap-4">
                <div className="surface-card p-5 space-y-3">
                  <h3 className="font-display font-bold text-lg">Sala do Hub</h3>
                  <p className="text-xs text-slate-500">
                    Crie uma sala compartilhada para levar todos os amigos juntos para qualquer jogo.
                  </p>
                  <button
                    type="button"
                    disabled={loading || !authReady || !isFirebaseConfigured}
                    onClick={() => handleCreateRoom()}
                    className="btn-primary w-full py-3.5"
                  >
                    <Plus className="w-5 h-5" />
                    {loading ? 'Criando...' : 'Criar Sala do Hub'}
                  </button>
                </div>

                <form onSubmit={handleJoinRoom} className="surface-card p-5 space-y-3">
                  <h3 className="font-display font-bold text-lg">Entrar com Código</h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={6}
                      value={joinCode}
                      onChange={(e) =>
                        setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))
                      }
                      placeholder="EX: KPRTX"
                      className="input-field uppercase tracking-[0.2em] font-extrabold text-center"
                    />
                    <button
                      type="submit"
                      disabled={loading || !authReady || !isFirebaseConfigured}
                      className="btn-emerald px-5 shrink-0"
                    >
                      <LogIn className="w-5 h-5" />
                    </button>
                  </div>
                </form>
              </div>
            </div>

            {/* Game Catalog with Category Filters */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display font-bold text-2xl">Catálogo de Jogos</h3>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORY_TABS.map((ct) => (
                    <button
                      key={ct.id}
                      type="button"
                      onClick={() => setCategoryFilter(ct.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                        categoryFilter === ct.id
                          ? 'bg-[#7C3AED] text-white'
                          : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {ct.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredCatalog.length === 0 ? (
                <div className="surface-card p-8 text-center text-sm text-slate-500">
                  Novos jogos desta categoria chegam nas próximas Sprints!
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {filteredCatalog.map((game) => (
                    <div
                      key={game.id}
                      className="surface-card overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        <div className={`h-2.5 w-full bg-gradient-to-r ${game.accentGradient}`} />
                        <div className="p-5 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="font-display font-bold text-2xl">{game.name}</h4>
                              <p className="text-xs font-bold text-[#7C3AED] dark:text-[#C084FC]">
                                {game.tagline}
                              </p>
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                {game.badgeText}
                              </span>
                              {game.supportsLocalMode && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500">
                                  <Smartphone className="w-3 h-3" /> Modo Local Offline
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="text-sm text-slate-600 dark:text-slate-400">
                            {game.description}
                          </p>
                          <div className="flex items-center gap-4 text-xs font-bold text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-4 h-4" /> {game.minPlayers} a {game.maxPlayers} jogadores
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-4 h-4" /> {game.avgDuration}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="px-5 pb-5">
                        {game.runtime === 'embedded' ? (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={loading || !authReady || !isFirebaseConfigured}
                              onClick={() => handleCreateRoom(game.id)}
                              className="btn-primary py-2.5 px-3 text-xs sm:text-sm"
                            >
                              <Play className="w-4 h-4 fill-current" />
                              Sala Online
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                saveProfile(profile);
                                setLocalGameId(game.id);
                                window.history.replaceState({}, '', `/?local=${game.id}`);
                              }}
                              className="btn-emerald py-2.5 px-3 text-xs sm:text-sm"
                            >
                              <Smartphone className="w-4 h-4" />
                              Local Offline
                            </button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={loading || !authReady || !isFirebaseConfigured}
                              onClick={() => handleCreateRoom(game.id)}
                              className="btn-primary py-2.5 px-3 text-xs sm:text-sm"
                            >
                              <Play className="w-4 h-4 fill-current" />
                              Sala no Hub
                            </button>
                            <a
                              href={getGameLaunchUrl(game.id, '')}
                              onClick={(e) => {
                                saveProfile(profile);
                                e.preventDefault();
                                window.location.href = getGameLaunchUrl(game.id, '').replace(
                                  '?room=&fromHub=1',
                                  ''
                                );
                              }}
                              className="btn-lilac py-2.5 px-3 text-xs sm:text-sm"
                            >
                              <ExternalLink className="w-4 h-4" />
                              Direto / Local
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
