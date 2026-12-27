import React, { useState } from 'react';
import { FolderOpen, Play, Plus, Shuffle, Smartphone, Trash2, Users } from 'lucide-react';
import { HUB_AVATAR_COLORS, HUB_AVATAR_ICONS } from '../profile';
import type { HouseRuleField } from '../plugin/types';
import type { HubRoomPlayer, HubTeam } from '../types';
import { HouseRulesForm } from './HouseRulesForm';

const STORAGE_KEY = 'heid_local_players';

const DEFAULT_TEAMS: HubTeam[] = [
  { id: 'team_1', name: 'Equipe Esmeralda', color: '#10B981' },
  { id: 'team_2', name: 'Equipe Roxo', color: '#7C3AED' },
];

interface StoredLocalRosterItem {
  name: string;
  avatarIcon: string;
  avatarColor: string;
  teamId?: string;
}

function loadSavedRoster(minPlayers: number): HubRoomPlayer[] {
  const fallbackNames = ['Ana', 'Bruno', 'Carla', 'Diego'];
  const build = (list: StoredLocalRosterItem[]): HubRoomPlayer[] =>
    list.map((item, idx) => ({
      id: `local_${idx + 1}`,
      name: item.name,
      avatarIcon: item.avatarIcon || HUB_AVATAR_ICONS[idx % HUB_AVATAR_ICONS.length],
      avatarColor: item.avatarColor || HUB_AVATAR_COLORS[idx % HUB_AVATAR_COLORS.length],
      online: true,
      ready: true,
      role: 'player',
      teamId: item.teamId || (idx % 2 === 0 ? 'team_1' : 'team_2'),
      joinedAt: idx + 1,
    }));

  if (typeof window === 'undefined') {
    return build(
      fallbackNames.slice(0, Math.max(minPlayers, 3)).map((name, i) => ({
        name,
        avatarIcon: HUB_AVATAR_ICONS[i % HUB_AVATAR_ICONS.length],
        avatarColor: HUB_AVATAR_COLORS[i % HUB_AVATAR_COLORS.length],
        teamId: i % 2 === 0 ? 'team_1' : 'team_2',
      }))
    );
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredLocalRosterItem[];
      if (Array.isArray(parsed) && parsed.length >= 2) {
        return build(parsed);
      }
    }
  } catch {
    // ignore storage errors
  }

  return build(
    fallbackNames.slice(0, Math.max(minPlayers, 3)).map((name, i) => ({
      name,
      avatarIcon: HUB_AVATAR_ICONS[i % HUB_AVATAR_ICONS.length],
      avatarColor: HUB_AVATAR_COLORS[i % HUB_AVATAR_COLORS.length],
      teamId: i % 2 === 0 ? 'team_1' : 'team_2',
    }))
  );
}

function saveRoster(players: HubRoomPlayer[]) {
  if (typeof window === 'undefined') return;
  try {
    const slim: StoredLocalRosterItem[] = players.map((p) => ({
      name: p.name,
      avatarIcon: p.avatarIcon,
      avatarColor: p.avatarColor,
      teamId: p.teamId || 'team_1',
    }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
  } catch {
    // ignore
  }
}

export interface LocalPlayersSetupProps {
  gameName: string;
  tagline?: string;
  minPlayers: number;
  maxPlayers: number;
  supportsTeams?: boolean;
  houseRulesSchema?: HouseRuleField[];
  houseRules?: Record<string, unknown>;
  onChangeHouseRules?: (next: Record<string, unknown>) => void;
  onOpenDeckManager?: () => void;
  onStart: (players: HubRoomPlayer[], teams: HubTeam[]) => void;
  onCancel?: () => void;
}

export const LocalPlayersSetup: React.FC<LocalPlayersSetupProps> = ({
  gameName,
  tagline,
  minPlayers,
  maxPlayers,
  supportsTeams = false,
  houseRulesSchema = [],
  houseRules = {},
  onChangeHouseRules,
  onOpenDeckManager,
  onStart,
  onCancel,
}) => {
  const [players, setPlayers] = useState<HubRoomPlayer[]>(() => loadSavedRoster(minPlayers));
  const [teams] = useState<HubTeam[]>(DEFAULT_TEAMS);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState('');

  const addPlayer = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    if (players.length >= maxPlayers) {
      setError(`Limite máximo de ${maxPlayers} jogadores.`);
      return;
    }
    const idx = players.length;
    const next: HubRoomPlayer[] = [
      ...players,
      {
        id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: trimmed,
        avatarIcon: HUB_AVATAR_ICONS[idx % HUB_AVATAR_ICONS.length],
        avatarColor: HUB_AVATAR_COLORS[idx % HUB_AVATAR_COLORS.length],
        online: true,
        ready: true,
        role: 'player',
        teamId: idx % 2 === 0 ? 'team_1' : 'team_2',
        joinedAt: Date.now(),
      },
    ];
    setPlayers(next);
    saveRoster(next);
    setNewName('');
    setError('');
  };

  const removePlayer = (id: string) => {
    const next = players.filter((p) => p.id !== id);
    setPlayers(next);
    saveRoster(next);
  };

  const updatePlayer = (id: string, patch: Partial<HubRoomPlayer>) => {
    const next = players.map((p) => (p.id === id ? { ...p, ...patch } : p));
    setPlayers(next);
    saveRoster(next);
  };

  const shuffleTeams = () => {
    const pool = [...players];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const mapped = new Map<string, string>();
    pool.forEach((p, idx) => mapped.set(p.id, teams[idx % teams.length].id));
    const next = players.map((p) => ({ ...p, teamId: mapped.get(p.id) || 'team_1' }));
    setPlayers(next);
    saveRoster(next);
  };

  const handleStart = () => {
    const cleaned = players
      .map((p, i) => ({
        ...p,
        name: p.name.trim() || `Jogador ${i + 1}`,
      }))
      .slice(0, maxPlayers);

    if (cleaned.length < minPlayers) {
      setError(`Adicione pelo menos ${minPlayers} jogadores para iniciar ${gameName}.`);
      return;
    }
    saveRoster(cleaned);
    onStart(cleaned, teams);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-3.5">
      <div className="rounded-3xl bg-white/95 dark:bg-[#14141C]/95 border border-slate-200/80 dark:border-white/10 p-4 space-y-1.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold uppercase tracking-wider">
            <Smartphone className="w-3.5 h-3.5" />
            Modo Local · 1 Aparelho Offline
          </span>
          {onOpenDeckManager && (
            <button
              type="button"
              onClick={onOpenDeckManager}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E9D5FF] dark:bg-[#C084FC]/20 text-[#5B21B6] dark:text-[#E9D5FF] text-xs font-bold hover:opacity-90 active:scale-[0.98] transition-all"
            >
              <FolderOpen className="w-3.5 h-3.5" /> Gerenciar Baralhos
            </button>
          )}
        </div>
        <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
          {gameName}
        </h2>
        {tagline && (
          <p className="text-sm text-slate-600 dark:text-slate-400">{tagline}</p>
        )}
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Players List */}
        <div className="lg:col-span-7 rounded-3xl bg-white/95 dark:bg-[#14141C]/95 border border-slate-200/80 dark:border-white/10 p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-lg flex items-center gap-2 text-slate-900 dark:text-white">
              <Users className="w-5 h-5 text-[#7C3AED] dark:text-[#C084FC]" />
              Jogadores ({players.length}/{maxPlayers})
            </h3>
            {supportsTeams && players.length >= 2 && (
              <button
                type="button"
                onClick={shuffleTeams}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E9D5FF] dark:bg-[#C084FC]/20 text-[#5B21B6] dark:text-[#E9D5FF] text-xs font-bold hover:opacity-90 active:scale-[0.98]"
              >
                <Shuffle className="w-3.5 h-3.5" /> Sortear Times
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              maxLength={18}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addPlayer();
                }
              }}
              placeholder="Nome do novo jogador..."
              className="flex-1 rounded-2xl bg-slate-50 dark:bg-[#09090B]/80 border border-slate-200 dark:border-white/15 px-4 py-2.5 text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
            />
            <button
              type="button"
              onClick={addPlayer}
              disabled={players.length >= maxPlayers}
              className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#059669] text-white font-bold text-sm inline-flex items-center gap-1.5 disabled:opacity-45 active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" /> Adicionar
            </button>
          </div>

          <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
            {players.map((p, idx) => (
              <div
                key={p.id}
                className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10"
              >
                <button
                  type="button"
                  onClick={() => {
                    const nextIcon =
                      HUB_AVATAR_ICONS[
                        (HUB_AVATAR_ICONS.indexOf(p.avatarIcon) + 1) % HUB_AVATAR_ICONS.length
                      ];
                    updatePlayer(p.id, { avatarIcon: nextIcon });
                  }}
                  title="Trocar avatar"
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0 active:scale-95 transition-transform"
                  style={{
                    backgroundColor: `${p.avatarColor}28`,
                    border: `2px solid ${p.avatarColor}`,
                  }}
                >
                  {p.avatarIcon}
                </button>
                <input
                  type="text"
                  maxLength={18}
                  value={p.name}
                  onChange={(e) => updatePlayer(p.id, { name: e.target.value })}
                  aria-label={`Nome do jogador ${idx + 1}`}
                  className="flex-1 min-w-0 rounded-xl bg-white dark:bg-[#09090B]/60 border border-slate-200/80 dark:border-white/10 px-3 py-1.5 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                />
                {supportsTeams && (
                  <button
                    type="button"
                    onClick={() =>
                      updatePlayer(p.id, {
                        teamId: p.teamId === 'team_1' ? 'team_2' : 'team_1',
                      })
                    }
                    className="px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold text-white shrink-0 active:scale-95 transition-transform"
                    style={{
                      backgroundColor: p.teamId === 'team_2' ? '#7C3AED' : '#10B981',
                    }}
                  >
                    {p.teamId === 'team_2' ? 'Roxo' : 'Esmeralda'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={players.length <= 2}
                  onClick={() => removePlayer(p.id)}
                  aria-label="Remover jogador"
                  className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 disabled:opacity-30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Mínimo de {minPlayers} jogadores. A lista é salva neste navegador para reutilizar nos próximos jogos.
          </p>
        </div>

        {/* Rules + Launch */}
        <div className="lg:col-span-5 space-y-4">
          {houseRulesSchema.length > 0 && onChangeHouseRules && (
            <HouseRulesForm
              schema={houseRulesSchema}
              values={houseRules}
              onChange={onChangeHouseRules}
            />
          )}

          <div className="sticky bottom-2 z-20 sm:static rounded-2xl bg-white/95 dark:bg-[#14141C]/95 backdrop-blur-md border border-slate-200/80 dark:border-white/15 sm:border-0 p-2.5 sm:p-0 shadow-xl sm:shadow-none flex flex-row gap-2">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 font-bold text-sm"
              >
                Voltar
              </button>
            )}
            <button
              type="button"
              onClick={handleStart}
              className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] hover:from-[#5B21B6] hover:to-[#6D28D9] active:scale-[0.98] text-white font-extrabold text-sm sm:text-base px-5 py-3 shadow-lg shadow-violet-600/25 transition-all"
            >
              <Play className="w-5 h-5 fill-current" />
              Iniciar Partida Local
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
