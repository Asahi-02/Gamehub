import React, { useEffect, useState, useRef } from 'react';
import confetti from 'canvas-confetti';
import { reportGameResult, returnToHubLobby } from '@hub/game-sdk';
import {
  Trophy,
  ArrowRight,
  RotateCcw,
  Zap,
  Sparkles,
  Medal,
  Clock,
  Award,
  Flame,
  AlertOctagon,
} from 'lucide-react';
import AvatarBadge from './AvatarBadge';
import { GAME_MODES, LIGHTNING_DURATIONS, PHASES } from '../utils/constants';
import {
  computeFfaTotals,
  computeTeamTotals,
  getTiedLeaderIds,
} from '../utils/gameHelpers';
import {
  returnToLobby,
  startLightningRound,
  startNextRoundFromScoreboard,
} from '../services/roomService';
import { sound } from '../utils/sound';

const PHASE_COPY = {
  [PHASES.PLACAR_1]: {
    badge: 'Fim da Rodada 1',
    title: 'Placar após Descrição Livre',
    nextLabel: 'Iniciar Rodada 2 (Uma Palavra)',
  },
  [PHASES.PLACAR_2]: {
    badge: 'Fim da Rodada 2',
    title: 'Placar após Uma Única Palavra',
    nextLabel: 'Ir para a Rodada Relâmpago',
  },
  [PHASES.PLACAR_RELAMPAGO]: {
    badge: 'Fim da Rodada Relâmpago',
    title: 'Placar antes da Grande Final',
    nextLabel: 'Iniciar Rodada 3 (Mímica Pura)',
  },
  [PHASES.FFA_PLACAR_1]: {
    badge: 'Fim da Rodada 1 • Personalidades',
    title: 'Placar Parcial',
    nextLabel: 'Iniciar Rodada 2 (Filmes, TV e Música)',
  },
  [PHASES.FFA_PLACAR_2]: {
    badge: 'Fim da Rodada 2 • Filmes, TV e Música',
    title: 'Placar Parcial',
    nextLabel: 'Iniciar Rodada 3 (Vale Tudo)',
  },
  [PHASES.PLACAR_FINAL]: {
    badge: 'Fim de Jogo',
    title: 'Pódio Final',
    nextLabel: 'Jogar Novamente',
  },
};

export default function ScoreboardScreen({ room, isHost }) {
  const [busy, setBusy] = useState(false);
  const [tieDuration, setTieDuration] = useState(room.settings?.lightningDuration ?? 0);
  const reportedMatchRef = useRef(null);

  const { meta, settings, teams, players, game, scores, stats } = room;
  const code = meta.code;
  const phase = game?.phase || PHASES.PLACAR_FINAL;
  const isFinal = phase === PHASES.PLACAR_FINAL;
  const isTeams = settings?.mode !== GAME_MODES.FFA;

  const pickTopStat = (statMap) => {
    const entries = Object.entries(statMap || {}).filter(([, v]) => v > 0);
    if (entries.length === 0) return null;
    entries.sort((a, b) => b[1] - a[1]);
    const [uid, value] = entries[0];
    const player = players?.[uid];
    if (!player) return null;
    const team = isTeams && player.teamId ? teams?.[player.teamId] : null;
    return { player, team, value };
  };

  const awards = isFinal
    ? [
        {
          id: 'tips',
          title: 'Mestre das Dicas',
          subtitle: 'Mais cartas acertadas',
          icon: Award,
          color: 'text-emerald-500 bg-emerald-500/15',
          top: pickTopStat(stats?.guessedByPlayer),
          unit: 'acertos',
        },
        {
          id: 'mime',
          title: 'Rei da Mímica',
          subtitle: 'Destaque na Rodada 3',
          icon: Flame,
          color: 'text-[#7C3AED] dark:text-[#C084FC] bg-violet-500/15',
          top: pickTopStat(stats?.guessedInR3ByPlayer),
          unit: 'na R3',
        },
        {
          id: 'lightning',
          title: 'Raio no Relâmpago',
          subtitle: 'Mais acertos relâmpago',
          icon: Zap,
          color: 'text-amber-500 bg-amber-500/15',
          top: pickTopStat(stats?.lightningWinsByPlayer),
          unit: 'acertos',
        },
        {
          id: 'fouls',
          title: 'Campeão das Faltas',
          subtitle: 'Mais deslizes na partida',
          icon: AlertOctagon,
          color: 'text-rose-500 bg-rose-500/15',
          top: pickTopStat(stats?.foulsByPlayer),
          unit: 'faltas',
        },
      ].filter((a) => a.top !== null)
    : [];

  const standings = isTeams
    ? computeTeamTotals(teams, scores)
    : computeFfaTotals(players, scores);
  const tiedLeaderIds = isFinal ? getTiedLeaderIds(standings) : [];
  const hasTie = isFinal && tiedLeaderIds.length > 1;
  const winner = !hasTie && standings.length > 0 ? standings[0] : null;

  useEffect(() => {
    if (isFinal && !hasTie && winner) {
      sound.playFanfare();
      confetti({
        particleCount: 95,
        spread: 75,
        origin: { y: 0.6 },
        colors: ['#6D28D9', '#C084FC', '#10B981', '#FBBF24'],
      });

      const matchId = `saymyname_${code}_${room.meta?.createdAt || 0}_${winner.total}`;
      if (isHost && reportedMatchRef.current !== matchId) {
        reportedMatchRef.current = matchId;
        const activePlayers = Object.values(players || {}).filter((p) => p.role !== 'spectator');
        reportGameResult({
          matchId,
          roomCode: code,
          gameId: 'say-my-name',
          gameName: 'Guess Who',
          winnerLabel: isTeams ? `Equipe ${winner.name}` : winner.name,
          players: activePlayers.map((p) => {
            const pScore = isTeams
              ? standings.find((t) => t.id === p.teamId)?.total || 0
              : standings.find((s) => s.id === p.id)?.total || 0;
            const won = isTeams ? p.teamId === winner.id : p.id === winner.id;
            return {
              uid: p.id,
              name: p.name,
              avatarIcon: p.avatarIcon,
              avatarColor: p.avatarColor,
              score: pScore,
              won,
            };
          }),
        }).catch(() => {});
      }
    }
  }, [isFinal, hasTie, winner?.id]);

  const copy = PHASE_COPY[phase] || PHASE_COPY[PHASES.PLACAR_FINAL];

  const handleNext = async () => {
    setBusy(true);
    try {
      if (isFinal) {
        await returnToLobby(code, players);
      } else {
        await startNextRoundFromScoreboard(code, room);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleStartTiebreaker = async () => {
    setBusy(true);
    try {
      await startLightningRound(code, room, tieDuration, true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      {/* Header / Winner Spotlight */}
      <div className="surface-card p-6 sm:p-8 text-center space-y-4">
        <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-[#E9D5FF] dark:bg-[#6D28D9]/30 text-[#6D28D9] dark:text-[#E9D5FF]">
          <Sparkles className="w-3.5 h-3.5" />
          {copy.badge}
        </span>

        {isFinal && hasTie ? (
          <div className="space-y-4">
            <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-amber-400 to-rose-500 flex items-center justify-center shadow-lg">
              <Zap className="w-9 h-9 text-white" />
            </div>
            <h2 className="font-display font-bold text-3xl sm:text-4xl text-slate-900 dark:text-white">
              Empate no 1º Lugar!
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
              Temos um empate com <strong>{standings[0]?.total} pontos</strong>! Vamos decidir o campeão em uma <strong>Rodada Relâmpago de Desempate</strong>.
            </p>

            {isHost ? (
              <div className="space-y-3 pt-2">
                <div className="space-y-1.5">
                  <span className="text-xs font-extrabold uppercase text-slate-500 flex items-center justify-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    Tempo do Desempate
                  </span>
                  <div className="grid grid-cols-4 gap-1.5 max-w-sm mx-auto">
                    {LIGHTNING_DURATIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setTieDuration(opt.value)}
                        className={`py-2 px-1 rounded-xl text-xs font-bold border-2 ${
                          tieDuration === opt.value
                            ? 'border-amber-500 bg-amber-500 text-white'
                            : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleStartTiebreaker}
                  className="btn-primary px-8 py-4 text-base"
                >
                  <Zap className="w-5 h-5" />
                  Iniciar Rodada Relâmpago de Desempate
                </button>
              </div>
            ) : (
              <p className="text-sm font-bold text-amber-600 dark:text-amber-400">
                Aguardando o anfitrião iniciar o desempate relâmpago...
              </p>
            )}
          </div>
        ) : isFinal && winner ? (
          <div className="space-y-3">
            <div className="w-20 h-20 mx-auto rounded-3xl bg-gradient-to-br from-amber-400 via-yellow-500 to-emerald-500 flex items-center justify-center shadow-xl animate-float-slow">
              <Trophy className="w-10 h-10 text-white" />
            </div>
            <h2 className="font-display font-bold text-3xl sm:text-4xl text-slate-900 dark:text-white">
              {isTeams ? `Equipe Campeã: ${winner.name}!` : `${winner.name} venceu!`}
            </h2>
            {isTeams && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {Object.values(players || {})
                  .filter((p) => p.teamId === winner.id && p.role !== 'spectator')
                  .map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-white/10 text-xs font-bold text-slate-800 dark:text-slate-100"
                    >
                      <AvatarBadge icon={p.avatarIcon} color={p.avatarColor} size="xs" />
                      {p.name}
                    </span>
                  ))}
              </div>
            )}
            <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">
              {winner.total} ponto{winner.total === 1 ? '' : 's'} no total
            </p>
          </div>
        ) : (
          <h2 className="font-display font-bold text-3xl text-slate-900 dark:text-white">
            {copy.title}
          </h2>
        )}
      </div>

      {/* Standings Breakdown Table */}
      <div className="surface-card p-5 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              <th className="py-2.5 pr-3">#</th>
              <th className="py-2.5 pr-3">{isTeams ? 'Equipe' : 'Jogador'}</th>
              <th className="py-2.5 px-2 text-center">R1</th>
              <th className="py-2.5 px-2 text-center">R2</th>
              {isTeams && <th className="py-2.5 px-2 text-center">⚡</th>}
              <th className="py-2.5 px-2 text-center">R3</th>
              {standings.some((s) => (s.breakdown.desempate || 0) > 0) && (
                <th className="py-2.5 px-2 text-center">Desemp.</th>
              )}
              <th className="py-2.5 pl-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 dark:divide-white/5 text-sm">
            {standings.map((item, idx) => {
              const medalColor =
                idx === 0
                  ? 'text-amber-500'
                  : idx === 1
                  ? 'text-slate-400'
                  : idx === 2
                  ? 'text-amber-700'
                  : 'text-slate-400';

              return (
                <tr key={item.id} className={idx === 0 ? 'bg-emerald-500/5' : ''}>
                  <td className="py-3.5 pr-3 font-extrabold">
                    <span className={`inline-flex items-center gap-1 ${medalColor}`}>
                      {idx < 3 ? <Medal className="w-4 h-4" /> : `${idx + 1}º`}
                    </span>
                  </td>
                  <td className="py-3.5 pr-3">
                    <div className="flex items-center gap-2.5">
                      {isTeams ? (
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                      ) : (
                        <AvatarBadge
                          icon={item.avatarIcon}
                          color={item.avatarColor}
                          size="xs"
                          online={item.online}
                        />
                      )}
                      <span className="font-bold text-slate-900 dark:text-white">
                        {item.name}
                      </span>
                    </div>
                  </td>
                  <td className="py-3.5 px-2 text-center tabular-nums text-slate-600 dark:text-slate-300">
                    {item.breakdown.r1}
                  </td>
                  <td className="py-3.5 px-2 text-center tabular-nums text-slate-600 dark:text-slate-300">
                    {item.breakdown.r2}
                  </td>
                  {isTeams && (
                    <td className="py-3.5 px-2 text-center tabular-nums text-amber-600 dark:text-amber-400 font-bold">
                      {item.breakdown.relampago}
                    </td>
                  )}
                  <td className="py-3.5 px-2 text-center tabular-nums text-slate-600 dark:text-slate-300">
                    {item.breakdown.r3}
                  </td>
                  {standings.some((s) => (s.breakdown.desempate || 0) > 0) && (
                    <td className="py-3.5 px-2 text-center tabular-nums text-rose-500 font-bold">
                      {item.breakdown.desempate}
                    </td>
                  )}
                  <td className="py-3.5 pl-3 text-right font-display font-bold text-xl text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {item.total}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Match Individual Highlights / Awards (below Team/Player Podium) */}
      {isFinal && awards.length > 0 && (
        <div className="surface-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#7C3AED] dark:text-[#C084FC]" />
              Destaques da Partida
            </h3>
            {isTeams && (
              <span className="text-[11px] font-semibold text-slate-400">
                Vitória é da equipe • Estatísticas individuais
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {awards.map((award) => {
              const Icon = award.icon;
              return (
                <div
                  key={award.id}
                  className="rounded-2xl p-3.5 bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 space-y-2.5"
                >
                  <div className="flex items-center gap-2">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${award.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                        {award.title}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {award.subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-white/10">
                    <div className="flex items-center gap-2 min-w-0">
                      <AvatarBadge
                        icon={award.top.player.avatarIcon}
                        color={award.top.player.avatarColor}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-xs text-slate-900 dark:text-white truncate">
                          {award.top.player.name}
                        </p>
                        {award.top.team && (
                          <p
                            className="text-[10px] font-extrabold truncate"
                            style={{ color: award.top.team.color }}
                          >
                            {award.top.team.name}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400 shrink-0 tabular-nums">
                      {award.top.value} {award.unit}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Next Action */}
      <div className="flex flex-wrap justify-center gap-3">
        {isHost ? (
          <button
            type="button"
            disabled={busy}
            onClick={handleNext}
            className={`${isFinal ? 'btn-emerald' : 'btn-primary'} px-8 py-4 text-base`}
          >
            {isFinal ? <RotateCcw className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
            {busy ? 'Carregando...' : copy.nextLabel}
          </button>
        ) : (
          <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
            Aguardando o anfitrião avançar...
          </p>
        )}
        {isFinal && (
          <button
            type="button"
            onClick={() => returnToHubLobby(code, isHost)}
            className="btn-lilac px-6 py-4 text-base"
          >
            Voltar ao Lobby do Hub
          </button>
        )}
      </div>
    </div>
  );
}
