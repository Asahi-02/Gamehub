import React, { useState } from 'react';
import {
  Zap,
  Eye,
  EyeOff,
  Play,
  Pause,
  XCircle,
  Clock,
  FastForward,
  Trophy,
} from 'lucide-react';
import AvatarBadge from './AvatarBadge';
import CardDisplay from './CardDisplay';
import TimerRing from './TimerRing';
import { GAME_MODES, LIGHTNING_DURATIONS, PHASES } from '../utils/constants';
import {
  resolveLightningCard,
  skipAbsentPlayer,
  startLightningCardTurn,
  startLightningRound,
  toggleLightningRevealItems,
  togglePauseLightning,
} from '../services/roomService';
import { sound } from '../utils/sound';

export default function LightningScreen({
  room,
  user,
  isHost,
  isActivePlayer,
  secretState,
  serverOffset,
}) {
  const { meta, settings, players, teams, game, turn, lightning } = room;
  const code = meta.code;
  const isPre = game?.phase === PHASES.PRE_RELAMPAGO;
  const isTiebreaker =
    game?.phase === PHASES.DESEMPATE_RELAMPAGO || Boolean(lightning?.isTiebreaker);
  const isTeams = settings?.mode !== GAME_MODES.FFA;

  const [chosenDuration, setChosenDuration] = useState(settings?.lightningDuration ?? 0);
  const [busy, setBusy] = useState(false);

  const activePlayer = players?.[turn?.activePlayerId];
  const currentCard = isActivePlayer ? secretState?.currentCard : null;
  const durationSec = settings?.lightningDuration ?? 0;

  // Eligible guessers: everyone except the reader (and in Tiebreaker, only tied leaders!)
  const tiedIds = game?.tiedLeaderIds || [];
  const allOtherPlayers = Object.values(players || {}).filter(
    (p) => p.id !== turn?.activePlayerId
  );
  const eligibleGuessers = isTiebreaker
    ? allOtherPlayers.filter((p) =>
        isTeams ? tiedIds.includes(p.teamId) : tiedIds.includes(p.id)
      )
    : allOtherPlayers;

  // ==================== PRE-LIGHTNING CONFIG SCREEN ====================
  if (isPre) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-8">
        <div className="surface-card p-6 sm:p-8 text-center space-y-6">
          <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-amber-400 via-[#7C3AED] to-[#10B981] flex items-center justify-center shadow-lg">
            <Zap className="w-9 h-9 text-white" />
          </div>

          <div className="space-y-2">
            <span className="inline-block text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
              Bônus entre Rodadas 2 e 3
            </span>
            <h2 className="font-display font-bold text-3xl text-slate-900 dark:text-white">
              Rodada Relâmpago!
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto">
              Cada jogador receberá 1 carta secreta e lerá em voz alta os <strong>3 itens</strong> (Personalidade, Filmes/TV/Música e Vale Tudo). Todos os outros jogadores competem ao mesmo tempo para adivinhar a <strong>Palavra-Chave</strong> (1 palpite por jogador)!
            </p>
          </div>

          {isHost ? (
            <div className="space-y-4 pt-2">
              <div className="space-y-2">
                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Escolha o tempo por carta desta Rodada Relâmpago
                </label>
                <div className="grid grid-cols-5 gap-1.5 max-w-md mx-auto">
                  {LIGHTNING_DURATIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setChosenDuration(opt.value)}
                      className={`py-2.5 px-1.5 rounded-xl font-bold text-xs border-2 transition-all ${
                        chosenDuration === opt.value
                          ? 'border-emerald-500 bg-emerald-500 text-white'
                          : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Ou digite em segundos (0 = sem limite):
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={600}
                    value={chosenDuration}
                    onChange={(e) =>
                      setChosenDuration(Math.max(0, Math.min(600, Number(e.target.value) || 0)))
                    }
                    className="w-20 rounded-xl bg-slate-50 dark:bg-[#09090B]/80 border border-slate-200 dark:border-white/15 px-2 py-1.5 text-center text-xs font-extrabold text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await startLightningRound(code, room, chosenDuration, false);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="btn-primary w-full sm:w-auto px-8 py-4 text-base"
              >
                <Zap className="w-5 h-5" />
                Iniciar Rodada Relâmpago
              </button>
            </div>
          ) : (
            <p className="text-sm font-bold text-[#7C3AED] dark:text-[#C084FC]">
              Aguardando o anfitrião definir o tempo e iniciar a Rodada Relâmpago...
            </p>
          )}
        </div>
      </div>
    );
  }

  // ==================== ACTIVE LIGHTNING / TIEBREAKER ====================
  const handlePickWinner = async (winnerId) => {
    if (busy) return;
    setBusy(true);
    try {
      if (winnerId) sound.playCorrect();
      else sound.playPass();
      await resolveLightningCard(code, room, winnerId);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-5 space-y-5">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-wider text-white ${
            isTiebreaker
              ? 'bg-gradient-to-r from-amber-500 to-rose-500'
              : 'bg-gradient-to-r from-[#6D28D9] to-[#10B981]'
          }`}
        >
          {isTiebreaker ? <Trophy className="w-3.5 h-3.5" /> : <Zap className="w-3.5 h-3.5" />}
          {isTiebreaker
            ? 'Desempate Relâmpago (Morte Súbita!)'
            : `Rodada Relâmpago • Carta ${(lightning?.cardIndex || 0) + 1} de ${lightning?.totalCards || 1}`}
        </span>

        {durationSec > 0 && (lightning?.status === 'ACTIVE' || lightning?.status === 'PAUSED') && (
          <div className="flex items-center gap-2.5">
            {(isActivePlayer || isHost) && (
              <button
                type="button"
                onClick={() => togglePauseLightning(code, lightning, serverOffset)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold transition-all ${
                  lightning?.status === 'PAUSED'
                    ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                    : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/40'
                }`}
              >
                {lightning?.status === 'PAUSED' ? (
                  <Play className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Pause className="w-3.5 h-3.5" />
                )}
                {lightning?.status === 'PAUSED' ? 'Retomar' : 'Pausar'}
              </button>
            )}
            <TimerRing
              turnEndTime={lightning?.turnEndTime}
              durationSec={durationSec}
              status={lightning?.status}
              pausedRemainingMs={lightning?.pausedRemainingMs}
              serverOffset={serverOffset}
              size="sm"
            />
          </div>
        )}
      </div>

      {/* READER VIEW */}
      {isActivePlayer ? (
        lightning?.status === 'WAITING' ? (
          <div className="surface-card p-6 sm:p-10 text-center space-y-5 max-w-xl mx-auto">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#E9D5FF] dark:bg-[#6D28D9]/30 text-[#6D28D9] dark:text-[#E9D5FF] text-xs font-extrabold uppercase">
              Você é o leitor desta carta!
            </div>
            <h2 className="font-display font-bold text-3xl text-slate-900 dark:text-white">
              Pronto para ler os 3 itens?
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Leia em voz alta a Personalidade, Filmes/TV/Música e Vale Tudo. Não diga a Palavra-Chave — quem acertar primeiro ganha +1 ponto!
            </p>
            <button
              type="button"
              onClick={() => startLightningCardTurn(code, durationSec, serverOffset)}
              className="btn-emerald w-full py-4 text-lg rounded-2xl"
            >
              <Play className="w-5 h-5 fill-current" />
              Revelar Minha Carta Relâmpago
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-6 space-y-3">
              <CardDisplay card={currentCard} lightningMode />

              <button
                type="button"
                onClick={() =>
                  toggleLightningRevealItems(code, currentCard, Boolean(lightning?.revealItems))
                }
                className="btn-lilac w-full text-sm py-3"
              >
                {lightning?.revealItems ? (
                  <>
                    <EyeOff className="w-4 h-4" />
                    Ocultar os 3 itens da tela de todos
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4" />
                    Mostrar os 3 itens na tela de todos (Palavra-Chave oculta)
                  </>
                )}
              </button>
            </div>

            <div className="lg:col-span-6 surface-card p-5 space-y-4">
              <div>
                <h3 className="font-display font-bold text-xl text-slate-900 dark:text-white">
                  Quem acertou a Palavra-Chave?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isTiebreaker
                    ? 'Apenas jogadores das equipes/participantes empatados podem pontuar no desempate.'
                    : 'Cada jogador tem direito a 1 palpite. Clique em quem acertou (+1 pt para a equipe).'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {eligibleGuessers.map((p) => {
                  const team = isTeams && p.teamId ? teams?.[p.teamId] : null;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={busy}
                      onClick={() => handlePickWinner(p.id)}
                      className="flex items-center gap-2.5 p-3 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/20 border-2 border-emerald-500/40 text-left transition-all active:scale-95"
                    >
                      <AvatarBadge icon={p.avatarIcon} color={p.avatarColor} size="sm" />
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-slate-900 dark:text-white truncate">
                          {p.name}
                        </p>
                        {team && (
                          <p
                            className="text-[11px] font-extrabold truncate"
                            style={{ color: team.color }}
                          >
                            {team.name}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => handlePickWinner(null)}
                className="btn-ghost w-full py-3.5 text-rose-600 dark:text-rose-400 border border-rose-500/30"
              >
                <XCircle className="w-4 h-4" />
                Ninguém acertou (Descartar)
              </button>
            </div>
          </div>
        )
      ) : (
        /* SPECTATOR VIEW IN LIGHTNING ROUND */
        <div className="max-w-xl mx-auto surface-card p-6 sm:p-8 text-center space-y-5">
          <div className="flex flex-col items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
              Lendo a carta relâmpago
            </span>
            {activePlayer && (
              <>
                <AvatarBadge
                  icon={activePlayer.avatarIcon}
                  color={activePlayer.avatarColor}
                  size="xl"
                  online={activePlayer.online}
                  ring
                />
                <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                  {activePlayer.name}
                </h2>
              </>
            )}
          </div>

          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            Ouça os 3 itens e tente descobrir a <strong>Palavra-Chave</strong> que conecta todos eles! (1 palpite por jogador)
          </p>

          {/* Optional revealed 3 items (WITHOUT palavra_chave) */}
          {lightning?.revealItems && lightning?.revealedItems ? (
            <CardDisplay card={lightning.revealedItems} lightningMode hideKeyword />
          ) : (
            <div className="rounded-2xl bg-slate-50 dark:bg-white/5 border border-dashed border-slate-300 dark:border-white/15 p-6 text-xs text-slate-500 dark:text-slate-400">
              Escute na chamada de voz! O leitor também pode optar por exibir os 3 itens aqui na tela.
            </div>
          )}
        </div>
      )}

      {/* Host Skip Control */}
      {isHost && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => skipAbsentPlayer(code, room)}
            className="btn-ghost text-xs"
          >
            <FastForward className="w-3.5 h-3.5" />
            Host: Pular carta / leitor ausente
          </button>
        </div>
      )}
    </div>
  );
}
