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
  Search,
  Star,
  History,
  SlidersHorizontal,
  BookOpen,
  RotateCcw,
} from 'lucide-react';
import {
  applyPreferences,
  applyTheme,
  clearAllLocalHubSession,
  clearReconnectSession,
  ConnectionStatusBanner,
  ensureAnonymousAuth,
  getDefaultHouseRules,
  getGameLaunchUrl,
  getReconnectSession,
  getSavedPreferences,
  getSavedProfile,
  getSavedTheme,
  hasHandledLaunchId,
  HouseRulesForm,
  HUB_AVATAR_COLORS,
  HUB_AVATAR_ICONS,
  HUB_GAMES_CATALOG,
  isFirebaseConfigured,
  loadCustomDeckPacks,
  markLaunchIdHandled,
  PreferencesModal,
  QuickRulesModal,
  ReactionBar,
  ReactionOverlay,
  saveProfile,
  saveReconnectSession,
  subscribeHubRoom,
  subscribePreferences,
  toggleSavedTheme,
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
  resetHubSessionScores,
  selectHubGame,
  sendHubReaction,
  shuffleHubRoomTeams,
  subscribeHubRankings,
  toggleHubPlayerReady,
  toggleHubSpectatorRole,
  updateHubHouseRules,
  updateHubPlayerProfileInRoom,
} from './services/hubRoomService';
import { getEmbeddedPluginEntry } from './registry/pluginRegistry';
import PluginHost from './components/PluginHost';
import LocalPluginHost from './components/LocalPluginHost';
import HubDeckManagerModal from './components/HubDeckManagerModal';
import QuickProfileModal from './components/QuickProfileModal';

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

const FAVORITES_KEY = 'heid_favorite_games';
const RECENTS_KEY = 'heid_recent_games';

function readStringArray(key: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeStringArray(key: string, items: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

const CATEGORY_TABS: { id: 'all' | 'favorites' | 'recent' | GameCategory; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'favorites', label: '★ Favoritos' },
  { id: 'recent', label: 'Recentes' },
  { id: 'party', label: 'Party' },
  { id: 'deduction', label: 'Dedução' },
  { id: 'cards', label: 'Cartas' },
  { id: 'dice', label: 'Dados' },
  { id: 'board', label: 'Tabuleiro' },
];

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getSavedTheme);
  const [tab, setTab] = useState<'hub' | 'ranking'>('hub');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'favorites' | 'recent' | GameCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => readStringArray(FAVORITES_KEY));
  const [recentIds, setRecentIds] = useState<string[]>(() => readStringArray(RECENTS_KEY));
  const [toastMsg, setToastMsg] = useState<string | null>(null);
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
  const [muted, setMuted] = useState(() => getSavedPreferences().sfxMuted);
  const [showPreferences, setShowPreferences] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showLobbyRules, setShowLobbyRules] = useState(false);
  const returnedFromGameRef = useRef(
    typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('returned') === '1'
  );
  const lastSeenLaunchIdRef = useRef<string | null>(null);

  // Strip ?returned=1 immediately while preserving ?hubRoom=CODE
  useEffect(() => {
    if (!returnedFromGameRef.current || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.delete('returned');
    const qs = url.searchParams.toString();
    window.history.replaceState({}, '', qs ? `${url.pathname}?${qs}` : url.pathname);
  }, []);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    applyPreferences(getSavedPreferences());
    return subscribePreferences((prefs) => setMuted(prefs.sfxMuted));
  }, []);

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

  // Auto-reconnect via URL param (?hubRoom=CODE) or saved session
  // NEVER runs when user explicitly opened Offline Local Mode (?local=<game>)
  useEffect(() => {
    if (!uid || !profile.name.trim() || activeRoomCode || localGameId) return;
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
      .catch((err: unknown) => {
        clearReconnectSession();
        if (paramCode) {
          const msg = (err as Error)?.message || '';
          setError(
            msg.includes('PERMISSION_DENIED')
              ? msg
              : `A sala "${paramCode}" não existe mais ou está inacessível.`
          );
          window.history.replaceState({}, '', '/');
        }
      });
  }, [uid, activeRoomCode, localGameId]);

  // Subscribe active Hub room & handle deleted rooms gracefully
  useEffect(() => {
    if (!activeRoomCode || !uid) {
      setRoom(null);
      return undefined;
    }
    const unsubRoom = subscribeHubRoom(
      activeRoomCode,
      (r) => {
        if (!r) {
          setError(`A sala "${activeRoomCode}" não existe mais.`);
          clearReconnectSession();
          setActiveRoomCode('');
          setRoom(null);
          if (!localGameId) {
            window.history.replaceState({}, '', '/');
          }
          return;
        }
        setRoom(r);
        maybeMigrateHubHost(r, uid);
      },
      (err) => {
        setError(err?.message || 'Erro ao sincronizar a sala do Hub.');
      }
    );
    const unsubPresence = attachHubPresence(activeRoomCode, uid);
    return () => {
      unsubRoom();
      unsubPresence();
    };
  }, [activeRoomCode, uid, localGameId]);

  // Redirect standalone games ONLY on a genuinely new, unhandled launchId
  // Never hijacks users who just returned from a standalone game or opened Offline Local Mode
  useEffect(() => {
    const activeGame = room?.activeGame;
    if (!activeGame?.launchId || !activeRoomCode || localGameId) return;
    if (activeGame.runtime === 'embedded' || getEmbeddedPluginEntry(activeGame.gameId)) return;

    if (returnedFromGameRef.current) {
      markLaunchIdHandled(activeGame.launchId);
      lastSeenLaunchIdRef.current = activeGame.launchId;
      returnedFromGameRef.current = false;
      return;
    }

    if (
      lastSeenLaunchIdRef.current === activeGame.launchId ||
      hasHandledLaunchId(activeGame.launchId)
    ) {
      return;
    }

    if (Date.now() - activeGame.launchedAt > 20000) {
      markLaunchIdHandled(activeGame.launchId);
      lastSeenLaunchIdRef.current = activeGame.launchId;
      return;
    }

    lastSeenLaunchIdRef.current = activeGame.launchId;
    markLaunchIdHandled(activeGame.launchId);
    window.location.href = getGameLaunchUrl(activeGame.gameId, activeRoomCode);
  }, [room?.activeGame, activeRoomCode, localGameId]);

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

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 2200);
  };

  const toggleFavorite = (gameId: string) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(gameId)
        ? prev.filter((id) => id !== gameId)
        : [gameId, ...prev];
      writeStringArray(FAVORITES_KEY, next);
      return next;
    });
  };

  const recordRecentGame = (gameId: string) => {
    setRecentIds((prev) => {
      const next = [gameId, ...prev.filter((id) => id !== gameId)].slice(0, 8);
      writeStringArray(RECENTS_KEY, next);
      return next;
    });
  };

  const handleCopyInvite = async () => {
    if (!activeRoomCode) return;
    const url = `${window.location.origin}/?hubRoom=${activeRoomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      showToast('Link de convite copiado!');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleCopyRoomCode = async () => {
    if (!activeRoomCode) return;
    try {
      await navigator.clipboard.writeText(activeRoomCode);
      showToast(`Código ${activeRoomCode} copiado!`);
    } catch {
      // ignore
    }
  };

  const handleSaveQuickProfile = async (next: PlayerProfile) => {
    const saved = saveProfile(next);
    setProfile(saved);
    if (activeRoomCode && uid) {
      try {
        await updateHubPlayerProfileInRoom(activeRoomCode, uid, saved);
      } catch {
        // ignore if room sync fails transiently
      }
    }
    showToast('Perfil atualizado!');
  };

  const handleSendReaction = async (emoji: string) => {
    if (!activeRoomCode || !uid) return;
    try {
      await sendHubReaction(activeRoomCode, uid, profile.name, emoji);
    } catch {
      showToast('Não foi possível enviar reação (verifique as regras do Firebase).');
    }
  };

  const handleResetSessionScores = async () => {
    if (!activeRoomCode || !isHost) return;
    try {
      await resetHubSessionScores(activeRoomCode);
      showToast('Placar da sessão zerado!');
    } catch {
      showToast('Erro ao zerar placar da sessão.');
    }
  };

  const isHost = Boolean(uid && room?.meta?.hostId === uid);
  const myRoomPlayer = uid && room?.players ? room.players[uid] : null;
  const roomPlayers = Object.values(room?.players || {}).sort(
    (a, b) => (a.joinedAt || 0) - (b.joinedAt || 0)
  );
  const sessionLeaderboard = Object.values(room?.sessionScores || {}).sort(
    (a, b) => b.wins - a.wins || b.totalPoints - a.totalPoints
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

  const filteredCatalog = HUB_GAMES_CATALOG.filter((g) => {
    if (categoryFilter === 'favorites' && !favoriteIds.includes(g.id)) return false;
    if (categoryFilter === 'recent' && !recentIds.includes(g.id)) return false;
    if (
      categoryFilter !== 'all' &&
      categoryFilter !== 'favorites' &&
      categoryFilter !== 'recent' &&
      g.category !== categoryFilter
    ) {
      return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      g.name.toLowerCase().includes(q) ||
      g.tagline.toLowerCase().includes(q) ||
      g.badgeText.toLowerCase().includes(q) ||
      g.description.toLowerCase().includes(q)
    );
  }).sort((a, b) => {
    if (categoryFilter === 'recent') {
      return recentIds.indexOf(a.id) - recentIds.indexOf(b.id);
    }
    return 0;
  });

  return (
    <div className="min-h-dvh flex flex-col overflow-x-hidden">
      <ConnectionStatusBanner disabled={Boolean(localGameId)} />
      {activeRoomCode && room && (
        <ReactionOverlay latestReaction={room.reactions?.latest} />
      )}
      {showPreferences && (
        <PreferencesModal
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onClose={() => setShowPreferences(false)}
        />
      )}
      {showProfileModal && (
        <QuickProfileModal
          profile={profile}
          onSave={handleSaveQuickProfile}
          onClose={() => setShowProfileModal(false)}
        />
      )}
      {showLobbyRules && (
        <QuickRulesModal
          title={selectedGame.name}
          rules={selectedGame.quickRules || []}
          onClose={() => setShowLobbyRules(false)}
        />
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-extrabold shadow-2xl inline-flex items-center gap-2 animate-pop-badge"
        >
          <Check className="w-4 h-4 text-emerald-500" />
          {toastMsg}
        </div>
      )}

      {/* Navbar (390px mobile-safe, zero horizontal overflow) */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#09090B]/85 backdrop-blur-lg">
        <div className="max-w-6xl mx-auto px-2 sm:px-4 h-14 sm:h-16 flex items-center justify-between gap-1 sm:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink">
            <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-lg sm:rounded-2xl bg-gradient-to-br from-[#6D28D9] via-[#7C3AED] to-[#10B981] flex items-center justify-center shadow-md shrink-0">
              <Gamepad2 className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display font-bold text-[13px] sm:text-xl whitespace-nowrap truncate bg-gradient-to-r from-[#6D28D9] via-[#9333EA] to-[#10B981] dark:from-[#C084FC] dark:via-[#E9D5FF] dark:to-[#10B981] bg-clip-text text-transparent">
                Heid Gameboard
              </h1>
              <p className="hidden sm:block text-[11px] font-semibold text-slate-500 dark:text-slate-400 leading-none truncate">
                Hub Multiplayer de Jogos de Mesa
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {isEmbeddedActive && tab === 'ranking' && !localGameId && (
              <button
                type="button"
                onClick={() => setTab('hub')}
                className="inline-flex items-center gap-1 px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-xl text-xs font-extrabold bg-emerald-500 text-white shadow-sm animate-pop-badge"
                title="Voltar à Partida"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span className="hidden sm:inline">Voltar à Partida</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (localGameId) {
                  setLocalGameId('');
                  window.history.replaceState(
                    {},
                    '',
                    activeRoomCode ? `/?hubRoom=${activeRoomCode}` : '/'
                  );
                }
                setTab('hub');
              }}
              className={`px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-colors ${
                tab === 'hub' && !localGameId
                  ? 'bg-[#7C3AED] text-white'
                  : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
              }`}
            >
              <span className="sm:hidden">Hub</span>
              <span className="hidden sm:inline">Catálogo & Sala</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (localGameId) {
                  setLocalGameId('');
                  window.history.replaceState(
                    {},
                    '',
                    activeRoomCode ? `/?hubRoom=${activeRoomCode}` : '/'
                  );
                }
                setTab('ranking');
              }}
              className={`inline-flex items-center gap-1.5 p-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors ${
                tab === 'ranking' && !localGameId
                  ? 'bg-emerald-500 text-white'
                  : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
              }`}
              aria-label="Ranking"
              title="Ranking"
            >
              <Trophy className="w-4 h-4" />
              <span className="hidden sm:inline">Ranking</span>
            </button>

            <button
              type="button"
              onClick={() => setDeckModalGameId(selectedEmbeddedEntry?.id || 'wavelength')}
              className="inline-flex items-center gap-1.5 p-1.5 sm:px-3 sm:py-2 rounded-xl text-xs sm:text-sm font-bold bg-[#E9D5FF]/70 hover:bg-[#DDD6FE] dark:bg-[#C084FC]/15 dark:hover:bg-[#C084FC]/25 text-[#5B21B6] dark:text-[#E9D5FF] transition-colors"
              title="Gerenciar Baralhos JSON"
              aria-label="Baralhos"
            >
              <FolderOpen className="w-4 h-4" />
              <span className="hidden sm:inline">Baralhos</span>
            </button>

            <button
              type="button"
              onClick={() => setShowProfileModal(true)}
              className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-sm sm:text-lg shrink-0 transition-transform hover:scale-105"
              style={{
                backgroundColor: `${profile.avatarColor}28`,
                border: `2px solid ${profile.avatarColor}`,
              }}
              aria-label="Editar Perfil"
              title={profile.name ? `Perfil: ${profile.name}` : 'Editar Perfil Rápido'}
            >
              {profile.avatarIcon}
            </button>

            <button
              type="button"
              onClick={() => setShowPreferences(true)}
              className="relative p-1.5 sm:p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/5 dark:hover:bg-white/10"
              aria-label="Preferências e Áudio"
              title="Áudio e Preferências"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#7C3AED] dark:text-[#C084FC]" />
              {muted && (
                <span
                  aria-hidden="true"
                  className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-rose-500 ring-1 ring-white dark:ring-[#09090B]"
                />
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              className="p-1.5 sm:p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-white/5 dark:hover:bg-white/10"
              aria-label="Alternar tema"
              title={theme === 'dark' ? 'Modo Claro' : 'Modo Escuro'}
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
                className="p-1.5 sm:p-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-500"
                title="Sair da sala do Hub"
                aria-label="Sair da sala"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-4 py-3 sm:py-5 space-y-4">
        {!isFirebaseConfigured && (
          <div className="rounded-2xl border-2 border-amber-400/60 bg-amber-50 dark:bg-amber-500/10 p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <p className="text-sm text-amber-900 dark:text-amber-200">
              Configure o arquivo <code>.env</code> na raiz do monorepo com suas chaves do Firebase para usar salas multiplayer.
            </p>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-700 dark:text-rose-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>
              {error.includes('PERMISSION_DENIED')
                ? 'Sem permissão no Firebase (PERMISSION_DENIED). Se estiver testando localmente, use http://localhost:5173/ em vez de 127.0.0.1 ou verifique se as regras de database.rules.json foram publicadas.'
                : error}
            </span>
            {error.includes('PERMISSION_DENIED') && (
              <button
                type="button"
                onClick={() => {
                  clearAllLocalHubSession();
                  window.location.replace(window.location.pathname);
                }}
                className="px-3 py-1.5 rounded-xl bg-rose-500 text-white text-xs font-extrabold shrink-0"
              >
                Limpar Sessão
              </button>
            )}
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
          <div className="space-y-4">
            <div className="surface-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#E9D5FF] dark:bg-[#6D28D9]/30 text-[#6D28D9] dark:text-[#E9D5FF]">
                  Lobby Persistente do Hub
                </span>
                <div className="flex items-center gap-3 mt-1">
                  <button
                    type="button"
                    onClick={handleCopyRoomCode}
                    className="inline-flex items-center gap-1.5 font-display font-bold text-2xl sm:text-3xl tracking-[0.16em] hover:text-[#7C3AED] dark:hover:text-[#C084FC] transition-colors"
                    title="Clique para copiar o código"
                  >
                    {activeRoomCode}
                    <Copy className="w-4 h-4 opacity-60" />
                  </button>
                  <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    {readyCount}/{activePlayersOnly.length} prontos
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ReactionBar onSend={handleSendReaction} />
                <button
                  type="button"
                  onClick={() => setShowLobbyRules(true)}
                  className="btn-ghost text-xs sm:text-sm py-2 px-3"
                  title="Ver regras rápidas do jogo selecionado"
                >
                  <BookOpen className="w-4 h-4" />
                  <span className="hidden sm:inline">Como Jogar</span>
                </button>
                <button type="button" onClick={handleCopyInvite} className="btn-lilac text-xs sm:text-sm py-2 px-3.5">
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Copiado!' : 'Copiar Link'}
                </button>
                {myRoomPlayer && myRoomPlayer.role !== 'spectator' && (
                  <button
                    type="button"
                    onClick={() =>
                      toggleHubPlayerReady(activeRoomCode, uid!, !myRoomPlayer.ready)
                    }
                    className={myRoomPlayer.ready ? 'btn-ghost text-xs sm:text-sm py-2 px-3.5 text-emerald-600' : 'btn-primary text-xs sm:text-sm py-2 px-3.5'}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {myRoomPlayer.ready ? 'Pronto!' : 'Estou Pronto'}
                  </button>
                )}
                {isHost && (
                  <button
                    type="button"
                    onClick={() => {
                      setDeckModalGameId(null);
                      recordRecentGame(selectedGame.id);
                      launchHubGame(
                        activeRoomCode,
                        selectedGame.id,
                        selectedEmbeddedEntry ? 'embedded' : 'standalone'
                      );
                    }}
                    className="btn-emerald text-xs sm:text-sm py-2 px-5"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Iniciar {selectedGame.name}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Game Selector + Dynamic House Rules */}
              <div className="lg:col-span-7 space-y-4">
                <div className="surface-card p-4 space-y-3">
                  <h3 className="font-display font-bold text-base sm:text-lg">
                    Escolha o Jogo {!isHost && <span className="text-xs text-slate-400 font-normal">(Host seleciona)</span>}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {HUB_GAMES_CATALOG.map((g) => {
                      const selected = selectedGame.id === g.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          disabled={!isHost}
                          onClick={() => selectHubGame(activeRoomCode, g.id)}
                          className={`text-left rounded-2xl p-3 border-2 transition-all space-y-1.5 ${
                            selected
                              ? 'border-emerald-500 bg-emerald-500/10 shadow-md'
                              : 'border-slate-200 dark:border-white/10 hover:border-[#7C3AED]/50'
                          } disabled:cursor-default`}
                        >
                          <div className={`h-1.5 w-full rounded-full bg-gradient-to-r ${g.accentGradient}`} />
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="font-display font-bold text-sm sm:text-base truncate">{g.name}</h4>
                            <span className="text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC] shrink-0">
                              {g.badgeText}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">{g.tagline}</p>
                          <div className="flex items-center gap-2.5 text-[10px] font-bold text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3 h-3" /> {g.minPlayers}–{g.maxPlayers}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {g.avgDuration}
                            </span>
                            {g.supportsLocalMode && (
                              <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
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

              {/* Players & Session Leaderboard in Hub Lobby */}
              <div className="lg:col-span-5 space-y-4">
                <div className="surface-card p-5 space-y-4">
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
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] font-bold text-slate-500 hidden sm:inline">
                            {p.online ? 'Online' : 'Reconectando'}
                          </span>
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              p.online ? 'bg-emerald-500' : 'bg-amber-400 animate-pulse'
                            }`}
                            title={p.online ? 'Online' : 'Reconectando...'}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  {!isHost && (
                    <p className="text-xs text-center font-semibold text-slate-500 pt-2">
                      Aguardando o anfitrião iniciar <strong>{selectedGame.name}</strong>...
                    </p>
                  )}
                </div>

                {/* Session Leaderboard */}
                <div className="surface-card p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Trophy className="w-5 h-5 text-amber-500" />
                      <h3 className="font-display font-bold text-base">Placar da Sessão</h3>
                    </div>
                    {isHost && sessionLeaderboard.length > 0 && (
                      <button
                        type="button"
                        onClick={handleResetSessionScores}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-500 hover:text-rose-600 px-2.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-500/10"
                        title="Zerar vitórias acumuladas nesta sala"
                      >
                        <RotateCcw className="w-3 h-3" /> Zerar
                      </button>
                    )}
                  </div>
                  {sessionLeaderboard.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
                      Vitórias acumuladas na sala (em qualquer jogo) aparecem aqui!
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {sessionLeaderboard.map((entry, idx) => (
                        <div
                          key={entry.uid}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/60 dark:border-white/10"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-5 text-center text-xs font-extrabold text-slate-400">
                              {idx + 1}º
                            </span>
                            <div
                              className="w-8 h-8 rounded-xl flex items-center justify-center text-base shrink-0"
                              style={{
                                backgroundColor: `${entry.avatarColor}28`,
                                border: `2px solid ${entry.avatarColor}`,
                              }}
                            >
                              {entry.avatarIcon}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-xs truncate">{entry.name}</p>
                              <p className="text-[10px] text-slate-500">
                                {entry.gamesPlayed} partida{entry.gamesPlayed === 1 ? '' : 's'} · {entry.totalPoints} pts
                              </p>
                            </div>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold text-[11px] tabular-nums shrink-0">
                            {entry.wins}🏆
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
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

            {/* Game Catalog with Search, Favorites, Recents & Category Filters */}
            <div className="space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <h3 className="font-display font-bold text-2xl">Catálogo de Jogos</h3>
                <div className="relative w-full md:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar jogo ou estilo..."
                    className="input-field py-2 pl-10 pr-3 text-xs sm:text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CATEGORY_TABS.map((ct) => (
                  <button
                    key={ct.id}
                    type="button"
                    onClick={() => setCategoryFilter(ct.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                      categoryFilter === ct.id
                        ? 'bg-[#7C3AED] text-white shadow-sm'
                        : 'bg-slate-100 hover:bg-slate-200/80 dark:bg-white/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {ct.label}
                  </button>
                ))}
              </div>

              {filteredCatalog.length === 0 ? (
                <div className="surface-card p-8 text-center text-sm text-slate-500 space-y-2">
                  <p>
                    {categoryFilter === 'favorites'
                      ? 'Nenhum jogo favoritado ainda. Clique na estrela ★ de um card!'
                      : categoryFilter === 'recent'
                      ? 'Nenhum jogo iniciado recentemente neste navegador.'
                      : 'Nenhum jogo encontrado para este filtro.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredCatalog.map((game) => {
                    const isFav = favoriteIds.includes(game.id);
                    const isRecent = recentIds.includes(game.id);
                    return (
                      <div
                        key={game.id}
                        className="surface-card overflow-hidden flex flex-col justify-between transition-all hover:border-[#7C3AED]/50 hover:shadow-md"
                      >
                        <div>
                          <div className={`h-2 w-full bg-gradient-to-r ${game.accentGradient}`} />
                          <div className="p-4 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h4 className="font-display font-bold text-xl leading-tight truncate">
                                  {game.name}
                                </h4>
                                <p className="text-xs font-bold text-[#7C3AED] dark:text-[#C084FC] line-clamp-1">
                                  {game.tagline}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => toggleFavorite(game.id)}
                                className="p-1.5 rounded-xl bg-slate-100 hover:bg-amber-100 dark:bg-white/5 dark:hover:bg-amber-500/20 shrink-0 transition-colors"
                                aria-label={isFav ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                                title={isFav ? 'Remover dos favoritos' : 'Favoritar'}
                              >
                                <Star
                                  className={`w-4 h-4 ${
                                    isFav ? 'fill-amber-400 text-amber-400' : 'text-slate-400'
                                  }`}
                                />
                              </button>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                              {game.description}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                {game.badgeText}
                              </span>
                              <span className="inline-flex items-center gap-1 text-slate-500">
                                <Users className="w-3.5 h-3.5" /> {game.minPlayers}–{game.maxPlayers}
                              </span>
                              <span className="inline-flex items-center gap-1 text-slate-500">
                                <Clock className="w-3.5 h-3.5" /> {game.avgDuration}
                              </span>
                              {isRecent && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] text-[#7C3AED] dark:text-[#C084FC]">
                                  <History className="w-3 h-3" /> Recente
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="px-4 pb-4">
                          {game.runtime === 'embedded' ? (
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                disabled={loading || !authReady || !isFirebaseConfigured}
                                onClick={() => {
                                  recordRecentGame(game.id);
                                  handleCreateRoom(game.id);
                                }}
                                className="btn-primary py-2 px-2.5 text-xs"
                              >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                Sala Online
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  saveProfile(profile);
                                  recordRecentGame(game.id);
                                  setLocalGameId(game.id);
                                  window.history.replaceState({}, '', `/?local=${game.id}`);
                                }}
                                className="btn-emerald py-2 px-2.5 text-xs"
                              >
                                <Smartphone className="w-3.5 h-3.5" />
                                Local Offline
                              </button>
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                disabled={loading || !authReady || !isFirebaseConfigured}
                                onClick={() => {
                                  recordRecentGame(game.id);
                                  handleCreateRoom(game.id);
                                }}
                                className="btn-primary py-2 px-2.5 text-xs"
                              >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                Sala no Hub
                              </button>
                              <a
                                href={getGameLaunchUrl(game.id, '')}
                                onClick={(e) => {
                                  saveProfile(profile);
                                  recordRecentGame(game.id);
                                  e.preventDefault();
                                  window.location.href = getGameLaunchUrl(game.id, '').replace(
                                    '?room=&fromHub=1',
                                    ''
                                  );
                                }}
                                className="btn-lilac py-2 px-2.5 text-xs"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Direto / Local
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
