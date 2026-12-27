import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Palette,
  Send,
  Sparkles,
  Vote,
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
import { DrawingCanvas } from './components/DrawingCanvas';
import {
  applyCastVote,
  applyFakeArtistGuess,
  applyNextFakeArtistRound,
  applySubmitStroke,
  BUILTIN_FAKE_ARTIST_PACK,
  createFakeArtistMatch,
  resolveFakeArtistVoting,
  type FakeArtistPrivateState,
  type FakeArtistPublicState,
  type FakeArtistSecretState,
} from './fakeArtistEngine';

const HOUSE_RULES_SCHEMA: HouseRuleField[] = [
  {
    key: 'matchRounds',
    label: 'Número de Rodadas',
    type: 'select',
    defaultValue: 3,
    options: [
      { value: 1, label: '1 rodada (Express)' },
      { value: 3, label: '3 rodadas (Clássico)' },
      { value: 5, label: '5 rodadas (Longo)' },
    ],
  },
  {
    key: 'drawingRounds',
    label: 'Voltas de Traço por Rodada',
    type: 'select',
    defaultValue: 2,
    options: [
      { value: 1, label: '1 traço por jogador' },
      { value: 2, label: '2 traços (Clássico)' },
      { value: 3, label: '3 traços (Detalhado)' },
    ],
  },
  {
    key: 'fakeGetsSecondChance',
    label: 'Chute final do Artista Falso',
    description: 'Se descoberto, ele tenta adivinhar a palavra para roubar a rodada.',
    type: 'boolean',
    defaultValue: true,
  },
  {
    key: 'thematicTag',
    label: 'Tema dos Desenhos',
    type: 'select',
    defaultValue: 'todos',
    options: [
      { value: 'todos', label: 'Todos os temas' },
      { value: 'animais', label: 'Animais' },
      { value: 'objetos', label: 'Objetos' },
      { value: 'lugares', label: 'Lugares' },
      { value: 'comidas', label: 'Comidas' },
      { value: 'cultura-pop', label: 'Cultura Pop' },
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
    label: 'Tempo por Traço',
    type: 'select',
    defaultValue: 0,
    options: [
      { value: 0, label: 'Sem limite' },
      { value: 25, label: '25s' },
      { value: 40, label: '40s' },
      { value: 60, label: '60s' },
    ],
  },
];

const FakeArtistOnlineView: React.FC<
  GameRenderProps<FakeArtistPublicState, FakeArtistPrivateState>
> = ({ room, uid, isHost, isSpectator, publicState, privateState, serverOffset, dispatchAction, returnToLobby }) => {
  const [hideSecret, setHideSecret] = useState(false);
  const [guessDraft, setGuessDraft] = useState('');
  const prevPhaseRef = useRef<string | null>(null);

  useEffect(() => {
    if (!publicState) return;
    if (prevPhaseRef.current !== publicState.phase) {
      if (publicState.phase === 'VOTING') playSfx('reveal');
      if (publicState.phase === 'ROUND_RESULT') {
        playSfx(publicState.roundOutcome?.fakeWon ? 'wrong' : 'correct');
      }
      if (publicState.phase === 'DRAWING') setGuessDraft('');
      prevPhaseRef.current = publicState.phase;
    }
  }, [publicState?.phase, publicState?.roundOutcome?.fakeWon]);

  const activeDrawerId = publicState?.playerOrder?.[publicState.activeDrawerIndex];
  const isMyDrawTurn = Boolean(
    publicState && !isSpectator && publicState.phase === 'DRAWING' && activeDrawerId === uid
  );
  const hasVoted = Boolean((publicState?.votedPlayerIds || []).includes(uid));
  const isFakeRevealed = Boolean(
    publicState && publicState.fakeArtistIdRevealed === uid && publicState.phase === 'FAKE_GUESS'
  );
  const needsMyAction = Boolean(
    publicState &&
      !isSpectator &&
      (isMyDrawTurn || (publicState.phase === 'VOTING' && !hasVoted) || isFakeRevealed)
  );
  useTurnNotification(needsMyAction, 'Sua vez no Artista Falso');

  if (!publicState) return null;

  const activeDrawer = activeDrawerId ? room.players?.[activeDrawerId] : null;
  const myColor = publicState.playerColors?.[uid] || '#7C3AED';
  const fakePlayer = publicState.fakeArtistIdRevealed
    ? room.players?.[publicState.fakeArtistIdRevealed]
    : null;

  if (publicState.phase === 'FINISHED') {
    const entries = publicState.playerOrder.map((id) => {
      const p = room.players?.[id];
      return {
        id,
        name: p?.name || 'Jogador',
        avatarIcon: p?.avatarIcon,
        avatarColor: publicState.playerColors[id] || p?.avatarColor,
        score: publicState.scores[id] || 0,
      };
    });
    const sorted = [...entries].sort((a, b) => b.score - a.score);
    const winnerLabel = `${sorted[0]?.name || 'Vencedor'} Venceu!`;

    return (
      <MatchPodiumCard
        title={`O Artista Falso · ${publicState.totalMatchRounds} Rodadas`}
        winnerLabel={winnerLabel}
        entries={entries}
        scoreSuffix="pts"
        isHost={isHost}
        matchResultPayload={{
          matchId: publicState.matchId,
          roomCode: room.meta.code,
          gameId: 'fake-artist',
          gameName: 'O Artista Falso',
          winnerLabel,
          players: entries.map((e) => ({
            uid: e.id,
            name: e.name,
            avatarIcon: e.avatarIcon || '🎨',
            avatarColor: e.avatarColor || '#7C3AED',
            score: e.score,
            won: e.score === sorted[0]?.score,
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
        stepLabel={`Rodada ${publicState.matchRound}/${publicState.totalMatchRounds} · Volta ${publicState.drawingRound}/${publicState.maxDrawingRounds} · Tema: ${publicState.theme}`}
        title={
          publicState.phase === 'DRAWING'
            ? isMyDrawTurn
              ? 'Sua vez! Faça exatamente 1 traço contínuo.'
              : `Vez de ${activeDrawer?.name || 'artista'} desenhar...`
            : publicState.phase === 'VOTING'
            ? hasVoted
              ? 'Voto enviado! Aguardando os outros...'
              : 'Quem é o Artista Falso? Vote agora!'
            : publicState.phase === 'FAKE_GUESS'
            ? isFakeRevealed
              ? 'Você foi descoberto! Chute a palavra secreta!'
              : `${fakePlayer?.name || 'Artista Falso'} tem 1 chute final...`
            : publicState.roundOutcome?.reason || 'Fim da rodada!'
        }
        description={
          publicState.phase === 'DRAWING'
            ? 'Ao soltar o dedo/mouse o traço é salvo automaticamente (1 escrita por turno).'
            : publicState.phase === 'VOTING'
            ? `${(publicState.votedPlayerIds || []).length}/${publicState.playerOrder.length} votos registrados.`
            : undefined
        }
        tone={
          publicState.phase === 'ROUND_RESULT'
            ? publicState.roundOutcome?.fakeWon
              ? 'amber'
              : 'emerald'
            : publicState.phase === 'VOTING'
            ? 'amber'
            : 'purple'
        }
        icon={<Palette className="w-4 h-4" />}
        rightSlot={
          publicState.turnSeconds > 0 &&
          (publicState.phase === 'DRAWING' || publicState.phase === 'FAKE_GUESS') ? (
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

      {/* Secret Role Chip */}
      {!isSpectator && privateState && (
        <div
          className={`rounded-2xl border-2 px-3.5 py-2 flex items-center justify-between gap-2 ${
            privateState.isFake
              ? 'bg-rose-500/10 border-rose-500/40'
              : 'bg-emerald-500/10 border-emerald-500/40'
          }`}
        >
          <div className="min-w-0">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Seu Papel Privado · Tema: {privateState.theme}
            </span>
            <p className="font-display font-bold text-base sm:text-lg truncate">
              {hideSecret
                ? '••••••••••••'
                : privateState.isFake
                ? '🎭 Você é o ARTISTA FALSO! Finja saber a palavra.'
                : `🎨 Palavra secreta: ${privateState.secretWord}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setHideSecret((v) => !v)}
            className="p-2 rounded-xl bg-white/70 dark:bg-white/10 text-slate-600 dark:text-slate-200 shrink-0"
            aria-label={hideSecret ? 'Mostrar palavra' : 'Esconder palavra'}
            title={hideSecret ? 'Mostrar' : 'Esconder'}
          >
            {hideSecret ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>
        </div>
      )}

      {/* Player Color Strip */}
      <div className="flex flex-wrap gap-1.5 justify-center">
        {publicState.playerOrder.map((id, idx) => {
          const p = room.players?.[id];
          const color = publicState.playerColors[id] || '#7C3AED';
          const isTurn = publicState.phase === 'DRAWING' && idx === publicState.activeDrawerIndex;
          const voted = publicState.phase === 'VOTING' && (publicState.votedPlayerIds || []).includes(id);
          return (
            <span
              key={id}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border-2 transition-all ${
                isTurn
                  ? 'bg-white dark:bg-[#1E1E2B] shadow-md scale-105'
                  : 'bg-slate-50 dark:bg-white/5 opacity-85'
              }`}
              style={{ borderColor: isTurn ? color : `${color}55` }}
            >
              <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />
              <span>{p?.avatarIcon} {p?.name || 'Jogador'}</span>
              <span className="text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {publicState.scores[id] || 0}pt
              </span>
              {voted && <Check className="w-3 h-3 text-emerald-500" />}
            </span>
          );
        })}
      </div>

      {/* Main Canvas */}
      <div className="surface-card p-2.5 sm:p-4 space-y-3">
        <DrawingCanvas
          strokes={publicState.strokes || []}
          canDraw={isMyDrawTurn}
          myColor={myColor}
          statusColor={activeDrawerId ? publicState.playerColors[activeDrawerId] : undefined}
          statusLabel={
            publicState.phase === 'DRAWING'
              ? isMyDrawTurn
                ? 'Sua vez! Faça 1 traço contínuo'
                : `Vez de ${activeDrawer?.name || '...'}`
              : publicState.phase === 'VOTING'
              ? 'Votação em andamento'
              : publicState.phase === 'FAKE_GUESS'
              ? 'Chute final do Artista Falso'
              : `Palavra: ${publicState.secretWordRevealed || ''}`
          }
          onCompleteStroke={(points) => {
            playSfx('card');
            dispatchAction('SUBMIT_STROKE', { points });
          }}
        />

        {publicState.phase === 'VOTING' && !isSpectator && (
          <div className="max-w-xl mx-auto space-y-2.5">
            <p className="text-xs font-extrabold uppercase text-center text-slate-500 flex items-center justify-center gap-1.5">
              <Vote className="w-4 h-4 text-amber-500" />
              Clique em quem você acusa de ser o Artista Falso:
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {publicState.playerOrder
                .filter((id) => id !== uid)
                .map((id) => {
                  const p = room.players?.[id];
                  const color = publicState.playerColors[id] || '#7C3AED';
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={hasVoted}
                      onClick={() => {
                        playSfx('card');
                        dispatchAction('CAST_VOTE', { targetId: id });
                      }}
                      className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl border-2 font-bold text-xs sm:text-sm bg-slate-50 hover:bg-rose-50 dark:bg-white/5 dark:hover:bg-rose-500/15 transition-all disabled:opacity-50"
                      style={{ borderColor: `${color}88` }}
                    >
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
                      <span className="truncate">{p?.name || 'Jogador'}</span>
                    </button>
                  );
                })}
            </div>
            {isHost && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => dispatchAction('FORCE_END_VOTING')}
                  className="btn-ghost text-xs py-1.5 px-3"
                >
                  Host: Encerrar Votação Agora
                </button>
              </div>
            )}
          </div>
        )}

        {publicState.phase === 'FAKE_GUESS' && isFakeRevealed && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              dispatchAction('FAKE_GUESS', { guess: guessDraft });
            }}
            className="max-w-lg mx-auto flex gap-2"
          >
            <input
              type="text"
              autoFocus
              maxLength={40}
              value={guessDraft}
              onChange={(e) => setGuessDraft(e.target.value)}
              placeholder="Qual era a palavra secreta?"
              className="input-field py-2.5 text-sm font-bold"
            />
            <button type="submit" className="btn-emerald py-2.5 px-5 text-sm shrink-0">
              <Send className="w-4 h-4" /> Chutar
            </button>
          </form>
        )}

        {publicState.phase === 'ROUND_RESULT' && (
          <div className="max-w-xl mx-auto rounded-2xl border-2 border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-500/10 p-4 text-center space-y-2.5">
            <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Artista Falso era {fakePlayer?.avatarIcon} {fakePlayer?.name}
            </p>
            <p className="font-display font-bold text-2xl text-slate-900 dark:text-white">
              Palavra: “{publicState.secretWordRevealed}”
            </p>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {publicState.roundOutcome?.reason}
            </p>
            {isHost && (
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {publicState.fakeGuessText && !publicState.roundOutcome?.fakeWon && (
                  <button
                    type="button"
                    onClick={() => dispatchAction('ACCEPT_FAKE_GUESS')}
                    className="btn-lilac text-xs py-2 px-4"
                  >
                    Host: Aceitar “{publicState.fakeGuessText}”
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dispatchAction('NEXT_ROUND')}
                  className="btn-primary text-xs sm:text-sm py-2.5 px-6"
                >
                  <Sparkles className="w-4 h-4" />
                  {publicState.matchRound >= publicState.totalMatchRounds
                    ? 'Ver Pódio Final'
                    : 'Próxima Rodada'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <ActionLogFeed entries={publicState.log || []} maxItems={8} />
    </div>
  );
};

// ==================== OFFLINE LOCAL MODE (PASS-AND-PLAY) ====================

const FakeArtistLocalMode: React.FC<LocalGameRenderProps> = ({ onExit }) => {
  const [rules, setRules] = useState<Record<string, unknown>>(() =>
    getDefaultHouseRules(HOUSE_RULES_SCHEMA)
  );
  const [players, setPlayers] = useState<HubRoomPlayer[]>([]);
  const [pub, setPub] = useState<FakeArtistPublicState | null>(null);
  const [secret, setSecret] = useState<FakeArtistSecretState | null>(null);
  const [revealIndex, setRevealIndex] = useState<number>(0);
  const [roleRevealed, setRoleRevealed] = useState<boolean>(false);
  const [guessDraft, setGuessDraft] = useState('');

  const playersMap: Record<string, HubRoomPlayer> = {};
  players.forEach((p) => {
    playersMap[p.id] = p;
  });

  const startGame = (roster: HubRoomPlayer[]) => {
    setPlayers(roster);
    const snap = createFakeArtistMatch(roster, rules, 0);
    setPub(snap.publicState);
    setSecret(snap.secretState || null);
    setRevealIndex(0);
    setRoleRevealed(false);
    setGuessDraft('');
  };

  if (!pub || !secret) {
    return (
      <LocalPlayersSetup
        gameName="O Artista Falso"
        tagline="Um aparelho na mesa: cada jogador vê seu papel em segredo e depois todos desenham 1 traço por volta na mesma tela!"
        minPlayers={3}
        maxPlayers={10}
        houseRulesSchema={HOUSE_RULES_SCHEMA}
        houseRules={rules}
        onChangeHouseRules={setRules}
        onStart={startGame}
        onCancel={onExit}
      />
    );
  }

  if (pub.phase === 'FINISHED') {
    const entries = pub.playerOrder.map((id) => ({
      id,
      name: playersMap[id]?.name || 'Jogador',
      avatarIcon: playersMap[id]?.avatarIcon,
      avatarColor: pub.playerColors[id],
      score: pub.scores[id] || 0,
    }));
    const sorted = [...entries].sort((a, b) => b.score - a.score);
    return (
      <MatchPodiumCard
        title="O Artista Falso — Modo Local"
        winnerLabel={`${sorted[0]?.name || 'Vencedor'} Venceu!`}
        entries={entries}
        scoreSuffix="pts"
        isHost
        isLocal
        onPlayAgain={() => startGame(players)}
        onReturn={onExit}
      />
    );
  }

  // Secret role reveal loop before drawing
  if (pub.phase === 'DRAWING' && revealIndex < pub.playerOrder.length) {
    const currUid = pub.playerOrder[revealIndex];
    const currPlayer = playersMap[currUid];
    const isFake = currUid === secret.fakeArtistId;

    if (!roleRevealed) {
      return (
        <PassDeviceGate
          playerName={currPlayer?.name || 'Jogador'}
          avatarIcon={currPlayer?.avatarIcon}
          avatarColor={pub.playerColors[currUid]}
          subtitle={`Tema da rodada: ${pub.theme}. Os outros não olhem!`}
          actionLabel={`Sou ${currPlayer?.name || 'Jogador'} — Ver meu papel`}
          onConfirm={() => {
            playSfx('card');
            setRoleRevealed(true);
          }}
        />
      );
    }

    return (
      <div className="max-w-lg mx-auto surface-card p-6 text-center space-y-5 animate-card-flip">
        <span className="text-xs font-extrabold uppercase px-3 py-1 rounded-full bg-[#E9D5FF] dark:bg-[#6D28D9]/30 text-[#6D28D9] dark:text-[#E9D5FF]">
          Tema: {pub.theme} · Sua cor é o círculo abaixo
        </span>
        <div
          className="w-14 h-14 mx-auto rounded-full border-4 border-white shadow-lg"
          style={{ backgroundColor: pub.playerColors[currUid] }}
        />
        {isFake ? (
          <div className="space-y-1.5">
            <h3 className="font-display font-bold text-3xl text-rose-500">
              🎭 Você é o ARTISTA FALSO!
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Você NÃO sabe a palavra secreta. Observe os traços e tente se misturar!
            </p>
          </div>
        ) : (
          <div className="space-y-1.5">
            <p className="text-xs font-extrabold uppercase text-emerald-600 dark:text-emerald-400">
              A palavra secreta é:
            </p>
            <h3 className="font-display font-bold text-3xl text-slate-900 dark:text-white">
              {secret.secretWord}
            </h3>
            <p className="text-xs text-slate-500">
              Não desenhe óbvio demais para o Artista Falso não descobrir!
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            setRoleRevealed(false);
            setRevealIndex((i) => i + 1);
          }}
          className="btn-primary w-full py-3.5"
        >
          <Check className="w-5 h-5" />
          {revealIndex + 1 >= pub.playerOrder.length
            ? 'Memorizei! Abrir Tela de Desenho'
            : 'Memorizei! Passar Aparelho'}
        </button>
      </div>
    );
  }

  const activeDrawerId = pub.playerOrder[pub.activeDrawerIndex];
  const activeDrawer = playersMap[activeDrawerId];
  const fakePlayer = playersMap[secret.fakeArtistId];

  return (
    <div className="max-w-4xl mx-auto space-y-3">
      <CoachBanner
        stepLabel={`Rodada ${pub.matchRound}/${pub.totalMatchRounds} · Volta ${pub.drawingRound}/${pub.maxDrawingRounds} · Tema: ${pub.theme}`}
        title={
          pub.phase === 'DRAWING'
            ? `Vez de ${activeDrawer?.name || 'artista'}: faça 1 traço!`
            : pub.phase === 'VOTING'
            ? 'Quem o grupo acusou de ser o Artista Falso?'
            : pub.phase === 'FAKE_GUESS'
            ? `${fakePlayer?.name} foi pego! Chute final:`
            : pub.roundOutcome?.reason || 'Fim da rodada!'
        }
        tone={pub.phase === 'ROUND_RESULT' ? (pub.roundOutcome?.fakeWon ? 'amber' : 'emerald') : 'purple'}
        icon={<Palette className="w-4 h-4" />}
      />

      <div className="flex flex-wrap gap-1.5 justify-center">
        {pub.playerOrder.map((id, idx) => {
          const isTurn = pub.phase === 'DRAWING' && idx === pub.activeDrawerIndex;
          return (
            <span
              key={id}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border-2 ${
                isTurn ? 'bg-white dark:bg-[#1E1E2B] shadow-md scale-105' : 'bg-slate-50 dark:bg-white/5 opacity-80'
              }`}
              style={{ borderColor: pub.playerColors[id] }}
            >
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: pub.playerColors[id] }} />
              {playersMap[id]?.name} ({pub.scores[id] || 0})
            </span>
          );
        })}
      </div>

      <div className="surface-card p-3 sm:p-4 space-y-3">
        <DrawingCanvas
          strokes={pub.strokes || []}
          canDraw={pub.phase === 'DRAWING'}
          myColor={pub.playerColors[activeDrawerId] || '#7C3AED'}
          statusColor={pub.playerColors[activeDrawerId]}
          statusLabel={
            pub.phase === 'DRAWING'
              ? `Vez de ${activeDrawer?.name || '...'}`
              : pub.phase === 'VOTING'
              ? 'Debatam e apontem o acusado!'
              : pub.phase === 'FAKE_GUESS'
              ? 'Chute final'
              : `Palavra: ${secret.secretWord}`
          }
          onCompleteStroke={(pts) => {
            playSfx('card');
            setPub(applySubmitStroke(pub, activeDrawerId, pts, activeDrawer?.name || 'Jogador', 0));
          }}
        />

        {pub.phase === 'VOTING' && (
          <div className="max-w-xl mx-auto space-y-2.5">
            <p className="text-xs font-extrabold uppercase text-center text-slate-500">
              No 3, todos apontam! Toque no mais votado:
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {pub.playerOrder.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    const fakeVotes: Record<string, string> = {};
                    pub.playerOrder.forEach((v) => {
                      fakeVotes[v] = id;
                    });
                    const nextSec = { ...secret, votes: fakeVotes };
                    setSecret(nextSec);
                    const nextPub = resolveFakeArtistVoting(pub, nextSec, playersMap, 0);
                    playSfx(nextPub.phase === 'FAKE_GUESS' ? 'reveal' : nextPub.roundOutcome?.fakeWon ? 'wrong' : 'correct');
                    setPub(nextPub);
                  }}
                  className="py-2.5 px-3 rounded-2xl border-2 font-bold text-xs sm:text-sm bg-slate-50 hover:bg-rose-50 dark:bg-white/5 dark:hover:bg-rose-500/15"
                  style={{ borderColor: pub.playerColors[id] }}
                >
                  {playersMap[id]?.avatarIcon} {playersMap[id]?.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {pub.phase === 'FAKE_GUESS' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const next = applyFakeArtistGuess(pub, secret, guessDraft, playersMap, false);
              playSfx(next.roundOutcome?.fakeWon ? 'wrong' : 'correct');
              setPub(next);
            }}
            className="max-w-lg mx-auto flex gap-2"
          >
            <input
              type="text"
              autoFocus
              value={guessDraft}
              onChange={(e) => setGuessDraft(e.target.value)}
              placeholder={`${fakePlayer?.name}, qual era a palavra?`}
              className="input-field py-2.5 text-sm font-bold"
            />
            <button type="submit" className="btn-emerald py-2.5 px-5 text-sm shrink-0">
              Chutar
            </button>
          </form>
        )}

        {pub.phase === 'ROUND_RESULT' && (
          <div className="max-w-xl mx-auto text-center space-y-2.5 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/35">
            <p className="text-xs font-extrabold uppercase text-emerald-700 dark:text-emerald-300">
              Artista Falso: {fakePlayer?.name} · Palavra: “{secret.secretWord}”
            </p>
            <p className="text-xs font-semibold">{pub.roundOutcome?.reason}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {pub.fakeGuessText && !pub.roundOutcome?.fakeWon && (
                <button
                  type="button"
                  onClick={() =>
                    setPub(applyFakeArtistGuess(pub, secret, pub.fakeGuessText || '', playersMap, true))
                  }
                  className="btn-lilac text-xs py-2 px-4"
                >
                  Aceitar Sinônimo
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const snap = applyNextFakeArtistRound(pub, secret, rules, 0);
                  setPub(snap.publicState);
                  if (snap.secretState) setSecret(snap.secretState);
                  setRevealIndex(0);
                  setRoleRevealed(false);
                  setGuessDraft('');
                }}
                className="btn-primary text-xs py-2.5 px-6"
              >
                <Sparkles className="w-4 h-4" /> Próxima Rodada
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const fakeArtistPlugin: HubGamePlugin<
  FakeArtistPublicState,
  FakeArtistPrivateState,
  FakeArtistSecretState
> = {
  id: 'fake-artist',
  manifest: {
    id: 'fake-artist',
    name: 'O Artista Falso',
    tagline: 'Desenho coletivo, 1 traço e dedução',
    description:
      'Todos recebem o tema e a palavra secreta, exceto 1 Artista Falso! Cada um faz exatamente 1 traço contínuo por volta antes da votação.',
    minPlayers: 3,
    maxPlayers: 10,
    avgDuration: '10–20 min',
    accentGradient: 'from-[#EC4899] via-[#7C3AED] to-[#10B981]',
    badgeText: 'Desenho & Blefe',
    path: '/games/fake-artist/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'deduction',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Todos veem o tema e a palavra secreta, menos o Artista Falso (que vê apenas o tema).',
      'Cada jogador tem uma cor fixa e faz exatamente 1 traço contínuo por volta.',
      'Após as voltas de desenho, votem em quem parece estar fingindo!',
      'Se descoberto, o Artista Falso ainda tem 1 chute final na palavra para roubar 2 pontos.',
    ],
  },
  houseRulesSchema: HOUSE_RULES_SCHEMA,
  deckConfig: {
    gameId: 'fake-artist',
    gameName: 'O Artista Falso',
    itemLabel: 'Palavra / Tema',
    requiredFields: ['theme', 'word'],
    builtInPacks: [BUILTIN_FAKE_ARTIST_PACK],
    sampleTemplate: {
      meta: {
        id: 'meu_artista_falso',
        name: 'Meus Temas — O Artista Falso',
        language: 'pt-BR',
        rating: 'leve',
        tags: ['custom'],
      },
      items: [
        { id: 'ex_1', theme: 'Animal', word: 'Capivara', tags: ['animais'], rating: 'leve' },
        { id: 'ex_2', theme: 'Comida', word: 'Pão de queijo', tags: ['comidas'], rating: 'leve' },
      ],
    },
    fields: [
      { key: 'theme', label: 'Tema (ex.: Animal)', type: 'text', placeholder: 'Ex.: Animal', required: true },
      { key: 'word', label: 'Palavra Secreta', type: 'text', placeholder: 'Ex.: Capivara', required: true },
      {
        key: 'tags',
        label: 'Categoria',
        type: 'select',
        options: [
          { value: 'animais', label: 'Animais' },
          { value: 'objetos', label: 'Objetos' },
          { value: 'lugares', label: 'Lugares' },
          { value: 'comidas', label: 'Comidas' },
          { value: 'cultura-pop', label: 'Cultura Pop' },
        ],
      },
    ],
  },
  async init({ players, houseRules, serverOffset, setState }) {
    const snap = createFakeArtistMatch(players, houseRules, serverOffset);
    await setState(snap);
  },
  async onAction(ctx, action) {
    const { room, publicState, secretState, serverOffset } = ctx;
    if (!secretState) return;
    const isHost = room.meta.hostId === action.senderId;
    const senderName = room.players?.[action.senderId]?.name || 'Jogador';
    const rules = room.houseRules?.['fake-artist'] || {};

    switch (action.type) {
      case 'SUBMIT_STROKE': {
        const pts = (action.payload?.points || []) as [number, number][];
        const nextPub = applySubmitStroke(publicState, action.senderId, pts, senderName, serverOffset);
        await ctx.updatePublic(nextPub);
        break;
      }
      case 'CAST_VOTE': {
        const targetId = String(action.payload?.targetId || '');
        const res = applyCastVote(
          publicState,
          secretState,
          action.senderId,
          targetId,
          room.players || {},
          serverOffset
        );
        await ctx.updateSecret(res.secretState);
        await ctx.updatePublic(res.publicState);
        break;
      }
      case 'FORCE_END_VOTING': {
        if (!isHost) return;
        const nextPub = resolveFakeArtistVoting(publicState, secretState, room.players || {}, serverOffset);
        await ctx.updatePublic(nextPub);
        break;
      }
      case 'FAKE_GUESS': {
        if (action.senderId !== secretState.fakeArtistId && !isHost) return;
        const guess = String(action.payload?.guess || '');
        const nextPub = applyFakeArtistGuess(publicState, secretState, guess, room.players || {}, false);
        await ctx.updatePublic(nextPub);
        break;
      }
      case 'ACCEPT_FAKE_GUESS': {
        if (!isHost) return;
        const nextPub = applyFakeArtistGuess(
          publicState,
          secretState,
          publicState.fakeGuessText || '',
          room.players || {},
          true
        );
        await ctx.updatePublic(nextPub);
        break;
      }
      case 'NEXT_ROUND': {
        if (!isHost) return;
        const snap = applyNextFakeArtistRound(publicState, secretState, rules, serverOffset);
        if (snap.privateByPlayer) await ctx.updateAllPrivate(snap.privateByPlayer);
        if (snap.secretState) await ctx.updateSecret(snap.secretState);
        await ctx.updatePublic(snap.publicState);
        break;
      }
      case 'PLAY_AGAIN': {
        if (!isHost) return;
        const roster = Object.values(room.players || {}).filter((p) => p.role !== 'spectator');
        const snap = createFakeArtistMatch(roster, rules, serverOffset);
        if (snap.privateByPlayer) await ctx.updateAllPrivate(snap.privateByPlayer);
        if (snap.secretState) await ctx.updateSecret(snap.secretState);
        await ctx.updatePublic(snap.publicState);
        break;
      }
    }
  },
  render: FakeArtistOnlineView,
  renderLocal: FakeArtistLocalMode,
};

export default fakeArtistPlugin;
