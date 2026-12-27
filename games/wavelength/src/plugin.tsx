import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Mic, Radio, Sparkles } from 'lucide-react';
import {
  ActionLogFeed,
  CoachBanner,
  getDefaultHouseRules,
  LocalPlayersSetup,
  MatchPodiumCard,
  PassDeviceGate,
  playSfx,
  SyncedTimer,
  useTurnNotification,
  type GameRenderProps,
  type HouseRuleField,
  type HubGamePlugin,
  type HubRoomPlayer,
  type HubTeam,
  type LocalGameRenderProps,
} from '@hub/game-sdk';
import { SpectrumDial } from './components/SpectrumDial';
import {
  applyLockDial,
  applyMoveDial,
  applyNextWavelengthRound,
  applyRevealWavelength,
  applySubmitClue,
  BUILTIN_WAVELENGTH_PACK,
  createWavelengthMatch,
  getCoopRatingLabel,
  type SpectrumPairItem,
  type WavelengthPrivateState,
  type WavelengthPublicState,
  type WavelengthSecretState,
} from './wavelengthEngine';

const HOUSE_RULES_SCHEMA: HouseRuleField[] = [
  {
    key: 'gameMode',
    label: 'Modo de Jogo',
    description: 'Automático usa Equipes com 4+ jogadores em 2+ times.',
    type: 'select',
    defaultValue: 'auto',
    options: [
      { value: 'auto', label: 'Automático' },
      { value: 'teams', label: 'Equipes (Disputa)' },
      { value: 'coop', label: 'Cooperativo (Grupo)' },
    ],
  },
  {
    key: 'targetScore',
    label: 'Meta de Pontos (Equipes)',
    type: 'select',
    defaultValue: 10,
    options: [
      { value: 7, label: '7 pts (Rápido)' },
      { value: 10, label: '10 pts (Clássico)' },
      { value: 15, label: '15 pts (Longo)' },
    ],
  },
  {
    key: 'coopRounds',
    label: 'Rodadas (Cooperativo)',
    type: 'select',
    defaultValue: 7,
    options: [
      { value: 5, label: '5 rodadas' },
      { value: 7, label: '7 rodadas' },
      { value: 10, label: '10 rodadas' },
    ],
  },
  {
    key: 'thematicTag',
    label: 'Tema dos Espectros',
    type: 'select',
    defaultValue: 'todos',
    options: [
      { value: 'todos', label: 'Todos os temas' },
      { value: 'cotidiano', label: 'Cotidiano' },
      { value: 'cultura-pop', label: 'Cultura Pop' },
      { value: 'comida', label: 'Comida' },
      { value: 'opiniao', label: 'Opinião' },
      { value: 'absurdo', label: 'Absurdo' },
    ],
  },
  {
    key: 'deckMode',
    label: 'Origem dos Baralhos',
    type: 'select',
    defaultValue: 'all',
    options: [
      { value: 'all', label: 'Padrão + Custom' },
      { value: 'builtin', label: 'Somente Padrão' },
      { value: 'custom', label: 'Somente Custom' },
    ],
  },
  {
    key: 'turnSeconds',
    label: 'Tempo por Fase',
    type: 'select',
    defaultValue: 0,
    options: [
      { value: 0, label: 'Sem limite' },
      { value: 60, label: '60s' },
      { value: 90, label: '90s' },
      { value: 120, label: '120s' },
    ],
  },
];

const WavelengthOnlineView: React.FC<
  GameRenderProps<WavelengthPublicState, WavelengthPrivateState>
> = ({ room, uid, isHost, isSpectator, publicState, privateState, serverOffset, dispatchAction, returnToLobby }) => {
  const [clueDraft, setClueDraft] = useState('');
  const [localAngle, setLocalAngle] = useState(90);
  const lastEmitRef = useRef(0);
  const prevPhaseRef = useRef<string | null>(null);

  useEffect(() => {
    if (!publicState) return;
    setLocalAngle(publicState.needleAngle);
    if (prevPhaseRef.current !== publicState.phase) {
      if (publicState.phase === 'REVEAL') {
        playSfx((publicState.lastResult?.points || 0) >= 3 ? 'correct' : 'reveal');
      } else if (publicState.phase === 'TEAM_DIAL') {
        playSfx('card');
      }
      prevPhaseRef.current = publicState.phase;
    }
  }, [publicState?.phase, publicState?.needleAngle, publicState?.lastResult?.points]);

  const myPlayer = room.players?.[uid];
  const isPsychic = Boolean(publicState && publicState.psychicId === uid);
  const isTeams = publicState?.mode === 'teams';
  const canMoveDialHook = Boolean(
    publicState &&
      !isSpectator &&
      publicState.phase === 'TEAM_DIAL' &&
      !isPsychic &&
      (!isTeams || myPlayer?.teamId === publicState.activeTeamId || isHost)
  );
  const canOppGuessHook = Boolean(
    publicState &&
      !isSpectator &&
      publicState.phase === 'OPPONENT_SIDE' &&
      isTeams &&
      (myPlayer?.teamId === publicState.opponentTeamId || isHost)
  );
  const isMyTurnHook = Boolean(
    publicState &&
      ((publicState.phase === 'PSYCHIC_CLUE' && isPsychic && !isSpectator) ||
        canMoveDialHook ||
        canOppGuessHook)
  );
  useTurnNotification(isMyTurnHook, 'Sua vez em Sintonia');

  useEffect(() => {
    if (!canMoveDialHook) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const step = e.shiftKey ? 5 : 1;
        const delta = e.key === 'ArrowLeft' ? -step : step;
        const next = Math.max(0, Math.min(180, localAngle + delta));
        setLocalAngle(next);
        lastEmitRef.current = Date.now();
        dispatchAction('MOVE_DIAL', { angle: next });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        dispatchAction('LOCK_DIAL', { angle: localAngle });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canMoveDialHook, localAngle, dispatchAction]);

  if (!publicState) return null;

  const psychic = room.players?.[publicState.psychicId];
  const activeTeam = publicState.teams.find((t) => t.id === publicState.activeTeamId);
  const oppTeam = publicState.teams.find((t) => t.id === publicState.opponentTeamId);

  const canMoveDial = canMoveDialHook;
  const canOppGuess = canOppGuessHook;

  const handleDialChange = (angle: number) => {
    setLocalAngle(angle);
    const now = Date.now();
    if (now - lastEmitRef.current > 220) {
      lastEmitRef.current = now;
      dispatchAction('MOVE_DIAL', { angle });
    }
  };

  const handleDialCommit = (angle: number) => {
    setLocalAngle(angle);
    lastEmitRef.current = Date.now();
    dispatchAction('MOVE_DIAL', { angle });
  };

  if (publicState.phase === 'FINISHED') {
    const entries = isTeams
      ? publicState.teams.map((t) => ({
          id: t.id,
          name: t.name,
          avatarIcon: t.id === 'team_1' ? '💚' : '💜',
          avatarColor: t.color,
          score: publicState.teamScores[t.id] || 0,
        }))
      : Object.values(room.players || {})
          .filter((p) => p.role !== 'spectator')
          .map((p) => ({
            id: p.id,
            name: p.name,
            avatarIcon: p.avatarIcon,
            avatarColor: p.avatarColor,
            score: publicState.coopScore,
            subtitle: 'Pontuação coletiva',
          }));

    const winnerTeam = publicState.teams.find((t) => t.id === publicState.winnerTeamId);
    const winnerLabel = isTeams
      ? publicState.isDraw
        ? 'Empate Épico!'
        : `${winnerTeam?.name || 'Equipe'} Venceu!`
      : getCoopRatingLabel(publicState.coopScore, publicState.coopRounds);

    const payloadPlayers = Object.values(room.players || {})
      .filter((p) => p.role !== 'spectator')
      .map((p) => ({
        uid: p.id,
        name: p.name,
        avatarIcon: p.avatarIcon,
        avatarColor: p.avatarColor,
        score: isTeams ? publicState.teamScores[p.teamId || ''] || 0 : publicState.coopScore,
        won: isTeams ? Boolean(publicState.winnerTeamId && p.teamId === publicState.winnerTeamId) : publicState.coopScore >= publicState.coopRounds * 2,
      }));

    return (
      <MatchPodiumCard
        title={`Sintonia · ${publicState.round} Rodadas`}
        winnerLabel={winnerLabel}
        subtitle={
          isTeams
            ? `Meta de ${publicState.targetScore} pontos atingida!`
            : `Pontuação final do grupo: ${publicState.coopScore} de ${publicState.coopRounds * 4} possíveis.`
        }
        entries={entries}
        scoreSuffix="pts"
        isHost={isHost}
        matchResultPayload={{
          matchId: publicState.matchId,
          roomCode: room.meta.code,
          gameId: 'wavelength',
          gameName: 'Sintonia',
          winnerLabel,
          players: payloadPlayers,
        }}
        onPlayAgain={() => dispatchAction('PLAY_AGAIN')}
        onReturn={returnToLobby}
      />
    );
  }

  const showTarget =
    (isPsychic && typeof privateState?.targetAngle === 'number') ||
    publicState.phase === 'REVEAL';
  const shownAngle =
    publicState.phase === 'REVEAL'
      ? publicState.revealedTargetAngle
      : isPsychic
      ? privateState?.targetAngle ?? null
      : null;

  let bannerTitle = '';
  let bannerDesc = '';
  if (publicState.phase === 'PSYCHIC_CLUE') {
    bannerTitle = isPsychic
      ? 'Você é o Psíquico! Olhe a zona secreta e dê 1 pista.'
      : `${psychic?.name || 'Psíquico'} está observando a escala secreta...`;
    bannerDesc = isPsychic
      ? 'Digite uma palavra/conceito (ou fale na call e clique em Enviar) que caia bem dentro do alvo verde (4 pts)!'
      : 'Aguarde a pista do Psíquico para mover o ponteiro.';
  } else if (publicState.phase === 'TEAM_DIAL') {
    bannerTitle = canMoveDial
      ? 'Arraste o ponteiro para onde a pista se encaixa!'
      : `${activeTeam?.name || 'O grupo'} está debatendo a posição...`;
    bannerDesc = `Pista: "${publicState.clue}"`;
  } else if (publicState.phase === 'OPPONENT_SIDE') {
    bannerTitle = canOppGuess
      ? `${oppTeam?.name || 'Rival'}: o alvo está à Esquerda ou à Direita?`
      : `Aguardando palpite de ${oppTeam?.name || 'time rival'}...`;
    bannerDesc = 'Acertar o lado correto (fora da mosca de 4 pts) garante +1 pt de roubo!';
  } else if (publicState.phase === 'REVEAL') {
    bannerTitle = `${publicState.lastResult?.label || ''} (+${publicState.lastResult?.points || 0} pts)`;
    bannerDesc =
      publicState.lastResult && publicState.lastResult.stealPoints > 0
        ? `${oppTeam?.name || 'Rival'} acertou o lado e roubou +1 pt!`
        : `Alvo real em ${publicState.revealedTargetAngle}° vs ponteiro em ${publicState.needleAngle}°.`;
  }

  return (
    <div className="max-w-5xl mx-auto space-y-2.5 sm:space-y-3">
      <CoachBanner
        stepLabel={`Rodada ${publicState.round}${!isTeams ? ` / ${publicState.coopRounds}` : ''} · ${isTeams ? `Meta ${publicState.targetScore} pts` : 'Cooperativo'}`}
        title={bannerTitle}
        description={bannerDesc}
        tone={publicState.phase === 'REVEAL' ? 'emerald' : publicState.phase === 'OPPONENT_SIDE' ? 'amber' : 'purple'}
        icon={<Radio className="w-4 h-4" />}
        rightSlot={
          publicState.turnSeconds > 0 && publicState.phase !== 'REVEAL' ? (
            <SyncedTimer
              endsAt={publicState.turnEndsAt}
              pausedRemainingMs={publicState.pausedRemainingMs}
              durationSec={publicState.turnSeconds}
              serverOffset={serverOffset}
              compact
            />
          ) : undefined
        }
      />

      {/* Scoreboard Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {isTeams ? (
          publicState.teams.map((t) => {
            const isTurn = t.id === publicState.activeTeamId;
            return (
              <div
                key={t.id}
                className={`rounded-2xl border-2 px-3.5 py-2 flex items-center justify-between transition-all ${
                  isTurn
                    ? 'bg-white dark:bg-[#14141C] shadow-md'
                    : 'bg-slate-50/70 dark:bg-white/[0.03] opacity-85'
                }`}
                style={{ borderColor: isTurn ? t.color : `${t.color}44` }}
              >
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: t.color }} />
                  <p className="font-display font-bold text-sm text-slate-900 dark:text-white leading-none">
                    {t.name}
                    {isTurn && (
                      <span className="ml-2 text-[9px] font-extrabold uppercase text-emerald-600 dark:text-emerald-400">
                        • Vez
                      </span>
                    )}
                  </p>
                </div>
                <span className="font-display font-bold text-xl tabular-nums text-slate-900 dark:text-white">
                  {publicState.teamScores[t.id] || 0}
                  <span className="text-[11px] text-slate-400 font-semibold">/{publicState.targetScore}</span>
                </span>
              </div>
            );
          })
        ) : (
          <div className="sm:col-span-2 rounded-2xl border-2 border-emerald-500/40 bg-white dark:bg-[#14141C] px-4 py-2 flex items-center justify-between">
            <p className="font-display font-bold text-sm">
              Cooperativo · Rodada {publicState.round}/{publicState.coopRounds}
            </p>
            <span className="font-display font-bold text-2xl tabular-nums text-emerald-600 dark:text-emerald-400">
              {publicState.coopScore} <span className="text-xs text-slate-400">pts</span>
            </span>
          </div>
        )}
      </div>

      {/* Main Board */}
      <div className="surface-card p-3 sm:p-4 space-y-3">
        {publicState.clue && (
          <div className="text-center animate-card-enter">
            <span className="inline-block px-3 py-0.5 rounded-full bg-[#E9D5FF] dark:bg-[#6D28D9]/30 text-[#6D28D9] dark:text-[#E9D5FF] text-[10px] font-extrabold uppercase tracking-wider mb-1">
              Pista de {psychic?.name || 'Psíquico'}
            </span>
            <p className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
              “{publicState.clue}”
            </p>
          </div>
        )}

        <SpectrumDial
          leftLabel={publicState.pair.left}
          rightLabel={publicState.pair.right}
          needleAngle={localAngle}
          targetAngle={shownAngle}
          showTarget={showTarget}
          interactive={canMoveDial}
          onChangeAngle={handleDialChange}
          onCommitAngle={handleDialCommit}
        />

        {/* Phase Actions */}
        {publicState.phase === 'PSYCHIC_CLUE' && isPsychic && (
          <div className="max-w-lg mx-auto flex flex-col sm:flex-row gap-2.5 pt-1">
            <input
              type="text"
              maxLength={60}
              value={clueDraft}
              onChange={(e) => setClueDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && clueDraft.trim()) {
                  dispatchAction('SUBMIT_CLUE', { clue: clueDraft });
                  setClueDraft('');
                }
              }}
              placeholder="Digite sua pista (ou deixe vazio se falou na call)..."
              className="flex-1 rounded-2xl bg-slate-50 dark:bg-[#09090B]/80 border border-slate-200 dark:border-white/15 px-4 py-3 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
            />
            <button
              type="button"
              onClick={() => {
                dispatchAction('SUBMIT_CLUE', { clue: clueDraft || 'Dica falada na call 🎙️' });
                setClueDraft('');
              }}
              className="px-5 py-3 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shrink-0 active:scale-[0.98]"
            >
              {clueDraft.trim() ? <Check className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              {clueDraft.trim() ? 'Enviar Pista' : 'Já Falei na Call'}
            </button>
          </div>
        )}

        {publicState.phase === 'TEAM_DIAL' && canMoveDial && (
          <div className="flex flex-col items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => dispatchAction('LOCK_DIAL', { angle: localAngle })}
              className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#059669] text-white font-extrabold text-sm sm:text-base inline-flex items-center gap-2 shadow-lg shadow-emerald-600/25 active:scale-[0.98]"
            >
              <Check className="w-5 h-5" />
              Travar Ponteiro em {localAngle}°
            </button>
            <p className="hidden sm:block text-[11px] text-slate-400">
              Atalhos PC: ←/→ ajusta 1° (Shift ±5°) · Enter trava o ponteiro
            </p>
          </div>
        )}

        {publicState.phase === 'OPPONENT_SIDE' && canOppGuess && (
          <div className="max-w-lg mx-auto grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => dispatchAction('OPPONENT_GUESS', { side: 'LEFT' })}
              className="py-4 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white font-extrabold text-sm sm:text-base inline-flex items-center justify-center gap-2 shadow-lg active:scale-[0.98]"
            >
              <ArrowLeft className="w-5 h-5" />
              Está à Esquerda
            </button>
            <button
              type="button"
              onClick={() => dispatchAction('OPPONENT_GUESS', { side: 'RIGHT' })}
              className="py-4 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#059669] text-white font-extrabold text-sm sm:text-base inline-flex items-center justify-center gap-2 shadow-lg active:scale-[0.98]"
            >
              Está à Direita
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        )}

        {publicState.phase === 'REVEAL' && (
          <div className="flex justify-center pt-1">
            {isHost || isPsychic ? (
              <button
                type="button"
                onClick={() => dispatchAction('NEXT_ROUND')}
                className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white font-extrabold text-sm sm:text-base inline-flex items-center gap-2 shadow-lg active:scale-[0.98]"
              >
                <Sparkles className="w-5 h-5" />
                Próxima Rodada
              </button>
            ) : (
              <p className="text-xs font-bold text-slate-500">
                Aguardando o anfitrião ou Psíquico avançar...
              </p>
            )}
          </div>
        )}
      </div>

      <details className="rounded-2xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10 overflow-hidden">
        <summary className="px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-slate-500 cursor-pointer select-none">
          Histórico de Ações ({(publicState.logs || []).length})
        </summary>
        <div className="p-2 pt-0">
          <ActionLogFeed entries={publicState.logs || []} />
        </div>
      </details>
    </div>
  );
};

const WavelengthLocalView: React.FC<LocalGameRenderProps> = ({ onExit }) => {
  const [rules, setRules] = useState<Record<string, unknown>>(() =>
    getDefaultHouseRules(HOUSE_RULES_SCHEMA)
  );
  const [players, setPlayers] = useState<HubRoomPlayer[]>([]);
  const [pub, setPub] = useState<WavelengthPublicState | null>(null);
  const [secret, setSecret] = useState<WavelengthSecretState | null>(null);
  const [gateConfirmed, setGateConfirmed] = useState(false);
  const [clueDraft, setClueDraft] = useState('');

  useEffect(() => {
    if (!pub || !secret || pub.phase !== 'TEAM_DIAL') return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const step = e.shiftKey ? 5 : 1;
        const delta = e.key === 'ArrowLeft' ? -step : step;
        const next = Math.max(0, Math.min(180, pub.needleAngle + delta));
        setPub(applyMoveDial(pub, next));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const active = pub.teams.find((t) => t.id === pub.activeTeamId);
        const next = applyLockDial(pub, secret, active?.name || 'Grupo');
        if (next.phase === 'REVEAL') playSfx('reveal');
        setPub(next);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pub, secret]);

  const playersMap: Record<string, HubRoomPlayer> = {};
  players.forEach((p) => {
    playersMap[p.id] = p;
  });

  const startGame = (roster: HubRoomPlayer[], teams: HubTeam[]) => {
    setPlayers(roster);
    const snap = createWavelengthMatch(roster, teams, rules, 0);
    setPub(snap.publicState);
    setSecret(snap.secretState);
    setGateConfirmed(false);
    setClueDraft('');
  };

  if (!pub || !secret) {
    return (
      <LocalPlayersSetup
        gameName="Sintonia (Wavelength)"
        tagline="Um aparelho na mesa: o Psíquico olha o alvo protegido, dá a pista, fecha a tela e o time gira o ponteiro!"
        minPlayers={2}
        maxPlayers={10}
        supportsTeams
        houseRulesSchema={HOUSE_RULES_SCHEMA}
        houseRules={rules}
        onChangeHouseRules={setRules}
        onStart={startGame}
        onCancel={onExit}
      />
    );
  }

  const psychic = playersMap[pub.psychicId];
  const isTeams = pub.mode === 'teams';
  const activeTeam = pub.teams.find((t) => t.id === pub.activeTeamId);
  const oppTeam = pub.teams.find((t) => t.id === pub.opponentTeamId);

  if (pub.phase === 'FINISHED') {
    const entries = isTeams
      ? pub.teams.map((t) => ({
          id: t.id,
          name: t.name,
          avatarIcon: t.id === 'team_1' ? '💚' : '💜',
          avatarColor: t.color,
          score: pub.teamScores[t.id] || 0,
        }))
      : players.map((p) => ({
          id: p.id,
          name: p.name,
          avatarIcon: p.avatarIcon,
          avatarColor: p.avatarColor,
          score: pub.coopScore,
        }));
    const winnerTeam = pub.teams.find((t) => t.id === pub.winnerTeamId);
    const winnerLabel = isTeams
      ? pub.isDraw
        ? 'Empate Épico!'
        : `${winnerTeam?.name || 'Equipe'} Venceu!`
      : getCoopRatingLabel(pub.coopScore, pub.coopRounds);

    return (
      <MatchPodiumCard
        title="Sintonia · Modo Local"
        winnerLabel={winnerLabel}
        entries={entries}
        isHost
        isLocal
        onPlayAgain={() => startGame(players, pub.teams)}
        onReturn={onExit}
      />
    );
  }

  if (pub.phase === 'PSYCHIC_CLUE' && !gateConfirmed) {
    return (
      <PassDeviceGate
        playerName={psychic?.name || 'Psíquico'}
        avatarIcon={psychic?.avatarIcon}
        avatarColor={psychic?.avatarColor}
        roleLabel={`Psíquico · Rodada ${pub.round}`}
        instruction="Somente o Psíquico pode ver a abertura secreta do arco!"
        ctaLabel={`Sou ${psychic?.name || 'Psíquico'} — Ver Zona Secreta`}
        onConfirm={() => {
          playSfx('card');
          setGateConfirmed(true);
        }}
      />
    );
  }

  const showTarget = pub.phase === 'PSYCHIC_CLUE' || pub.phase === 'REVEAL';

  return (
    <div className="max-w-4xl mx-auto space-y-2.5 sm:space-y-3">
      <CoachBanner
        stepLabel={`Modo Local · Rodada ${pub.round}${!isTeams ? ` / ${pub.coopRounds}` : ''}`}
        title={
          pub.phase === 'PSYCHIC_CLUE'
            ? `Vez de ${psychic?.name}: dê 1 pista e esconda o alvo!`
            : pub.phase === 'TEAM_DIAL'
            ? `${activeTeam?.name || 'Grupo'}: mova o ponteiro!`
            : pub.phase === 'OPPONENT_SIDE'
            ? `${oppTeam?.name || 'Rival'}: Esquerda ou Direita?`
            : `${pub.lastResult?.label || ''} (+${pub.lastResult?.points || 0} pts)`
        }
        description={
          pub.phase === 'PSYCHIC_CLUE'
            ? 'Depois de clicar em Fechar & Passar, o alvo some da tela.'
            : `Pista: "${pub.clue}"`
        }
        tone={pub.phase === 'REVEAL' ? 'emerald' : 'purple'}
      />

      <div className="grid grid-cols-2 gap-3">
        {isTeams ? (
          pub.teams.map((t) => (
            <div
              key={t.id}
              className="rounded-2xl border-2 px-4 py-2.5 flex items-center justify-between bg-white dark:bg-[#14141C]"
              style={{ borderColor: `${t.color}88` }}
            >
              <span className="font-display font-bold text-sm">{t.name}</span>
              <span className="font-display font-bold text-xl tabular-nums">
                {pub.teamScores[t.id] || 0}/{pub.targetScore}
              </span>
            </div>
          ))
        ) : (
          <div className="col-span-2 rounded-2xl border border-emerald-500/40 px-4 py-2.5 flex items-center justify-between bg-white dark:bg-[#14141C]">
            <span className="font-bold text-sm">Pontuação do Grupo</span>
            <span className="font-display font-bold text-2xl text-emerald-600 dark:text-emerald-400">
              {pub.coopScore} pts
            </span>
          </div>
        )}
      </div>

      <div className="rounded-3xl bg-white/95 dark:bg-[#14141C]/95 border border-slate-200 dark:border-white/10 p-3 sm:p-4 space-y-3 shadow-sm">
        <SpectrumDial
          leftLabel={pub.pair.left}
          rightLabel={pub.pair.right}
          needleAngle={pub.needleAngle}
          targetAngle={showTarget ? secret.targetAngle : null}
          showTarget={showTarget}
          interactive={pub.phase === 'TEAM_DIAL'}
          onChangeAngle={(angle) => setPub(applyMoveDial(pub, angle))}
          onCommitAngle={(angle) => setPub(applyMoveDial(pub, angle))}
        />

        {pub.phase === 'PSYCHIC_CLUE' && (
          <div className="max-w-lg mx-auto flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              maxLength={60}
              value={clueDraft}
              onChange={(e) => setClueDraft(e.target.value)}
              placeholder="Escreva a pista (ou fale em voz alta)..."
              className="flex-1 rounded-2xl bg-slate-50 dark:bg-[#09090B]/80 border border-slate-200 dark:border-white/15 px-4 py-3 text-sm font-bold"
            />
            <button
              type="button"
              onClick={() => {
                playSfx('card');
                setPub(applySubmitClue(pub, clueDraft, psychic?.name || 'Psíquico', 0));
                setClueDraft('');
              }}
              className="px-5 py-3 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white font-bold text-sm shrink-0"
            >
              Fechar Alvo & Passar
            </button>
          </div>
        )}

        {pub.phase === 'TEAM_DIAL' && (
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const next = applyLockDial(pub, secret, activeTeam?.name || 'Grupo');
                if (next.phase === 'REVEAL') playSfx('reveal');
                setPub(next);
              }}
              className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#059669] text-white font-extrabold text-sm shadow-lg"
            >
              Travar Ponteiro em {pub.needleAngle}°
            </button>
            <p className="hidden sm:block text-[11px] text-slate-400">
              Atalhos PC: ←/→ ajusta 1° (Shift ±5°) · Enter trava o ponteiro
            </p>
          </div>
        )}

        {pub.phase === 'OPPONENT_SIDE' && (
          <div className="max-w-lg mx-auto grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                playSfx('reveal');
                setPub(applyRevealWavelength(pub, secret, 'LEFT'));
              }}
              className="py-4 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white font-extrabold text-sm inline-flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-5 h-5" /> Esquerda
            </button>
            <button
              type="button"
              onClick={() => {
                playSfx('reveal');
                setPub(applyRevealWavelength(pub, secret, 'RIGHT'));
              }}
              className="py-4 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#059669] text-white font-extrabold text-sm inline-flex items-center justify-center gap-2"
            >
              Direita <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        )}

        {pub.phase === 'REVEAL' && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => {
                const snap = applyNextWavelengthRound(pub, secret, playersMap, rules, 0);
                setPub(snap.publicState);
                setSecret(snap.secretState);
                setGateConfirmed(false);
              }}
              className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white font-extrabold text-sm inline-flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" /> Próxima Rodada
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export const wavelengthPlugin: HubGamePlugin<
  WavelengthPublicState,
  WavelengthPrivateState,
  WavelengthSecretState
> = {
  id: 'wavelength',
  manifest: {
    id: 'wavelength',
    name: 'Sintonia',
    tagline: 'Escala mental, empatia e leitura do grupo',
    description:
      'Inspirado em Wavelength: o Psíquico vê a zona secreta de 2, 3 e 4 pontos e dá uma dica. O time gira o ponteiro e o rival tenta roubar apostando esquerda ou direita!',
    minPlayers: 2,
    maxPlayers: 10,
    avgDuration: '15–25 min',
    accentGradient: 'from-[#6D28D9] via-[#C084FC] to-[#10B981]',
    badgeText: 'Sintonia',
    path: '/games/wavelength/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'party',
    supportsTeams: true,
    supportsLocalMode: true,
    quickRules: [
      'Apenas o Psíquico vê a abertura secreta no arco semicircular (zonas de 2, 3 e 4 pontos).',
      'O Psíquico dá 1 dica na escala entre os dois extremos opostos.',
      'O time arrasta o ponteiro e trava a posição. No modo Equipes, o rival aposta Esquerda ou Direita.',
      'Na Mosca vale 4 pts (sem roubo rival!). Acertar o lado fora da mosca rende +1 pt para o rival.',
    ],
  },
  houseRulesSchema: HOUSE_RULES_SCHEMA,
  deckConfig: {
    gameId: 'wavelength',
    gameName: 'Sintonia',
    itemLabel: 'Par de Espectros',
    requiredFields: ['left', 'right'],
    builtInPacks: [BUILTIN_WAVELENGTH_PACK],
    sampleTemplate: {
      meta: {
        id: 'meu_sintonia',
        name: 'Meu Baralho de Sintonia',
        language: 'pt-BR',
        rating: 'leve',
        tags: ['custom'],
      },
      items: [
        { id: 'ex_1', left: 'Ótima Desculpa', right: 'Desculpa Furada', tags: ['opiniao'], rating: 'leve' },
        { id: 'ex_2', left: 'Vilão Raiz', right: 'Vilão Nutella', tags: ['cultura-pop'], rating: 'leve' },
      ],
    },
    fields: [
      { key: 'left', label: 'Extremo Esquerdo', type: 'text', placeholder: 'Ex.: Quente', required: true },
      { key: 'right', label: 'Extremo Direito', type: 'text', placeholder: 'Ex.: Frio', required: true },
      {
        key: 'tags',
        label: 'Tema',
        type: 'select',
        options: [
          { value: 'cotidiano', label: 'Cotidiano' },
          { value: 'cultura-pop', label: 'Cultura Pop' },
          { value: 'comida', label: 'Comida' },
          { value: 'opiniao', label: 'Opinião' },
          { value: 'absurdo', label: 'Absurdo' },
        ],
      },
    ],
  },
  async init({ players, teams, houseRules, serverOffset, setState }) {
    const snap = createWavelengthMatch(players, teams, houseRules, serverOffset);
    await setState(snap);
  },
  async onAction(ctx, action) {
    const { room, publicState, secretState, serverOffset } = ctx;
    if (!secretState) return;
    const senderName = room.players?.[action.senderId]?.name || 'Jogador';
    const isHost = room.meta.hostId === action.senderId;
    const rules = room.houseRules?.wavelength || {};

    switch (action.type) {
      case 'SUBMIT_CLUE': {
        if (action.senderId !== publicState.psychicId && !isHost) return;
        const clue = String(action.payload?.clue || '');
        await ctx.updatePublic(applySubmitClue(publicState, clue, senderName, serverOffset));
        break;
      }
      case 'MOVE_DIAL': {
        const angle = Number(action.payload?.angle ?? 90);
        await ctx.updatePublic(applyMoveDial(publicState, angle));
        break;
      }
      case 'LOCK_DIAL': {
        if (action.senderId === publicState.psychicId && !isHost) return;
        const angle = Number(action.payload?.angle ?? publicState.needleAngle);
        const withAngle = applyMoveDial(publicState, angle);
        await ctx.updatePublic(applyLockDial(withAngle, secretState, senderName));
        break;
      }
      case 'OPPONENT_GUESS': {
        if (publicState.phase !== 'OPPONENT_SIDE') return;
        const side = action.payload?.side === 'LEFT' ? 'LEFT' : 'RIGHT';
        await ctx.updatePublic(applyRevealWavelength(publicState, secretState, side));
        break;
      }
      case 'NEXT_ROUND': {
        if (publicState.phase !== 'REVEAL') return;
        if (!isHost && action.senderId !== publicState.psychicId) return;
        const snap = applyNextWavelengthRound(publicState, secretState, room.players, rules, serverOffset);
        await ctx.updateSecret(snap.secretState);
        await ctx.updateAllPrivate(snap.privateByPlayer);
        await ctx.updatePublic(snap.publicState);
        break;
      }
      case 'TOGGLE_PAUSE': {
        if (!isHost) return;
        if (typeof publicState.pausedRemainingMs === 'number') {
          await ctx.updatePublic({
            ...publicState,
            turnEndsAt: Date.now() + serverOffset + publicState.pausedRemainingMs,
            pausedRemainingMs: null,
          });
        } else if (publicState.turnEndsAt) {
          const rem = Math.max(0, publicState.turnEndsAt - (Date.now() + serverOffset));
          await ctx.updatePublic({
            ...publicState,
            turnEndsAt: null,
            pausedRemainingMs: rem,
          });
        }
        break;
      }
      case 'PLAY_AGAIN': {
        if (!isHost) return;
        const players = Object.values(room.players || {}).filter((p) => p.role !== 'spectator');
        const teams = Object.values(room.teams || {});
        const snap = createWavelengthMatch(players, teams, rules, serverOffset);
        await ctx.updateSecret(snap.secretState);
        await ctx.updateAllPrivate(snap.privateByPlayer);
        await ctx.updatePublic(snap.publicState);
        break;
      }
    }
  },
  render: WavelengthOnlineView,
  renderLocal: WavelengthLocalView,
};

export default wavelengthPlugin;
