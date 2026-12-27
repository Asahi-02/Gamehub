import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  EyeOff,
  Flame,
  HelpCircle,
  Send,
  SkipForward,
  Sparkles,
  X,
} from 'lucide-react';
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
  type LocalGameRenderProps,
} from '@hub/game-sdk';
import {
  applyConfirmCluesJO,
  applyForceReviewJO,
  applyNextRoundJO,
  applyOverrideAcceptJO,
  applyResolveGuessJO,
  applySubmitClueJO,
  applyToggleCancelClueJO,
  BUILTIN_JUST_ONE_PACK,
  createJustOneMatch,
  getJustOneScoreLabel,
  type JustOnePrivateState,
  type JustOnePublicState,
  type JustOneSecretState,
} from './justOneEngine';

const HOUSE_RULES_SCHEMA: HouseRuleField[] = [
  {
    key: 'totalCards',
    label: 'Cartas no Monte',
    type: 'select',
    defaultValue: 13,
    options: [
      { value: 8, label: '8 cartas (Rápido)' },
      { value: 13, label: '13 cartas (Clássico)' },
      { value: 15, label: '15 cartas (Maratona)' },
    ],
  },
  {
    key: 'wrongPenalty',
    label: 'Erro descarta +1 carta extra',
    description: 'Regra oficial do jogo de mesa.',
    type: 'boolean',
    defaultValue: true,
  },
  {
    key: 'autoCancelIdentical',
    label: 'Pré-anular dicas idênticas',
    description: 'Marca automaticamente palavras iguais ou parecidas com a secreta.',
    type: 'boolean',
    defaultValue: true,
  },
  {
    key: 'thematicTag',
    label: 'Categoria',
    type: 'select',
    defaultValue: 'todos',
    options: [
      { value: 'todos', label: 'Todas' },
      { value: 'cultura-pop', label: 'Cultura Pop' },
      { value: 'lugares', label: 'Lugares' },
      { value: 'objetos', label: 'Objetos' },
      { value: 'animais-natureza', label: 'Animais & Natureza' },
      { value: 'conceitos', label: 'Conceitos' },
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
    label: 'Cronômetro por Fase',
    type: 'select',
    defaultValue: 0,
    options: [
      { value: 0, label: 'Sem limite' },
      { value: 45, label: '45s' },
      { value: 60, label: '60s' },
      { value: 90, label: '90s' },
    ],
  },
];

const JustOneOnlineView: React.FC<
  GameRenderProps<JustOnePublicState, JustOnePrivateState>
> = ({ room, uid, isHost, isSpectator, publicState, privateState, serverOffset, dispatchAction, returnToLobby }) => {
  const [clueInputs, setClueInputs] = useState<Record<string, string>>({});
  const [guessInput, setGuessInput] = useState('');
  const prevPhaseRef = useRef<string | null>(null);

  useEffect(() => {
    if (!publicState) return;
    if (prevPhaseRef.current !== publicState.phase) {
      if (publicState.phase === 'GUESSING') playSfx('reveal');
      if (publicState.phase === 'ROUND_RESULT') {
        playSfx(
          publicState.lastOutcome?.status === 'CORRECT'
            ? 'correct'
            : publicState.lastOutcome?.status === 'WRONG'
            ? 'wrong'
            : 'card'
        );
      }
      if (publicState.phase === 'WRITE_CLUES') {
        setClueInputs({});
        setGuessInput('');
      }
      prevPhaseRef.current = publicState.phase;
    }
  }, [publicState?.phase, publicState?.lastOutcome?.status]);

  const isGuesserHook = Boolean(publicState && publicState.guesserId === uid);
  const isMyTurnJO = Boolean(
    publicState &&
      !isSpectator &&
      ((publicState.phase === 'GUESSING' && isGuesserHook) ||
        (publicState.phase === 'WRITE_CLUES' && !isGuesserHook))
  );
  useTurnNotification(isMyTurnJO, 'Sua vez em Só Uma');

  if (!publicState) return null;

  const guesser = room.players?.[publicState.guesserId];
  const isGuesser = isGuesserHook;
  const activePlayers = Object.values(room.players || {}).filter((p) => p.role !== 'spectator');

  if (publicState.phase === 'FINISHED') {
    const rating = getJustOneScoreLabel(publicState.score, publicState.totalCards);
    return (
      <MatchPodiumCard
        title={`Só Uma · ${publicState.totalCards} Cartas`}
        winnerLabel={rating}
        subtitle={`Acertos: ${publicState.score} · Erros: ${publicState.wrongCount} · Passadas: ${publicState.passedCount}`}
        entries={activePlayers.map((p) => ({
          id: p.id,
          name: p.name,
          avatarIcon: p.avatarIcon,
          avatarColor: p.avatarColor,
          score: publicState.score,
          subtitle: 'Pontuação cooperativa',
        }))}
        scoreSuffix={`/${publicState.totalCards}`}
        isHost={isHost}
        matchResultPayload={{
          matchId: publicState.matchId,
          roomCode: room.meta.code,
          gameId: 'just-one',
          gameName: 'Só Uma',
          winnerLabel: `${rating} (${publicState.score}/${publicState.totalCards})`,
          players: activePlayers.map((p) => ({
            uid: p.id,
            name: p.name,
            avatarIcon: p.avatarIcon,
            avatarColor: p.avatarColor,
            score: publicState.score,
            won: publicState.score >= Math.ceil(publicState.totalCards * 0.65),
          })),
        }}
        onPlayAgain={() => dispatchAction('PLAY_AGAIN')}
        onReturn={returnToLobby}
      />
    );
  }

  const mySlots = privateState?.mySlots || [];
  const reviewClues = privateState?.reviewClues || [];

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <CoachBanner
        stepLabel={`Carta ${publicState.round} · ${publicState.remainingCards} restantes no monte`}
        title={
          publicState.phase === 'WRITE_CLUES'
            ? isGuesser
              ? 'Você é o Adivinhador! Aguarde as dicas.'
              : 'Escreva 1 única palavra de dica!'
            : publicState.phase === 'REVIEW_DUPLICATES'
            ? isGuesser
              ? 'Os ajudantes estão eliminando dicas repetidas...'
              : 'Revisão: clique nas dicas iguais ou inválidas!'
            : publicState.phase === 'GUESSING'
            ? isGuesser
              ? 'Sua vez! Qual é a palavra secreta?'
              : `Aguardando palpite de ${guesser?.name || 'Adivinhador'}...`
            : publicState.lastOutcome?.status === 'CORRECT'
            ? `Acertaram! Era "${publicState.lastOutcome.secretWord}"!`
            : publicState.lastOutcome?.status === 'PASSED'
            ? `Passaram "${publicState.lastOutcome.secretWord}"`
            : `Não foi dessa vez... Era "${publicState.lastOutcome?.secretWord}"`
        }
        description={
          publicState.phase === 'WRITE_CLUES'
            ? isGuesser
              ? 'Não espie — dicas iguais serão anuladas antes de chegarem até você.'
              : 'Apenas 1 palavra! Dicas iguais às dos amigos se anulam automaticamente.'
            : publicState.phase === 'REVIEW_DUPLICATES'
            ? isGuesser
              ? 'Em instantes as dicas válidas vão virar na sua tela.'
              : 'Marque em vermelho qualquer palavra idêntica, derivada ou parecida demais.'
            : `Categoria: ${publicState.category}`
        }
        tone={
          publicState.phase === 'ROUND_RESULT'
            ? publicState.lastOutcome?.status === 'CORRECT'
              ? 'emerald'
              : 'amber'
            : 'purple'
        }
        icon={<HelpCircle className="w-4 h-4" />}
        rightSlot={
          publicState.turnSeconds > 0 &&
          (publicState.phase === 'WRITE_CLUES' || publicState.phase === 'GUESSING') ? (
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

      {/* Score strip */}
      <div className="grid grid-cols-3 gap-2.5 text-center">
        <div className="rounded-2xl bg-emerald-500/12 border border-emerald-500/30 py-2.5 px-3">
          <p className="text-[10px] font-extrabold uppercase text-emerald-700 dark:text-emerald-300">
            Acertos
          </p>
          <p className="font-display font-bold text-2xl tabular-nums text-emerald-700 dark:text-emerald-300">
            {publicState.score}
          </p>
        </div>
        <div className="rounded-2xl bg-violet-500/12 border border-violet-500/30 py-2.5 px-3">
          <p className="text-[10px] font-extrabold uppercase text-[#6D28D9] dark:text-[#C084FC]">
            Restantes
          </p>
          <p className="font-display font-bold text-2xl tabular-nums text-[#6D28D9] dark:text-[#C084FC]">
            {publicState.remainingCards}
          </p>
        </div>
        <div className="rounded-2xl bg-rose-500/12 border border-rose-500/30 py-2.5 px-3">
          <p className="text-[10px] font-extrabold uppercase text-rose-600 dark:text-rose-300">
            Erros
          </p>
          <p className="font-display font-bold text-2xl tabular-nums text-rose-600 dark:text-rose-300">
            {publicState.wrongCount}
          </p>
        </div>
      </div>

      {/* Main Card Surface */}
      <div className="surface-card p-5 sm:p-6 space-y-5">
        {/* Secret word banner (NEVER visible to guesser until ROUND_RESULT) */}
        {!isGuesser && !isSpectator && privateState?.secretWord && publicState.phase !== 'ROUND_RESULT' && (
          <div className="rounded-3xl bg-gradient-to-br from-[#6D28D9] via-[#7C3AED] to-[#10B981] p-5 text-center text-white shadow-lg animate-card-enter">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-white/80">
              Palavra Secreta · {privateState.category}
            </p>
            <p className="font-display font-bold text-3xl sm:text-5xl mt-1 tracking-tight">
              {privateState.secretWord}
            </p>
          </div>
        )}

        {/* Phase: WRITE_CLUES */}
        {publicState.phase === 'WRITE_CLUES' && (
          <div className="space-y-4">
            {!isGuesser && !isSpectator && mySlots.length > 0 && (
              <div className="space-y-2.5 max-w-md mx-auto">
                {mySlots.map((slotId, i) => {
                  const sent = publicState.submittedSlotIds.includes(slotId);
                  return (
                    <div key={slotId} className="flex gap-2">
                      <input
                        type="text"
                        disabled={sent}
                        maxLength={24}
                        value={clueInputs[slotId] || ''}
                        onChange={(e) =>
                          setClueInputs((prev) => ({
                            ...prev,
                            [slotId]: e.target.value.replace(/\s+/g, ''),
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && (clueInputs[slotId] || '').trim()) {
                            playSfx('card');
                            dispatchAction('SUBMIT_CLUE', { slotId, text: clueInputs[slotId] });
                          }
                        }}
                        placeholder={
                          sent
                            ? 'Dica enviada!'
                            : mySlots.length > 1
                            ? `Sua dica #${i + 1} (1 palavra)...`
                            : 'Digite 1 palavra de dica...'
                        }
                        className="flex-1 rounded-2xl bg-slate-50 dark:bg-[#09090B]/80 border border-slate-200 dark:border-white/15 px-4 py-3 text-base font-bold disabled:opacity-50"
                      />
                      <button
                        type="button"
                        disabled={sent || !(clueInputs[slotId] || '').trim()}
                        onClick={() => {
                          playSfx('card');
                          dispatchAction('SUBMIT_CLUE', { slotId, text: clueInputs[slotId] });
                        }}
                        className="px-4 py-3 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#059669] text-white font-bold text-sm disabled:opacity-40 inline-flex items-center gap-1.5"
                      >
                        {sent ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                        {sent ? 'Enviada' : 'Enviar'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Face-down clue status cards */}
            <div className="flex flex-wrap justify-center gap-2.5 pt-1">
              {publicState.requiredSlots.map((slot) => {
                const done = publicState.submittedSlotIds.includes(slot.slotId);
                return (
                  <div
                    key={slot.slotId}
                    className={`px-4 py-3 rounded-2xl border-2 text-xs font-extrabold transition-all ${
                      done
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-white/5 border-dashed border-slate-300 dark:border-white/15 text-slate-400'
                    }`}
                  >
                    {done ? `✅ ${slot.authorName}` : `✍️ ${slot.authorName}`}
                  </div>
                );
              })}
            </div>

            {isHost && publicState.submittedSlotIds.length > 0 && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => dispatchAction('FORCE_REVIEW')}
                  className="text-xs font-bold text-slate-500 hover:text-[#7C3AED] underline"
                >
                  Avançar para revisão agora
                </button>
              </div>
            )}
          </div>
        )}

        {/* Phase: REVIEW_DUPLICATES */}
        {publicState.phase === 'REVIEW_DUPLICATES' && (
          <div className="space-y-4">
            {isGuesser || isSpectator ? (
              <div className="py-8 text-center space-y-2 text-slate-500">
                <EyeOff className="w-10 h-10 mx-auto text-[#7C3AED] dark:text-[#C084FC]" />
                <p className="font-bold text-sm">
                  Aguardando os ajudantes eliminarem dicas duplicadas...
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {reviewClues.map((clue) => (
                    <button
                      key={clue.slotId}
                      type="button"
                      onClick={() => dispatchAction('TOGGLE_CANCEL_CLUE', { slotId: clue.slotId })}
                      className={`text-left p-4 rounded-2xl border-2 transition-all active:scale-[0.98] ${
                        clue.cancelled
                          ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-500/60 line-through opacity-80'
                          : 'bg-white dark:bg-[#09090B]/60 border-emerald-500/50 shadow-sm'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase">
                        <span className="text-slate-500">{clue.authorName}</span>
                        <span className={clue.cancelled ? 'text-rose-500' : 'text-emerald-600'}>
                          {clue.cancelled ? 'ANULADA' : 'VÁLIDA'}
                        </span>
                      </div>
                      <p className="font-display font-bold text-2xl mt-1 text-slate-900 dark:text-white">
                        {clue.text}
                      </p>
                      {clue.autoFlagReason && (
                        <span className="inline-flex items-center gap-1 mt-1.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                          <Flame className="w-3 h-3" /> {clue.autoFlagReason}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => dispatchAction('CONFIRM_CLUES')}
                    className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white font-extrabold text-sm inline-flex items-center gap-2 shadow-lg active:scale-[0.98]"
                  >
                    <CheckCircle2 className="w-5 h-5" />
                    Confirmar Dicas Válidas & Revelar
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Phase: GUESSING */}
        {publicState.phase === 'GUESSING' && (
          <div className="space-y-5">
            <div className="flex flex-wrap justify-center gap-3">
              {publicState.visibleClues.map((c, idx) => (
                <div
                  key={c.slotId}
                  className="animate-card-flip px-5 py-4 rounded-2xl bg-gradient-to-br from-white to-slate-50 dark:from-[#1D1D28] dark:to-[#14141C] border-2 border-[#7C3AED]/45 shadow-md text-center min-w-[125px]"
                  style={{ animationDelay: `${idx * 90}ms` }}
                >
                  <p className="text-[10px] font-extrabold uppercase text-slate-400">
                    {c.authorName}
                  </p>
                  <p className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white mt-0.5">
                    {c.text}
                  </p>
                </div>
              ))}
              {Array.from({ length: publicState.cancelledCount }).map((_, idx) => (
                <div
                  key={`c_${idx}`}
                  className="px-5 py-4 rounded-2xl bg-rose-500/10 border-2 border-dashed border-rose-500/40 text-center min-w-[125px] flex flex-col justify-center"
                >
                  <Flame className="w-4 h-4 text-rose-500 mx-auto" />
                  <p className="text-[11px] font-extrabold text-rose-500 mt-1">ANULADA</p>
                </div>
              ))}
            </div>

            {isGuesser && (
              <div className="max-w-md mx-auto space-y-2.5">
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={40}
                    value={guessInput}
                    onChange={(e) => setGuessInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && guessInput.trim()) {
                        dispatchAction('SUBMIT_GUESS', { guess: guessInput });
                      }
                    }}
                    placeholder="Seu palpite final..."
                    className="flex-1 rounded-2xl bg-slate-50 dark:bg-[#09090B]/80 border border-slate-200 dark:border-white/15 px-4 py-3 text-base font-bold"
                  />
                  <button
                    type="button"
                    disabled={!guessInput.trim()}
                    onClick={() => dispatchAction('SUBMIT_GUESS', { guess: guessInput })}
                    className="px-5 py-3 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#059669] text-white font-extrabold text-sm disabled:opacity-45"
                  >
                    Chutar!
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => dispatchAction('PASS_CARD')}
                  className="w-full py-2.5 rounded-2xl bg-slate-100 dark:bg-white/10 text-xs font-bold text-slate-600 dark:text-slate-300 inline-flex items-center justify-center gap-1.5"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Passar Carta (sem penalidade)
                </button>
              </div>
            )}
          </div>
        )}

        {/* Phase: ROUND_RESULT */}
        {publicState.phase === 'ROUND_RESULT' && publicState.lastOutcome && (
          <div className="space-y-4 text-center">
            <div className="rounded-3xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 p-5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                A palavra secreta era
              </p>
              <p className="font-display font-bold text-4xl text-slate-900 dark:text-white mt-1">
                {publicState.lastOutcome.secretWord}
              </p>
              {publicState.lastOutcome.guess && (
                <p className="text-sm font-semibold text-slate-500 mt-1">
                  Palpite de {guesser?.name}: “{publicState.lastOutcome.guess}”
                </p>
              )}
            </div>

            <div className="flex flex-wrap justify-center gap-2.5">
              {publicState.lastOutcome.allClues.map((c) => (
                <div
                  key={c.slotId}
                  className={`px-3.5 py-2 rounded-2xl border text-xs font-bold ${
                    c.cancelled
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-500 line-through'
                      : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {c.authorName}: {c.text}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              {publicState.lastOutcome.status !== 'CORRECT' && (!isGuesser || isHost) && (
                <button
                  type="button"
                  onClick={() => dispatchAction('OVERRIDE_ACCEPT')}
                  className="px-5 py-3 rounded-2xl bg-[#E9D5FF] dark:bg-[#C084FC]/20 text-[#5B21B6] dark:text-[#E9D5FF] font-bold text-xs sm:text-sm inline-flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" /> Aceitar Grafia / Sinônimo (+1 pt)
                </button>
              )}
              {isHost && (
                <button
                  type="button"
                  onClick={() => dispatchAction('NEXT_ROUND')}
                  className="px-7 py-3 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white font-extrabold text-sm inline-flex items-center gap-2 shadow-lg"
                >
                  <Sparkles className="w-4 h-4" />
                  {publicState.remainingCards > 0 ? 'Próxima Carta' : 'Ver Resultado Final'}
                </button>
              )}
            </div>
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

const JustOneLocalView: React.FC<LocalGameRenderProps> = ({ onExit }) => {
  const [rules, setRules] = useState<Record<string, unknown>>(() =>
    getDefaultHouseRules(HOUSE_RULES_SCHEMA)
  );
  const [players, setPlayers] = useState<HubRoomPlayer[]>([]);
  const [pub, setPub] = useState<JustOnePublicState | null>(null);
  const [secret, setSecret] = useState<JustOneSecretState | null>(null);
  const [writeIdx, setWriteIdx] = useState(0);
  const [gateOpen, setGateOpen] = useState(false);
  const [draft, setDraft] = useState('');

  const startGame = (roster: HubRoomPlayer[]) => {
    setPlayers(roster);
    const snap = createJustOneMatch(roster, rules, 0);
    setPub(snap.publicState);
    setSecret(snap.secretState);
    setWriteIdx(0);
    setGateOpen(false);
    setDraft('');
  };

  if (!pub || !secret) {
    return (
      <LocalPlayersSetup
        gameName="Só Uma (Just One)"
        tagline="Passe o aparelho para cada ajudante escrever 1 dica sem o Adivinhador espiar!"
        minPlayers={2}
        maxPlayers={10}
        houseRulesSchema={HOUSE_RULES_SCHEMA}
        houseRules={rules}
        onChangeHouseRules={setRules}
        onStart={(roster) => startGame(roster)}
        onCancel={onExit}
      />
    );
  }

  const guesser = players.find((p) => p.id === pub.guesserId);

  if (pub.phase === 'FINISHED') {
    return (
      <MatchPodiumCard
        title="Só Uma · Modo Local"
        winnerLabel={getJustOneScoreLabel(pub.score, pub.totalCards)}
        subtitle={`Acertos: ${pub.score} · Erros: ${pub.wrongCount} · Passadas: ${pub.passedCount}`}
        entries={players.map((p) => ({
          id: p.id,
          name: p.name,
          avatarIcon: p.avatarIcon,
          avatarColor: p.avatarColor,
          score: pub.score,
        }))}
        scoreSuffix={`/${pub.totalCards}`}
        isHost
        isLocal
        onPlayAgain={() => startGame(players)}
        onReturn={onExit}
      />
    );
  }

  if (pub.phase === 'WRITE_CLUES') {
    const slot = pub.requiredSlots[writeIdx];
    const author = players.find((p) => p.id === slot?.authorId);
    if (!gateOpen && slot) {
      return (
        <PassDeviceGate
          playerName={author?.name || 'Ajudante'}
          avatarIcon={author?.avatarIcon}
          avatarColor={author?.avatarColor}
          roleLabel={`Ajudante · Carta ${pub.round}`}
          instruction={`${guesser?.name || 'O Adivinhador'} NÃO pode olhar a palavra secreta!`}
          ctaLabel={`Sou ${author?.name || 'Ajudante'} — Escrever Dica`}
          onConfirm={() => {
            playSfx('card');
            setGateOpen(true);
          }}
        />
      );
    }

    return (
      <div className="max-w-lg mx-auto space-y-4">
        <div className="rounded-3xl bg-gradient-to-br from-[#6D28D9] via-[#7C3AED] to-[#10B981] p-6 text-center text-white shadow-xl">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-white/80">
            Palavra Secreta · {secret.currentCard.category}
          </p>
          <p className="font-display font-bold text-4xl mt-1">{secret.currentCard.word}</p>
        </div>
        <div className="rounded-3xl bg-white dark:bg-[#14141C] border border-slate-200 dark:border-white/10 p-5 space-y-3">
          <p className="text-sm font-bold text-center">
            {slot?.authorName}: escreva 1 única palavra de dica!
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={24}
              value={draft}
              onChange={(e) => setDraft(e.target.value.replace(/\s+/g, ''))}
              placeholder="1 palavra..."
              className="flex-1 rounded-2xl bg-slate-50 dark:bg-[#09090B] border border-slate-200 dark:border-white/15 px-4 py-3 text-base font-bold"
            />
            <button
              type="button"
              disabled={!draft.trim()}
              onClick={() => {
                if (!slot) return;
                const snap = applySubmitClueJO(
                  pub,
                  secret,
                  players,
                  slot.slotId,
                  draft,
                  slot.authorId,
                  0
                );
                setPub(snap.publicState);
                setSecret(snap.secretState);
                setDraft('');
                setGateOpen(false);
                setWriteIdx((prev) => prev + 1);
                playSfx('card');
              }}
              className="px-5 py-3 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#059669] text-white font-bold text-sm disabled:opacity-45"
            >
              Salvar & Esconder
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (pub.phase === 'REVIEW_DUPLICATES') {
    if (!gateOpen) {
      return (
        <PassDeviceGate
          playerName="Ajudantes (Revisão)"
          avatarIcon="🕵️"
          avatarColor="#10B981"
          roleLabel="Sem o Adivinhador!"
          instruction={`${guesser?.name || 'O Adivinhador'} deve desviar o olhar enquanto vocês conferem dicas iguais.`}
          ctaLabel="Ajudantes prontos — Revisar Dicas"
          onConfirm={() => setGateOpen(true)}
        />
      );
    }
    const list = Object.values(secret.clues || {});
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <CoachBanner
          title="Revisão de Dicas Repetidas"
          description="Toque para anular dicas iguais, derivadas ou inválidas. Depois passe ao Adivinhador."
          tone="amber"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {list.map((c) => (
            <button
              key={c.slotId}
              type="button"
              onClick={() => {
                const snap = applyToggleCancelClueJO(pub, secret, players, c.slotId);
                setSecret(snap.secretState);
              }}
              className={`p-4 rounded-2xl border-2 text-left ${
                c.cancelled
                  ? 'bg-rose-500/10 border-rose-500 line-through'
                  : 'bg-white dark:bg-[#14141C] border-emerald-500/50'
              }`}
            >
              <p className="text-[10px] font-extrabold uppercase text-slate-500">{c.authorName}</p>
              <p className="font-display font-bold text-2xl">{c.text}</p>
            </button>
          ))}
        </div>
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => {
              setPub(applyConfirmCluesJO(pub, secret, 0));
              setGateOpen(false);
              playSfx('reveal');
            }}
            className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white font-extrabold text-sm"
          >
            Confirmar & Passar para {guesser?.name}
          </button>
        </div>
      </div>
    );
  }

  if (pub.phase === 'GUESSING') {
    if (!gateOpen) {
      return (
        <PassDeviceGate
          playerName={guesser?.name || 'Adivinhador'}
          avatarIcon={guesser?.avatarIcon}
          avatarColor={guesser?.avatarColor}
          roleLabel={`Sua vez de adivinhar · Carta ${pub.round}`}
          instruction="Somente as dicas válidas serão exibidas agora!"
          ctaLabel={`Sou ${guesser?.name} — Ver Dicas`}
          onConfirm={() => setGateOpen(true)}
        />
      );
    }
    return (
      <div className="max-w-2xl mx-auto space-y-5 text-center">
        <CoachBanner
          title={`${guesser?.name}: qual é a palavra?`}
          description={`Categoria: ${pub.category} · ${pub.cancelledCount} dica(s) anulada(s).`}
          tone="purple"
        />
        <div className="flex flex-wrap justify-center gap-3">
          {pub.visibleClues.map((c) => (
            <div
              key={c.slotId}
              className="px-5 py-4 rounded-2xl bg-white dark:bg-[#14141C] border-2 border-[#7C3AED]/50 shadow-md"
            >
              <p className="font-display font-bold text-2xl">{c.text}</p>
            </div>
          ))}
        </div>
        <div className="flex gap-2 max-w-md mx-auto">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Seu palpite..."
            className="flex-1 rounded-2xl bg-white dark:bg-[#09090B] border border-slate-200 dark:border-white/15 px-4 py-3 text-base font-bold"
          />
          <button
            type="button"
            disabled={!draft.trim()}
            onClick={() => {
              const next = applyResolveGuessJO(pub, secret, draft, false, guesser?.name || 'Adivinhador');
              setPub(next);
              setDraft('');
              playSfx(next.lastOutcome?.status === 'CORRECT' ? 'correct' : 'wrong');
            }}
            className="px-5 py-3 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#059669] text-white font-bold text-sm"
          >
            Chutar!
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            setPub(applyResolveGuessJO(pub, secret, '', true, guesser?.name || 'Adivinhador'));
          }}
          className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-white/10 text-xs font-bold"
        >
          Passar Carta (sem penalidade)
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto rounded-3xl bg-white dark:bg-[#14141C] border border-slate-200 dark:border-white/10 p-6 text-center space-y-4">
      <p className="text-xs font-extrabold uppercase text-slate-500">
        {pub.lastOutcome?.status === 'CORRECT'
          ? '✅ Acertaram!'
          : pub.lastOutcome?.status === 'PASSED'
          ? '⏭️ Passaram'
          : '❌ Quase lá!'}
      </p>
      <h3 className="font-display font-bold text-4xl">{pub.lastOutcome?.secretWord}</h3>
      <div className="flex flex-wrap justify-center gap-2">
        {pub.lastOutcome?.allClues.map((c) => (
          <span
            key={c.slotId}
            className={`px-3 py-1 rounded-xl text-xs font-bold ${
              c.cancelled ? 'bg-rose-500/15 text-rose-500 line-through' : 'bg-emerald-500/15 text-emerald-600'
            }`}
          >
            {c.authorName}: {c.text}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {pub.lastOutcome?.status !== 'CORRECT' && (
          <button
            type="button"
            onClick={() => setPub(applyOverrideAcceptJO(pub))}
            className="px-4 py-2.5 rounded-2xl bg-[#E9D5FF] dark:bg-[#C084FC]/20 text-[#5B21B6] dark:text-[#E9D5FF] font-bold text-xs"
          >
            Aceitar Grafia (+1 pt)
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            const snap = applyNextRoundJO(pub, secret, players, rules, 0);
            setPub(snap.publicState);
            setSecret(snap.secretState);
            setWriteIdx(0);
            setGateOpen(false);
          }}
          className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white font-bold text-sm"
        >
          {pub.remainingCards > 0 ? 'Próxima Carta' : 'Ver Placar Final'}
        </button>
      </div>
    </div>
  );
};

export const justOnePlugin: HubGamePlugin<
  JustOnePublicState,
  JustOnePrivateState,
  JustOneSecretState
> = {
  id: 'just-one',
  manifest: {
    id: 'just-one',
    name: 'Só Uma',
    tagline: 'Cooperativo rápido de dicas únicas',
    description:
      'Todos escrevem 1 palavra de dica para a palavra secreta, mas dicas iguais se anulam antes do adivinhador ver! Quantas das 13 cartas vocês salvam?',
    minPlayers: 2,
    maxPlayers: 10,
    avgDuration: '15–20 min',
    accentGradient: 'from-[#10B981] via-[#059669] to-[#7C3AED]',
    badgeText: 'Cooperativo',
    path: '/games/just-one/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'party',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Todos (menos o Adivinhador) veem a palavra secreta e escrevem 1 única palavra de dica.',
      'Na fase de revisão, dicas idênticas ou parecidas demais são anuladas antes da revelação.',
      'O Adivinhador vê apenas as dicas sobreviventes e tem 1 palpite (ou pode Passar sem penalidade).',
      'Acerto = +1 pt. Erro descarta a carta atual e mais 1 carta extra do baralho (configurável).',
    ],
  },
  houseRulesSchema: HOUSE_RULES_SCHEMA,
  deckConfig: {
    gameId: 'just-one',
    gameName: 'Só Uma',
    itemLabel: 'Palavra Secreta',
    requiredFields: ['word', 'category'],
    builtInPacks: [BUILTIN_JUST_ONE_PACK],
    sampleTemplate: {
      meta: {
        id: 'meu_so_uma',
        name: 'Meu Baralho de Só Uma',
        language: 'pt-BR',
        rating: 'leve',
        tags: ['custom'],
      },
      items: [
        { id: 'ex_1', word: 'Capivara', category: 'Animais & Natureza', tags: ['animais-natureza'], rating: 'leve' },
        { id: 'ex_2', word: 'Coxinha', category: 'Conceitos', tags: ['conceitos'], rating: 'leve' },
      ],
    },
    fields: [
      { key: 'word', label: 'Palavra Secreta', type: 'text', placeholder: 'Ex.: Capivara', required: true },
      { key: 'category', label: 'Categoria', type: 'text', placeholder: 'Ex.: Animais & Natureza', required: true },
      {
        key: 'tags',
        label: 'Tag',
        type: 'select',
        options: [
          { value: 'cultura-pop', label: 'Cultura Pop' },
          { value: 'lugares', label: 'Lugares' },
          { value: 'objetos', label: 'Objetos' },
          { value: 'animais-natureza', label: 'Animais & Natureza' },
          { value: 'conceitos', label: 'Conceitos' },
        ],
      },
    ],
  },
  async init({ players, houseRules, serverOffset, setState }) {
    const snap = createJustOneMatch(players, houseRules, serverOffset);
    await setState(snap);
  },
  async onAction(ctx, action) {
    const { room, publicState, secretState, serverOffset } = ctx;
    if (!secretState) return;
    const activePlayers = Object.values(room.players || {}).filter((p) => p.role !== 'spectator');
    const isHost = room.meta.hostId === action.senderId;
    const rules = room.houseRules?.['just-one'] || {};

    switch (action.type) {
      case 'SUBMIT_CLUE': {
        const slotId = String(action.payload?.slotId || action.senderId);
        const text = String(action.payload?.text || '');
        const snap = applySubmitClueJO(
          publicState,
          secretState,
          activePlayers,
          slotId,
          text,
          action.senderId,
          serverOffset
        );
        await ctx.updateSecret(snap.secretState);
        if (Object.keys(snap.privateByPlayer).length > 0) {
          await ctx.updateAllPrivate(snap.privateByPlayer);
        }
        await ctx.updatePublic(snap.publicState);
        break;
      }
      case 'FORCE_REVIEW': {
        if (!isHost) return;
        const snap = applyForceReviewJO(publicState, secretState, activePlayers);
        await ctx.updateSecret(snap.secretState);
        await ctx.updateAllPrivate(snap.privateByPlayer);
        await ctx.updatePublic(snap.publicState);
        break;
      }
      case 'TOGGLE_CANCEL_CLUE': {
        if (action.senderId === publicState.guesserId && !isHost) return;
        const snap = applyToggleCancelClueJO(
          publicState,
          secretState,
          activePlayers,
          String(action.payload?.slotId || '')
        );
        await ctx.updateSecret(snap.secretState);
        await ctx.updateAllPrivate(snap.privateByPlayer);
        break;
      }
      case 'CONFIRM_CLUES': {
        if (action.senderId === publicState.guesserId && !isHost) return;
        await ctx.updatePublic(applyConfirmCluesJO(publicState, secretState, serverOffset));
        break;
      }
      case 'SUBMIT_GUESS': {
        if (action.senderId !== publicState.guesserId && !isHost) return;
        const gName = room.players?.[publicState.guesserId]?.name || 'Adivinhador';
        await ctx.updatePublic(
          applyResolveGuessJO(
            publicState,
            secretState,
            String(action.payload?.guess || ''),
            false,
            gName
          )
        );
        break;
      }
      case 'PASS_CARD': {
        if (action.senderId !== publicState.guesserId && !isHost) return;
        const gName = room.players?.[publicState.guesserId]?.name || 'Adivinhador';
        await ctx.updatePublic(applyResolveGuessJO(publicState, secretState, '', true, gName));
        break;
      }
      case 'OVERRIDE_ACCEPT': {
        if (action.senderId === publicState.guesserId && !isHost) return;
        await ctx.updatePublic(applyOverrideAcceptJO(publicState));
        break;
      }
      case 'NEXT_ROUND': {
        if (!isHost) return;
        const snap = applyNextRoundJO(publicState, secretState, activePlayers, rules, serverOffset);
        await ctx.updateSecret(snap.secretState);
        if (Object.keys(snap.privateByPlayer).length > 0) {
          await ctx.updateAllPrivate(snap.privateByPlayer);
        }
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
          await ctx.updatePublic({
            ...publicState,
            turnEndsAt: null,
            pausedRemainingMs: Math.max(0, publicState.turnEndsAt - (Date.now() + serverOffset)),
          });
        }
        break;
      }
      case 'PLAY_AGAIN': {
        if (!isHost) return;
        const snap = createJustOneMatch(activePlayers, rules, serverOffset);
        await ctx.updateSecret(snap.secretState);
        await ctx.updateAllPrivate(snap.privateByPlayer);
        await ctx.updatePublic(snap.publicState);
        break;
      }
    }
  },
  render: JustOneOnlineView,
  renderLocal: JustOneLocalView,
};

export default justOnePlugin;
