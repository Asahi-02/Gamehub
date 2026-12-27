import React, { useState } from 'react';
import {
  Copy,
  Check,
  Shuffle,
  Play,
  Users,
  Swords,
  Clock,
  Zap,
  Layers,
  Plus,
  Trash2,
  Crown,
  AlertTriangle,
  ArrowRightLeft,
  Scale,
  Tag,
  SkipForward,
} from 'lucide-react';
import AvatarBadge from './AvatarBadge';
import {
  CATEGORY_LIST,
  DECK_THEME_FILTERS,
  GAME_MODES,
  LIGHTNING_DURATIONS,
  MAX_PLAYERS,
  MIN_PLAYERS_FFA,
  MIN_PLAYERS_TEAMS,
  PASS_LIMIT_OPTIONS,
  TURN_DURATIONS,
} from '../utils/constants';
import {
  buildInterleavedTurnOrder,
  filterCardsByThemes,
  getActivePlayersList,
  getRequiredCardsCount,
  getUnevenTeamInfo,
} from '../utils/gameHelpers';
import { combineDecks } from '../utils/deckStorage';
import {
  addTeam,
  movePlayerToTeam,
  removeTeam,
  renameTeam,
  shuffleTeams,
  startMatchDraft,
  updateRoomSettings,
} from '../services/roomService';

export default function LobbyScreen({
  room,
  user,
  isHost,
  decks,
  onOpenDeckManager,
}) {
  const [copied, setCopied] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  const { meta, settings, players, teams } = room;
  const code = meta.code;
  const playerList = getActivePlayersList(players);
  const teamList = Object.values(teams || {});
  const isTeamsMode = settings?.mode !== GAME_MODES.FFA;
  const unevenInfo = isTeamsMode ? getUnevenTeamInfo(teams, players) : { isUneven: false };

  const selectedDeckIds = settings?.selectedDeckIds || [];
  const selectedThemes = settings?.selectedThemes || [];
  const rawCombinedCards = combineDecks(decks, selectedDeckIds);
  const combinedCards = filterCardsByThemes(rawCombinedCards, selectedThemes);
  const requiredCards = getRequiredCardsCount(
    settings?.mode || GAME_MODES.TEAMS,
    Math.max(playerList.length, isTeamsMode ? MIN_PLAYERS_TEAMS : MIN_PLAYERS_FFA)
  );

  // Validation checks
  const minPlayers = isTeamsMode ? MIN_PLAYERS_TEAMS : MIN_PLAYERS_FFA;
  const activeTeamsWithMembers = teamList.filter((t) =>
    playerList.some((p) => p.teamId === t.id)
  );
  const teamWithSinglePlayer = isTeamsMode
    ? activeTeamsWithMembers.find(
        (t) => playerList.filter((p) => p.teamId === t.id).length < 2
      )
    : null;

  let blockReason = '';
  if (playerList.length < minPlayers) {
    blockReason = `Aguardando jogadores: mínimo de ${minPlayers} para este modo (atual: ${playerList.length}).`;
  } else if (isTeamsMode && activeTeamsWithMembers.length < 2) {
    blockReason = 'São necessárias pelo menos 2 equipes com jogadores.';
  } else if (teamWithSinglePlayer) {
    blockReason = `A equipe "${teamWithSinglePlayer.name}" precisa de pelo menos 2 jogadores.`;
  } else if (isHost && combinedCards.length < requiredCards) {
    blockReason = `Baralho insuficiente: faltam ${requiredCards - combinedCards.length} cartas (necessárias ${requiredCards}, selecionadas ${combinedCards.length}).`;
  }

  const handleCopyInvite = async () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleToggleDeck = (deckId) => {
    if (!isHost) return;
    let nextIds;
    if (selectedDeckIds.includes(deckId)) {
      if (selectedDeckIds.length === 1) return; // keep at least 1
      nextIds = selectedDeckIds.filter((id) => id !== deckId);
    } else {
      nextIds = [...selectedDeckIds, deckId];
    }
    const summary = decks
      .filter((d) => nextIds.includes(d.id))
      .map((d) => ({ id: d.id, name: d.meta.nome, count: d.cartas.length }));
    updateRoomSettings(code, {
      selectedDeckIds: nextIds,
      selectedDeckSummary: summary,
    });
  };

  const handleStartMatch = async () => {
    setError('');
    if (blockReason) {
      setError(blockReason);
      return;
    }
    setStarting(true);
    try {
      await startMatchDraft(code, room, combinedCards);
    } catch (err) {
      setError(err.message || 'Erro ao iniciar a partida.');
    } finally {
      setStarting(false);
    }
  };

  const interleavedOrder = isTeamsMode ? buildInterleavedTurnOrder(teams, players) : [];

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
      {/* Top Room Banner */}
      <div className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#E9D5FF] dark:bg-[#6D28D9]/30 text-[#6D28D9] dark:text-[#E9D5FF]">
              Lobby da Sala
            </span>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              {playerList.length}/{MAX_PLAYERS} jogadores
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-display font-bold text-3xl sm:text-4xl tracking-[0.18em] text-slate-900 dark:text-white">
              {code}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleCopyInvite} className="btn-lilac text-sm">
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Link Copiado!' : 'Copiar Link de Convite'}
          </button>
          {isHost && (
            <button
              type="button"
              onClick={handleStartMatch}
              disabled={starting || Boolean(blockReason)}
              className="btn-emerald text-sm px-6"
            >
              <Play className="w-4 h-4" />
              {starting ? 'Preparando...' : 'Iniciar Partida'}
            </button>
          )}
        </div>
      </div>

      {(error || (isHost && blockReason)) && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error || blockReason}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Host Settings */}
        <div className="lg:col-span-5 space-y-5">
          <div className="surface-card p-5 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                Configurações da Partida
              </h3>
              {!isHost && (
                <span className="text-xs font-bold text-slate-400">Somente Host edita</span>
              )}
            </div>

            {/* Game Mode */}
            <div className="space-y-2">
              <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Modo de Jogo
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() => updateRoomSettings(code, { mode: GAME_MODES.TEAMS })}
                  className={`p-3 rounded-2xl border-2 text-left transition-all ${
                    isTeamsMode
                      ? 'border-[#7C3AED] bg-[#7C3AED]/10 dark:bg-[#7C3AED]/20'
                      : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                  } disabled:cursor-default`}
                >
                  <Users className="w-5 h-5 text-[#7C3AED] dark:text-[#C084FC] mb-1" />
                  <p className="font-bold text-sm text-slate-900 dark:text-white">Equipes</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    3 Rodadas + Relâmpago
                  </p>
                </button>
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() => updateRoomSettings(code, { mode: GAME_MODES.FFA })}
                  className={`p-3 rounded-2xl border-2 text-left transition-all ${
                    !isTeamsMode
                      ? 'border-[#10B981] bg-emerald-500/10 dark:bg-emerald-500/20'
                      : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                  } disabled:cursor-default`}
                >
                  <Swords className="w-5 h-5 text-emerald-500 mb-1" />
                  <p className="font-bold text-sm text-slate-900 dark:text-white">Todos vs Todos</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    3 Categorias rotativas
                  </p>
                </button>
              </div>
            </div>

            {/* Category (Teams only) */}
            {isTeamsMode && (
              <div className="space-y-2">
                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Categoria da Partida
                </label>
                <div className="space-y-2">
                  {CATEGORY_LIST.map((cat) => {
                    const selected = settings?.category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        disabled={!isHost}
                        onClick={() => updateRoomSettings(code, { category: cat.id })}
                        className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl border-2 transition-all ${
                          selected
                            ? `${cat.borderClass} ${cat.bgSoftClass}`
                            : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                        } disabled:cursor-default`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-3.5 h-3.5 rounded-full shrink-0"
                            style={{ backgroundColor: cat.colorHex }}
                          />
                          <span className="font-bold text-sm text-slate-900 dark:text-white">
                            {cat.label}
                          </span>
                        </div>
                        {selected && <Check className="w-4 h-4 text-emerald-500" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Turn Duration with Quick Presets + Custom Dial/Input */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Duração do Turno
                </label>
                <span className="text-xs font-extrabold text-[#7C3AED] dark:text-[#C084FC] tabular-nums">
                  {(settings?.turnDuration || 30) >= 60
                    ? `${Math.floor((settings?.turnDuration || 30) / 60)}m ${String(
                        (settings?.turnDuration || 30) % 60
                      ).padStart(2, '0')}s`
                    : `${settings?.turnDuration || 30}s`}
                </span>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                {TURN_DURATIONS.map((sec) => {
                  const active = (settings?.turnDuration || 30) === sec;
                  const label = sec >= 60 ? `${sec / 60}m` : `${sec}s`;
                  return (
                    <button
                      key={sec}
                      type="button"
                      disabled={!isHost}
                      onClick={() => updateRoomSettings(code, { turnDuration: sec })}
                      className={`py-2 rounded-xl font-bold text-xs border-2 transition-all ${
                        active
                          ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                          : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
                      } disabled:cursor-default`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {isHost && (
                <div className="flex items-center gap-3 pt-1">
                  <input
                    type="range"
                    min={5}
                    max={300}
                    step={5}
                    value={Math.min(300, Math.max(5, settings?.turnDuration || 30))}
                    onChange={(e) =>
                      updateRoomSettings(code, { turnDuration: Number(e.target.value) })
                    }
                    className="flex-1 accent-[#7C3AED] cursor-pointer"
                    aria-label="Ajustar duração do turno"
                  />
                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="number"
                      min={5}
                      max={600}
                      value={settings?.turnDuration || 30}
                      onChange={(e) => {
                        const val = Math.max(5, Math.min(600, Number(e.target.value) || 5));
                        updateRoomSettings(code, { turnDuration: val });
                      }}
                      className="w-16 rounded-xl bg-slate-50 dark:bg-[#09090B]/80 border border-slate-200 dark:border-white/15 px-2 py-1.5 text-center text-xs font-extrabold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                      title="Digite qualquer tempo entre 5 e 600 segundos"
                    />
                    <span className="text-xs font-bold text-slate-400">seg</span>
                  </div>
                </div>
              )}
            </div>

            {/* Lightning Duration */}
            {isTeamsMode && (
              <div className="space-y-2">
                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  Tempo da Rodada Relâmpago (ajustável antes)
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {LIGHTNING_DURATIONS.map((opt) => {
                    const active = (settings?.lightningDuration ?? 0) === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={!isHost}
                        onClick={() => updateRoomSettings(code, { lightningDuration: opt.value })}
                        className={`py-2 px-1 rounded-xl font-bold text-[11px] border-2 transition-all ${
                          active
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
                        } disabled:cursor-default`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Pass Limit Per Turn */}
            <div className="space-y-2">
              <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <SkipForward className="w-3.5 h-3.5 text-[#C084FC]" />
                Limite de &ldquo;Passar&rdquo; por Turno
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {PASS_LIMIT_OPTIONS.map((opt) => {
                  const active = (settings?.maxPassesPerTurn ?? 0) === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={!isHost}
                      onClick={() => updateRoomSettings(code, { maxPassesPerTurn: opt.value })}
                      className={`py-2 px-1 rounded-xl font-bold text-[11px] border-2 transition-all ${
                        active
                          ? 'border-[#C084FC] bg-[#7C3AED] text-white'
                          : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
                      } disabled:cursor-default`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Theme / Tag Filters */}
            <div className="space-y-2 pt-2 border-t border-slate-200/80 dark:border-white/10">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-emerald-500" />
                  Filtro por Tema (Opcional)
                </label>
                {isHost && selectedThemes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => updateRoomSettings(code, { selectedThemes: [] })}
                    className="text-[11px] font-bold text-[#7C3AED] dark:text-[#C084FC] hover:underline"
                  >
                    Limpar filtros
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DECK_THEME_FILTERS.map((theme) => {
                  const active = selectedThemes.includes(theme.id);
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => {
                        const next = active
                          ? selectedThemes.filter((id) => id !== theme.id)
                          : [...selectedThemes, theme.id];
                        updateRoomSettings(code, { selectedThemes: next });
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all ${
                        active
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                      } disabled:cursor-default`}
                    >
                      {theme.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Decks Selection */}
            <div className="space-y-2 pt-2 border-t border-slate-200/80 dark:border-white/10">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" />
                  Baralho(s)
                </label>
                {isHost && (
                  <button
                    type="button"
                    onClick={onOpenDeckManager}
                    className="text-xs font-bold text-[#7C3AED] dark:text-[#C084FC] hover:underline"
                  >
                    Gerenciar / Importar
                  </button>
                )}
              </div>

              {isHost ? (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {decks.map((deck) => {
                    const checked = selectedDeckIds.includes(deck.id);
                    return (
                      <button
                        key={deck.id}
                        type="button"
                        onClick={() => handleToggleDeck(deck.id)}
                        className={`w-full flex items-center justify-between gap-2 p-3 rounded-2xl border-2 text-left transition-all ${
                          checked
                            ? 'border-[#7C3AED] bg-[#7C3AED]/10 dark:bg-[#7C3AED]/20'
                            : 'border-slate-200 dark:border-white/10'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                            {deck.meta.nome}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {deck.cartas.length} cartas
                          </p>
                        </div>
                        <div
                          className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-[#7C3AED] text-white'
                              : 'border-2 border-slate-300 dark:border-white/20'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </div>
                      </button>
                    );
                  })}
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 pt-1">
                    Total combinado: <strong className="text-emerald-600 dark:text-emerald-400">{combinedCards.length} cartas</strong> (mínimo: {requiredCards})
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {(settings?.selectedDeckSummary || []).map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 text-xs font-semibold"
                    >
                      <span className="truncate">{d.name}</span>
                      <span className="text-[#7C3AED] dark:text-[#C084FC] shrink-0 ml-2">
                        {d.count} cartas
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Teams / Players */}
        <div className="lg:col-span-7 space-y-5">
          {isTeamsMode ? (
            <div className="surface-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    Equipes ({teamList.length})
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Qualquer jogador pode trocar de equipe clicando em &ldquo;Entrar nesta equipe&rdquo;.
                  </p>
                </div>
                {isHost && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => shuffleTeams(code, teams, players)}
                      className="btn-lilac text-xs py-2 px-3"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      Sortear Equipes
                    </button>
                    {teamList.length < 4 && (
                      <button
                        type="button"
                        onClick={() => addTeam(code, teams)}
                        className="btn-ghost text-xs py-2 px-3"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Nova Equipe
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Uneven Team Auto-Balance Banner (e.g. 3 vs 2 in 5 players) */}
              {unevenInfo.isUneven && (
                <div className="rounded-2xl border-2 border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Scale className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div className="text-xs space-y-0.5">
                      <p className="font-extrabold text-emerald-800 dark:text-emerald-300">
                        Equipes desiguais ({unevenInfo.maxSize} vs {unevenInfo.minSize}) — Equilíbrio Automático{' '}
                        {settings?.balanceUnevenTeams !== false ? 'ATIVO' : 'DESATIVADO'}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">
                        Para ficar justo, cada equipe recebe o mesmo total de{' '}
                        <strong>{unevenInfo.cardsPerTeam} cartas por rodada</strong> +{' '}
                        <strong>+{unevenInfo.extraBonusSeconds}s bônus</strong> por turno para a equipe menor.
                      </p>
                    </div>
                  </div>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() =>
                        updateRoomSettings(code, {
                          balanceUnevenTeams: settings?.balanceUnevenTeams === false,
                        })
                      }
                      className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-extrabold transition-colors ${
                        settings?.balanceUnevenTeams !== false
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {settings?.balanceUnevenTeams !== false ? 'Ativado' : 'Ativar'}
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {teamList.map((team) => {
                  const members = playerList.filter((p) => p.teamId === team.id);
                  const isMyTeam = players[user?.uid]?.teamId === team.id;

                  return (
                    <div
                      key={team.id}
                      className="rounded-2xl border-2 p-3.5 space-y-3 bg-slate-50/70 dark:bg-[#09090B]/50"
                      style={{ borderColor: `${team.color}66` }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <span
                            className="w-3.5 h-3.5 rounded-full shrink-0"
                            style={{ backgroundColor: team.color }}
                          />
                          {isHost ? (
                            <input
                              type="text"
                              defaultValue={team.name}
                              maxLength={22}
                              onBlur={(e) => renameTeam(code, team.id, e.target.value)}
                              className="bg-transparent font-display font-bold text-base text-slate-900 dark:text-white focus:outline-none focus:underline w-full"
                            />
                          ) : (
                            <span className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                              {team.name}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {!isMyTeam && (
                            <button
                              type="button"
                              onClick={() => movePlayerToTeam(code, user.uid, team.id)}
                              className="inline-flex items-center gap-1 text-xs font-extrabold px-2.5 py-1.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white shadow-sm transition-colors"
                            >
                              <ArrowRightLeft className="w-3 h-3" />
                              Entrar nesta equipe
                            </button>
                          )}
                          {isHost && teamList.length > 2 && (
                            <button
                              type="button"
                              onClick={() => removeTeam(code, team.id, teams, players)}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                              title="Remover equipe"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2 min-h-[60px]">
                        {members.length === 0 ? (
                          <p className="text-xs text-slate-400 italic py-2 text-center">
                            Nenhum jogador ainda
                          </p>
                        ) : (
                          members.map((p) => (
                            <div
                              key={p.id}
                              className="flex items-center justify-between gap-2 bg-white dark:bg-[#14141C] px-2.5 py-2 rounded-xl border border-slate-200/70 dark:border-white/10"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <AvatarBadge
                                  icon={p.avatarIcon}
                                  color={p.avatarColor}
                                  size="xs"
                                  online={p.online}
                                />
                                <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                                  {p.name}
                                  {p.id === user?.uid && ' (você)'}
                                </span>
                                {p.id === meta.hostId && (
                                  <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" title="Anfitrião" />
                                )}
                              </div>

                              {isHost && teamList.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const curIdx = teamList.findIndex((t) => t.id === team.id);
                                    const nextTeam = teamList[(curIdx + 1) % teamList.length];
                                    movePlayerToTeam(code, p.id, nextTeam.id);
                                  }}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#7C3AED] hover:bg-violet-500/10"
                                  title="Mover para outra equipe"
                                >
                                  <ArrowRightLeft className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Interleaved Turn Order Preview */}
              {interleavedOrder.length > 0 && (
                <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 space-y-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Ordem Intercalada dos Turnos
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {interleavedOrder.map((pid, idx) => {
                      const p = players[pid];
                      const t = teams[p?.teamId];
                      if (!p) return null;
                      return (
                        <span
                          key={pid}
                          className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10"
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: t?.color || '#7C3AED' }}
                          />
                          <span>
                            {idx + 1}. {p.name}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* FFA Players List */
            <div className="surface-card p-5 space-y-4">
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                Jogadores na Sala ({playerList.length}/{MAX_PLAYERS})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No modo Todos contra Todos, cada jogador joga por si! Em cada rodada, quem acerta e quem dá a pista ganham +1 ponto.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {playerList.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10"
                  >
                    <AvatarBadge
                      icon={p.avatarIcon}
                      color={p.avatarColor}
                      size="sm"
                      online={p.online}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-sm text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                        {p.name}
                        {p.id === user?.uid && (
                          <span className="text-xs text-[#7C3AED] dark:text-[#C084FC]">(você)</span>
                        )}
                        {p.id === meta.hostId && (
                          <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        )}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {p.online ? 'Conectado' : 'Offline'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!isHost && (
            <div className="surface-card p-4 text-center text-sm font-semibold text-slate-600 dark:text-slate-300">
              Aguardando o anfitrião iniciar a partida...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
