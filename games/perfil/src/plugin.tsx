import React, { useEffect, useRef, useState } from 'react';
import { Check, Eye, HelpCircle, Send, SkipForward, Sparkles, X } from 'lucide-react';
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
  applyMediatorJudgePF,
  applyNextRoundPF,
  applyPassGuessPF,
  applyPickCluePF,
  applySubmitGuessPF,
  BUILTIN_PERFIL_PACK,
  createPerfilMatch,
  type PerfilCategory,
  type PerfilPrivateState,
  type PerfilPublicState,
  type PerfilSecretState,
} from './perfilEngine';

const CATEGORY_STYLE: Record<PerfilCategory, string> = {
  Pessoa: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  Lugar: 'bg-violet-500/15 text-[#6D28D9] dark:text-[#C084FC] border-violet-500/35',
  Coisa: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
  Ano: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35',
};

const HOUSE_RULES_SCHEMA: HouseRuleField[] = [
  {
    key: 'roundsCount',
    label: 'Número de Cartas',
    type: 'select',
    defaultValue: 8,
    options: [
      { value: 6, label: '6 cartas (Rápido)' },
      { value: 8, label: '8 cartas (Clássico)' },
      { value: 12, label: '12 cartas (Longo)' },
    ],
  },
  {
    key: 'mediatorMode',
    label: 'Modo de Mediação',
    description: 'Automático usa Mediador humano com 3+ jogadores e Sistema com 2.',
    type: 'select',
    defaultValue: 'auto',
    options: [
      { value: 'auto', label: 'Automático' },
      { value: 'classic', label: 'Mediador Humano Rotativo' },
      { value: 'system', label: 'Sistema Mediador (Todos jogam)' },
    ],
  },
  {
    key: 'categoryFilter',
    label: 'Filtro de Categoria',
    type: 'select',
    defaultValue: 'todas',
    options: [
      { value: 'todas', label: 'Todas (Pessoa/Lugar/Coisa/Ano)' },
      { value: 'Pessoa', label: 'Somente Pessoas' },
      { value: 'Lugar', label: 'Somente Lugares' },
      { value: 'Coisa', label: 'Somente Coisas' },
      { value: 'Ano', label: 'Somente Anos' },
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
    label: 'Tempo por Turno',
    type: 'select',
    defaultValue: 0,
    options: [
      { value: 0, label: 'Sem limite' },
      { value: 30, label: '30s' },
      { value: 45, label: '45s' },
      { value: 60, label: '60s' },
    ],
  },
];

const ClueGrid: React.FC<{
  revealedClues: Record<number, string>;
  lastPickedNumber: number | null;
  canPick: boolean;
  onPick: (num: number) => void;
}> = ({ revealedClues, lastPickedNumber, canPick, onPick }) => (
  <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 sm:gap-2">
    {Array.from({ length: 20 }, (_, i) => i + 1).map((num) => {
      const opened = Boolean(revealedClues?.[num]);
      const isLast = num === lastPickedNumber;
      return (
        <button
          key={num}
          type="button"
          disabled={!canPick || opened}
          onClick={() => onPick(num)}
          className={`h-9 sm:h-10 rounded-xl font-display font-bold text-sm sm:text-base tabular-nums border-2 transition-all ${
            opened
              ? isLast
                ? 'bg-emerald-500 text-white border-emerald-400 shadow-md scale-105'
                : 'bg-slate-200/80 dark:bg-white/10 text-slate-500 border-transparent'
              : canPick
              ? 'bg-gradient-to-br from-[#6D28D9] to-[#7C3AED] text-white border-[#C084FC]/50 hover:scale-105 active:scale-95 shadow-sm'
              : 'bg-slate-100 dark:bg-white/5 text-slate-400 border-slate-200/60 dark:border-white/10'
          }`}
        >
          {num}
        </button>
      );
    })}
  </div>
);

const PerfilOnlineView: React.FC<
  GameRenderProps<PerfilPublicState, PerfilPrivateState>
> = ({ room, uid, isHost, isSpectator, publicState, privateState, serverOffset, dispatchAction, returnToLobby }) => {
  const [guessDraft, setGuessDraft] = useState('');
  const prevStepRef = useRef<string | null>(null);

  useEffect(() => {
    if (!publicState) return;
    if (prevStepRef.current !== publicState.subStep) {
      if (publicState.subStep === 'GUESS_OR_PASS') playSfx('reveal');
      if (publicState.subStep === 'ROUND_END') {
        playSfx(publicState.lastResult?.winnerId ? 'correct' : 'wrong');
      }
      if (publicState.subStep === 'PICK_NUMBER') setGuessDraft('');
      prevStepRef.current = publicState.subStep;
    }
  }, [publicState?.subStep, publicState?.lastResult?.winnerId]);

  const isMyTurnPF = Boolean(
    publicState &&
      !isSpectator &&
      publicState.phase !== 'FINISHED' &&
      publicState.activeGuesserId === uid &&
      publicState.subStep !== 'ROUND_END'
  );
  useTurnNotification(isMyTurnPF, 'Sua vez no Perfil');

  if (!publicState) return null;

  const activePlayers = Object.values(room.players || {}).filter((p) => p.role !== 'spectator');
  const activeGuesser = room.players?.[publicState.activeGuesserId];
  const mediator = publicState.mediatorId ? room.players?.[publicState.mediatorId] : null;
  const isMyTurn = !isSpectator && publicState.activeGuesserId === uid;
  const isMediator = Boolean(publicState.mediatorId && publicState.mediatorId === uid);
  const revealedEntries = Object.entries(publicState.revealedClues || {})
    .map(([k, v]) => ({ num: Number(k), text: v }))
    .sort((a, b) => (b.num === publicState.lastPickedNumber ? 1 : a.num === publicState.lastPickedNumber ? -1 : a.num - b.num));
  const revealedCount = revealedEntries.length;
  const nextPoints = Math.max(1, 21 - revealedCount);

  if (publicState.phase === 'FINISHED') {
    const entries = publicState.playerOrder.map((id) => {
      const p = room.players?.[id];
      return {
        id,
        name: p?.name || 'Jogador',
        avatarIcon: p?.avatarIcon,
        avatarColor: p?.avatarColor,
        score: publicState.scores[id] || 0,
      };
    });
    const sorted = [...entries].sort((a, b) => b.score - a.score);
    const winnerLabel = `${sorted[0]?.name || 'Vencedor'} Venceu!`;

    return (
      <MatchPodiumCard
        title={`Perfil 20 Dicas · ${publicState.roundsCount} Cartas`}
        winnerLabel={winnerLabel}
        entries={entries}
        scoreSuffix="pts"
        isHost={isHost}
        matchResultPayload={{
          matchId: publicState.matchId,
          roomCode: room.meta.code,
          gameId: 'perfil',
          gameName: 'Perfil 20 Dicas',
          winnerLabel,
          players: sorted.map((e, i) => ({
            uid: e.id,
            name: e.name,
            avatarIcon: e.avatarIcon || '🎮',
            avatarColor: e.avatarColor || '#7C3AED',
            score: e.score,
            won: i === 0,
          })),
        }}
        onPlayAgain={() => dispatchAction('PLAY_AGAIN')}
        onReturn={returnToLobby}
      />
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-2.5 sm:space-y-3">
      <CoachBanner
        stepLabel={`Carta ${publicState.round}/${publicState.roundsCount} · ${revealedCount}/20 dicas · Valendo ${nextPoints} pts`}
        title={
          publicState.subStep === 'PICK_NUMBER'
            ? isMyTurn
              ? 'Escolha um número de 1 a 20 para abrir uma dica!'
              : `${activeGuesser?.name || 'Jogador'} está escolhendo uma dica...`
            : publicState.subStep === 'GUESS_OR_PASS'
            ? isMyTurn
              ? 'Arrisque seu palpite ou passe a vez!'
              : `${activeGuesser?.name || 'Jogador'} está pensando no palpite...`
            : publicState.subStep === 'MEDIATOR_JUDGE'
            ? isMediator
              ? `Avalie o palpite de ${activeGuesser?.name}: “${publicState.pendingGuess}”`
              : `${mediator?.name || 'Mediador'} está avaliando “${publicState.pendingGuess}”...`
            : publicState.lastResult?.winnerId
            ? `${publicState.lastResult.winnerName} acertou: “${publicState.lastResult.answer}”!`
            : `Fim da carta! A resposta era “${publicState.lastResult?.answer}”`
        }
        description={
          mediator
            ? `Mediador da rodada: ${mediator.name} (ganha ${revealedCount} pts pelas dicas abertas).`
            : 'Modo Sistema Mediador: todos disputam os pontos!'
        }
        tone={publicState.subStep === 'ROUND_END' ? 'emerald' : 'purple'}
        icon={<HelpCircle className="w-4 h-4" />}
        rightSlot={
          publicState.turnSeconds > 0 && publicState.subStep !== 'ROUND_END' ? (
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

      {/* Category + Score strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <span
          className={`px-4 py-1.5 rounded-full border text-sm font-extrabold ${
            CATEGORY_STYLE[publicState.category]
          }`}
        >
          {publicState.category}
        </span>

        <div className="flex flex-wrap gap-2">
          {activePlayers.map((p) => (
            <span
              key={p.id}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${
                p.id === publicState.activeGuesserId
                  ? 'border-emerald-500 bg-emerald-500/15'
                  : p.id === publicState.mediatorId
                  ? 'border-[#7C3AED] bg-[#7C3AED]/15'
                  : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#14141C]'
              }`}
            >
              {p.avatarIcon} {p.name}:{' '}
              <strong className="tabular-nums">{publicState.scores[p.id] || 0}</strong>
            </span>
          ))}
        </div>
      </div>

      {/* Mediator private card */}
      {isMediator && privateState?.answer && publicState.subStep !== 'ROUND_END' && (
        <div className="rounded-2xl border-2 border-[#7C3AED]/45 bg-[#E9D5FF]/40 dark:bg-[#6D28D9]/20 p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-extrabold uppercase text-[#6D28D9] dark:text-[#E9D5FF]">
              Resposta Secreta (Só você vê)
            </p>
            <p className="font-display font-bold text-2xl text-slate-900 dark:text-white">
              {privateState.answer}
            </p>
          </div>
          <Eye className="w-6 h-6 text-[#7C3AED] dark:text-[#C084FC] shrink-0" />
        </div>
      )}

      {/* Main Board */}
      <div className="surface-card p-3.5 sm:p-5 space-y-3">
        <ClueGrid
          revealedClues={publicState.revealedClues || {}}
          lastPickedNumber={publicState.lastPickedNumber}
          canPick={isMyTurn && publicState.subStep === 'PICK_NUMBER'}
          onPick={(num) => dispatchAction('PICK_CLUE', { clueNumber: num })}
        />

        {/* Last Clue Spotlight */}
        {publicState.lastPickedNumber && publicState.revealedClues?.[publicState.lastPickedNumber] && (
          <div className="animate-card-enter rounded-2xl bg-gradient-to-br from-[#6D28D9]/10 to-emerald-500/10 border-2 border-emerald-500/35 p-3 sm:p-4 text-center">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-extrabold uppercase mb-1">
              Dica #{publicState.lastPickedNumber}
            </span>
            <p className="font-display font-bold text-base sm:text-xl text-slate-900 dark:text-white leading-snug">
              {publicState.revealedClues[publicState.lastPickedNumber]}
            </p>
          </div>
        )}

        {/* Guess / Pass controls */}
        {isMyTurn && publicState.subStep === 'GUESS_OR_PASS' && (
          <div className="max-w-lg mx-auto flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              maxLength={45}
              value={guessDraft}
              onChange={(e) => setGuessDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && guessDraft.trim()) {
                  dispatchAction('SUBMIT_GUESS', { guess: guessDraft });
                }
              }}
              placeholder="Seu palpite..."
              className="flex-1 rounded-2xl bg-slate-50 dark:bg-[#09090B] border border-slate-200 dark:border-white/15 px-3.5 py-2.5 text-sm sm:text-base font-bold"
            />
            <div className="grid grid-cols-2 sm:flex gap-2 shrink-0">
              <button
                type="button"
                disabled={!guessDraft.trim()}
                onClick={() => dispatchAction('SUBMIT_GUESS', { guess: guessDraft })}
                className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#059669] text-white font-bold text-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
              >
                <Send className="w-4 h-4" /> Chutar
              </button>
              <button
                type="button"
                onClick={() => dispatchAction('PASS_GUESS')}
                className="px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-white/10 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1"
              >
                <SkipForward className="w-4 h-4" /> Passar
              </button>
            </div>
          </div>
        )}

        {/* Mediator Judge */}
        {isMediator && publicState.subStep === 'MEDIATOR_JUDGE' && (
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => dispatchAction('MEDIATOR_JUDGE', { accept: true })}
              className="px-6 py-3 rounded-2xl bg-emerald-500 text-white font-extrabold text-sm inline-flex items-center gap-2"
            >
              <Check className="w-4 h-4" /> Aceitar Palpite ✅
            </button>
            <button
              type="button"
              onClick={() => dispatchAction('MEDIATOR_JUDGE', { accept: false })}
              className="px-6 py-3 rounded-2xl bg-rose-500 text-white font-extrabold text-sm inline-flex items-center gap-2"
            >
              <X className="w-4 h-4" /> Recusar ❌
            </button>
          </div>
        )}

        {/* Round End */}
        {publicState.subStep === 'ROUND_END' && publicState.lastResult && (
          <div className="rounded-3xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 p-5 text-center space-y-3">
            <p className="text-xs font-extrabold uppercase text-slate-500">Resposta da Carta</p>
            <p className="font-display font-bold text-4xl text-slate-900 dark:text-white">
              {publicState.lastResult.answer}
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {publicState.lastResult.winnerName
                ? `🏆 ${publicState.lastResult.winnerName} (+${publicState.lastResult.guesserPoints} pts)`
                : 'Ninguém acertou desta vez!'}
              {publicState.lastResult.mediatorPoints > 0 &&
                ` · Mediador: +${publicState.lastResult.mediatorPoints} pts`}
            </p>
            {isHost && (
              <button
                type="button"
                onClick={() => dispatchAction('NEXT_ROUND')}
                className="px-7 py-3 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white font-extrabold text-sm inline-flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                {publicState.round < publicState.roundsCount ? 'Próxima Carta' : 'Ver Pódio'}
              </button>
            )}
          </div>
        )}

        {/* Revealed Clues List */}
        {revealedEntries.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              Dicas Abertas ({revealedEntries.length}/20)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
              {revealedEntries.map((item) => (
                <div
                  key={item.num}
                  className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/10 text-xs"
                >
                  <span className="w-6 h-6 rounded-lg bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC] font-extrabold flex items-center justify-center shrink-0">
                    {item.num}
                  </span>
                  <span className="text-slate-700 dark:text-slate-200 leading-snug">{item.text}</span>
                </div>
              ))}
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

const PerfilLocalView: React.FC<LocalGameRenderProps> = ({ onExit }) => {
  const [rules, setRules] = useState<Record<string, unknown>>(() => ({
    ...getDefaultHouseRules(HOUSE_RULES_SCHEMA),
    mediatorMode: 'system', // Default smoothly so everyone plays on 1 device
  }));
  const [players, setPlayers] = useState<HubRoomPlayer[]>([]);
  const [pub, setPub] = useState<PerfilPublicState | null>(null);
  const [secret, setSecret] = useState<PerfilSecretState | null>(null);
  const [mediatorSeen, setMediatorSeen] = useState(false);
  const [draft, setDraft] = useState('');

  const startGame = (roster: HubRoomPlayer[]) => {
    setPlayers(roster);
    const snap = createPerfilMatch(roster, rules, 0);
    setPub(snap.publicState);
    setSecret(snap.secretState);
    setMediatorSeen(false);
    setDraft('');
  };

  if (!pub || !secret) {
    return (
      <LocalPlayersSetup
        gameName="Perfil 20 Dicas"
        tagline="Escolha números de 1 a 20 e dispute quem adivinha primeiro! Padrão offline usa Sistema Mediador para todos jogarem."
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

  const activeGuesser = players.find((p) => p.id === pub.activeGuesserId);
  const mediator = pub.mediatorId ? players.find((p) => p.id === pub.mediatorId) : null;

  if (pub.phase === 'FINISHED') {
    const entries = players.map((p) => ({
      id: p.id,
      name: p.name,
      avatarIcon: p.avatarIcon,
      avatarColor: p.avatarColor,
      score: pub.scores[p.id] || 0,
    }));
    const winner = [...entries].sort((a, b) => b.score - a.score)[0];
    return (
      <MatchPodiumCard
        title="Perfil 20 Dicas · Modo Local"
        winnerLabel={`${winner?.name || 'Vencedor'} Venceu!`}
        entries={entries}
        isHost
        isLocal
        onPlayAgain={() => startGame(players)}
        onReturn={onExit}
      />
    );
  }

  if (pub.mediatorMode === 'classic' && mediator && !mediatorSeen && pub.subStep !== 'ROUND_END') {
    return (
      <PassDeviceGate
        playerName={mediator.name}
        avatarIcon={mediator.avatarIcon}
        avatarColor={mediator.avatarColor}
        roleLabel={`Mediador · Carta ${pub.round}`}
        instruction="Veja a resposta secreta e depois passe o aparelho de volta para a mesa."
        ctaLabel={`Sou ${mediator.name} — Ver Resposta`}
        onConfirm={() => setMediatorSeen(true)}
      />
    );
  }

  const revealedCount = Object.keys(pub.revealedClues || {}).length;
  const revealedEntries = Object.entries(pub.revealedClues || {})
    .map(([k, v]) => ({ num: Number(k), text: v }))
    .sort((a, b) => a.num - b.num);

  return (
    <div className="max-w-4xl mx-auto space-y-2.5 sm:space-y-3">
      {mediator && mediatorSeen && pub.subStep !== 'ROUND_END' && (
        <div className="rounded-2xl border-2 border-[#7C3AED] bg-[#E9D5FF]/60 dark:bg-[#6D28D9]/25 p-4 flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-extrabold uppercase text-[#6D28D9] dark:text-[#E9D5FF]">
              Resposta do Mediador ({mediator.name})
            </p>
            <p className="font-display font-bold text-2xl">{secret.currentCard.answer}</p>
          </div>
          <button
            type="button"
            onClick={() => setMediatorSeen(false)}
            className="px-4 py-2 rounded-xl bg-[#7C3AED] text-white text-xs font-bold"
          >
            Esconder & Voltar
          </button>
        </div>
      )}

      <CoachBanner
        stepLabel={`Carta ${pub.round}/${pub.roundsCount} · ${revealedCount}/20 dicas · Valendo ${Math.max(1, 21 - revealedCount)} pts`}
        title={
          pub.subStep === 'PICK_NUMBER'
            ? `Vez de ${activeGuesser?.name}: escolha uma dica!`
            : pub.subStep === 'GUESS_OR_PASS'
            ? `Vez de ${activeGuesser?.name}: dê seu palpite ou passe!`
            : pub.subStep === 'MEDIATOR_JUDGE'
            ? `Mediador avaliando “${pub.pendingGuess}” de ${activeGuesser?.name}`
            : pub.lastResult?.winnerName
            ? `${pub.lastResult.winnerName} acertou: “${pub.lastResult.answer}”!`
            : `Fim da carta! A resposta era “${pub.lastResult?.answer}”`
        }
        tone={pub.subStep === 'ROUND_END' ? 'emerald' : 'purple'}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`px-3.5 py-1 rounded-full border text-xs font-extrabold ${CATEGORY_STYLE[pub.category]}`}>
          {pub.category}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {players.map((p) => (
            <span
              key={p.id}
              className={`px-3 py-1 rounded-full text-xs font-bold border ${
                p.id === pub.activeGuesserId ? 'border-emerald-500 bg-emerald-500/15' : 'border-slate-200 dark:border-white/10'
              }`}
            >
              {p.avatarIcon} {p.name}: {pub.scores[p.id] || 0}
            </span>
          ))}
        </div>
      </div>

      <div className="rounded-3xl bg-white dark:bg-[#14141C] border border-slate-200 dark:border-white/10 p-3 sm:p-5 space-y-2.5 sm:space-y-3.5">
        <ClueGrid
          revealedClues={pub.revealedClues || {}}
          lastPickedNumber={pub.lastPickedNumber}
          canPick={pub.subStep === 'PICK_NUMBER'}
          onPick={(num) => {
            playSfx('reveal');
            setPub(applyPickCluePF(pub, secret, num, activeGuesser?.name || 'Jogador', 0));
          }}
        />

        {pub.lastPickedNumber && pub.revealedClues?.[pub.lastPickedNumber] && (
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/35 px-3.5 py-2.5 text-center">
            <span className="text-[10px] font-extrabold uppercase text-emerald-600">
              Dica #{pub.lastPickedNumber}
            </span>
            <p className="font-display font-bold text-base sm:text-xl leading-snug">
              {pub.revealedClues[pub.lastPickedNumber]}
            </p>
          </div>
        )}

        {pub.subStep === 'GUESS_OR_PASS' && (
          <div className="max-w-lg mx-auto flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && draft.trim()) {
                  const next = applySubmitGuessPF(pub, secret, draft, activeGuesser?.name || 'Jogador', 0);
                  setPub(next);
                  setDraft('');
                  playSfx(next.subStep === 'ROUND_END' ? 'correct' : 'wrong');
                }
              }}
              placeholder="Seu palpite..."
              className="flex-1 rounded-2xl bg-slate-50 dark:bg-[#09090B] border border-slate-200 dark:border-white/15 px-3.5 py-2.5 text-sm sm:text-base font-bold"
            />
            <div className="grid grid-cols-2 sm:flex gap-2 shrink-0">
              <button
                type="button"
                disabled={!draft.trim()}
                onClick={() => {
                  const next = applySubmitGuessPF(pub, secret, draft, activeGuesser?.name || 'Jogador', 0);
                  setPub(next);
                  setDraft('');
                  playSfx(next.subStep === 'ROUND_END' ? 'correct' : 'wrong');
                }}
                className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#059669] text-white font-bold text-sm"
              >
                Chutar
              </button>
              <button
                type="button"
                onClick={() => setPub(applyPassGuessPF(pub, secret, activeGuesser?.name || 'Jogador', 0))}
                className="px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-white/10 text-xs sm:text-sm font-bold"
              >
                Passar
              </button>
            </div>
          </div>
        )}

        {pub.subStep === 'MEDIATOR_JUDGE' && (
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => setPub(applyMediatorJudgePF(pub, secret, true, activeGuesser?.name || 'Jogador', 0))}
              className="px-6 py-3 rounded-2xl bg-emerald-500 text-white font-bold text-sm"
            >
              Aceitar ✅
            </button>
            <button
              type="button"
              onClick={() => setPub(applyMediatorJudgePF(pub, secret, false, activeGuesser?.name || 'Jogador', 0))}
              className="px-6 py-3 rounded-2xl bg-rose-500 text-white font-bold text-sm"
            >
              Recusar ❌
            </button>
          </div>
        )}

        {pub.subStep === 'ROUND_END' && (
          <div className="text-center space-y-3">
            <p className="font-display font-bold text-3xl">{pub.lastResult?.answer}</p>
            <button
              type="button"
              onClick={() => {
                const snap = applyNextRoundPF(pub, secret, rules, 0);
                setPub(snap.publicState);
                setSecret(snap.secretState);
                setMediatorSeen(false);
              }}
              className="px-6 py-3 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white font-bold text-sm"
            >
              {pub.round < pub.roundsCount ? 'Próxima Carta' : 'Ver Pódio'}
            </button>
          </div>
        )}

        {revealedEntries.length > 0 && (
          <details className="rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 overflow-hidden">
            <summary className="px-3 py-1.5 text-[11px] font-extrabold text-slate-500 cursor-pointer select-none">
              Dicas abertas ({revealedEntries.length}/20)
            </summary>
            <div className="p-2 pt-0 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs max-h-36 overflow-y-auto">
              {revealedEntries.map((r) => (
                <div key={r.num} className="p-2 rounded-lg bg-white dark:bg-[#14141C]">
                  <strong>#{r.num}:</strong> {r.text}
                </div>
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  );
};

export const perfilPlugin: HubGamePlugin<
  PerfilPublicState,
  PerfilPrivateState,
  PerfilSecretState
> = {
  id: 'perfil',
  manifest: {
    id: 'perfil',
    name: 'Perfil 20 Dicas',
    tagline: 'Pessoa, Lugar, Coisa ou Ano em 20 pistas',
    description:
      'Escolha números de 1 a 20 para revelar pistas progressivas e arrisque o palpite! Quanto menos dicas abertas, mais pontos você fatura.',
    minPlayers: 2,
    maxPlayers: 10,
    avgDuration: '20–35 min',
    accentGradient: 'from-[#7C3AED] via-[#10B981] to-[#C084FC]',
    badgeText: 'Clássico',
    path: '/games/perfil/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'party',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Cada carta secreta pertence a uma categoria: Pessoa, Lugar, Coisa ou Ano, com 20 dicas.',
      'Na sua vez, revele 1 número de 1 a 20 e dê um palpite ou passe a vez.',
      'Quem acertar ganha (21 − dicas reveladas) pontos!',
      'Com Mediador humano rotativo, ele pode aceitar sinônimos e pontua pelas dicas reveladas.',
    ],
  },
  houseRulesSchema: HOUSE_RULES_SCHEMA,
  deckConfig: {
    gameId: 'perfil',
    gameName: 'Perfil 20 Dicas',
    itemLabel: 'Carta Perfil (20 Dicas)',
    requiredFields: ['answer', 'category', 'clues'],
    builtInPacks: [BUILTIN_PERFIL_PACK],
    validateItem: (item) => {
      if (!Array.isArray(item.clues) || item.clues.length !== 20) {
        return 'Cada carta Perfil deve ter exatamente 20 dicas.';
      }
      if (item.clues.some((c) => !String(c || '').trim())) {
        return 'Nenhuma das 20 dicas pode estar em branco.';
      }
      return null;
    },
    sampleTemplate: {
      meta: {
        id: 'meu_perfil',
        name: 'Meu Baralho de Perfil',
        language: 'pt-BR',
        rating: 'leve',
        tags: ['custom'],
      },
      items: [BUILTIN_PERFIL_PACK.items[0]],
    },
    fields: [
      { key: 'answer', label: 'Resposta Secreta', type: 'text', placeholder: 'Ex.: Capivara', required: true },
      {
        key: 'category',
        label: 'Categoria',
        type: 'select',
        required: true,
        options: [
          { value: 'Pessoa', label: 'Pessoa' },
          { value: 'Lugar', label: 'Lugar' },
          { value: 'Coisa', label: 'Coisa' },
          { value: 'Ano', label: 'Ano' },
        ],
      },
      {
        key: 'clues',
        label: 'As 20 Dicas (da mais difícil à mais fácil)',
        type: 'string-list',
        listLength: 20,
        required: true,
      },
    ],
  },
  async init({ players, houseRules, serverOffset, setState }) {
    const snap = createPerfilMatch(players, houseRules, serverOffset);
    await setState(snap);
  },
  async onAction(ctx, action) {
    const { room, publicState, secretState, serverOffset } = ctx;
    if (!secretState) return;
    const isHost = room.meta.hostId === action.senderId;
    const guesserName = room.players?.[publicState.activeGuesserId]?.name || 'Jogador';
    const rules = room.houseRules?.perfil || {};

    switch (action.type) {
      case 'PICK_CLUE': {
        if (action.senderId !== publicState.activeGuesserId && !isHost) return;
        const num = Number(action.payload?.clueNumber || 1);
        await ctx.updatePublic(applyPickCluePF(publicState, secretState, num, guesserName, serverOffset));
        break;
      }
      case 'SUBMIT_GUESS': {
        if (action.senderId !== publicState.activeGuesserId && !isHost) return;
        const guess = String(action.payload?.guess || '');
        await ctx.updatePublic(applySubmitGuessPF(publicState, secretState, guess, guesserName, serverOffset));
        break;
      }
      case 'PASS_GUESS': {
        if (action.senderId !== publicState.activeGuesserId && !isHost) return;
        await ctx.updatePublic(applyPassGuessPF(publicState, secretState, guesserName, serverOffset));
        break;
      }
      case 'MEDIATOR_JUDGE': {
        if (action.senderId !== publicState.mediatorId && !isHost) return;
        await ctx.updatePublic(
          applyMediatorJudgePF(publicState, secretState, Boolean(action.payload?.accept), guesserName, serverOffset)
        );
        break;
      }
      case 'NEXT_ROUND': {
        if (!isHost) return;
        const snap = applyNextRoundPF(publicState, secretState, rules, serverOffset);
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
        const activePlayers = Object.values(room.players || {}).filter((p) => p.role !== 'spectator');
        const snap = createPerfilMatch(activePlayers, rules, serverOffset);
        await ctx.updateSecret(snap.secretState);
        await ctx.updateAllPrivate(snap.privateByPlayer);
        await ctx.updatePublic(snap.publicState);
        break;
      }
    }
  },
  render: PerfilOnlineView,
  renderLocal: PerfilLocalView,
};

export default perfilPlugin;
