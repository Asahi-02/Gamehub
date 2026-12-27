import React, { useEffect, useRef, useState } from 'react';
import { Bot, Check, Crown, Eye, Flame, Send, Sparkles, Trophy } from 'lucide-react';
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
  applyForceJudging,
  applyNextRoundCah,
  applyPickWinnerCah,
  applyRevealPacket,
  applySelectBlackCard,
  applySubmitWhiteCards,
  BUILTIN_CAH_PACK,
  createCahMatch,
  RANDO_UID,
  renderFilledBlackCard,
  type CahCardItem,
  type CahPrivateState,
  type CahPublicState,
  type CahSecretState,
} from './cahEngine';

const HOUSE_RULES_SCHEMA: HouseRuleField[] = [
  {
    key: 'contentRating',
    label: 'Filtro de Conteúdo',
    description: 'Filtra cartas leves ou pesadas (+18).',
    type: 'select',
    defaultValue: 'misto',
    options: [
      { value: 'leve', label: 'Modo Leve (Família)' },
      { value: 'misto', label: 'Misto (Leve + 18+)' },
      { value: '18+', label: 'Somente +18 (Ácido)' },
    ],
  },
  {
    key: 'thematicPack',
    label: 'Pacote Temático',
    description: 'Escolha um tema específico ou misture tudo.',
    type: 'select',
    defaultValue: 'todos',
    options: [
      { value: 'todos', label: 'Todos os Pacotes' },
      { value: 'cotidiano', label: 'Cotidiano & Trabalho' },
      { value: 'cultura-pop', label: 'Cultura Pop & Memes' },
      { value: 'nerd-games', label: 'Nerd, Games & Tech' },
      { value: 'caos-absurdo', label: 'Caos & Humor Absurdo' },
    ],
  },
  {
    key: 'pointsToWin',
    label: 'Cartas Pretas p/ Vencer',
    type: 'select',
    defaultValue: 5,
    options: [
      { value: 3, label: '3 pts (Rápido)' },
      { value: 5, label: '5 pts (Clássico)' },
      { value: 7, label: '7 pts (Longo)' },
      { value: 10, label: '10 pts (Maratona)' },
    ],
  },
  {
    key: 'handSize',
    label: 'Cartas na Mão',
    type: 'select',
    defaultValue: 7,
    options: [
      { value: 7, label: '7 cartas' },
      { value: 10, label: '10 cartas' },
    ],
  },
  {
    key: 'judgePicksBlack',
    label: 'Juiz escolhe entre 3 pretas',
    description: 'Deixa a rodada mais estratégica e engraçada.',
    type: 'boolean',
    defaultValue: true,
  },
  {
    key: 'randoBot',
    label: 'Bot Rando Cardrissian',
    description: 'Adiciona 1 combinação aleatória por rodada (ótimo com 3 jogadores).',
    type: 'boolean',
    defaultValue: false,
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
    label: 'Timer de Envio',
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

const BlackCardSurface: React.FC<{ card: CahCardItem; previewCards?: CahCardItem[] }> = ({
  card,
  previewCards = [],
}) => {
  const pick = card.pick || 1;
  return (
    <div className="rounded-2xl sm:rounded-3xl bg-zinc-950 text-white border-2 border-[#7C3AED]/60 p-3.5 sm:p-5 shadow-xl space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wider">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 text-[#E9D5FF]">
          {card.rating === '18+' ? <Flame className="w-3 h-3 text-rose-400" /> : <Sparkles className="w-3 h-3 text-emerald-400" />}
          {card.rating === '18+' ? '+18' : 'LEVE'}
        </span>
        <span className="px-2 py-0.5 rounded-full bg-[#7C3AED] text-white">
          ESCOLHA {pick}
        </span>
      </div>
      <p className="font-display font-bold text-base sm:text-xl leading-snug">
        {previewCards.length > 0 ? renderFilledBlackCard(card.text, previewCards) : card.text}
      </p>
      <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-widest">
        Heid Gameboard · CAH
      </p>
    </div>
  );
};

const CahOnlineView: React.FC<GameRenderProps<CahPublicState, CahPrivateState>> = ({
  room,
  uid,
  isHost,
  isSpectator,
  publicState,
  privateState,
  serverOffset,
  dispatchAction,
  returnToLobby,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const prevPhaseRef = useRef<string | null>(null);

  useEffect(() => {
    if (!publicState) return;
    if (prevPhaseRef.current !== publicState.phase) {
      if (publicState.phase === 'SUBMIT_WHITE') {
        setSelectedIds([]);
        playSfx('card');
      } else if (publicState.phase === 'JUDGING') {
        playSfx('reveal');
      } else if (publicState.phase === 'ROUND_WINNER') {
        playSfx('correct');
      }
      prevPhaseRef.current = publicState.phase;
    }
  }, [publicState?.phase]);

  const isJudgeHook = Boolean(publicState && !isSpectator && publicState.judgeId === uid);
  const hasSubmittedHook = Boolean(publicState?.submittedPlayerIds?.includes(uid));
  const isMyTurnCah = Boolean(
    publicState &&
      !isSpectator &&
      ((publicState.phase === 'JUDGE_PICK_BLACK' && isJudgeHook) ||
        (publicState.phase === 'JUDGING' && isJudgeHook) ||
        (publicState.phase === 'SUBMIT_WHITE' && !isJudgeHook && !hasSubmittedHook))
  );
  useTurnNotification(isMyTurnCah, 'Sua vez no CAH');

  if (!publicState) return null;

  const judge = room.players?.[publicState.judgeId];
  const isJudge = !isSpectator && publicState.judgeId === uid;
  const myHand = privateState?.hand || [];
  const hasSubmitted = publicState.submittedPlayerIds.includes(uid);
  const pickCount = publicState.blackCard?.pick || 1;
  const selectedCards = selectedIds
    .map((id) => myHand.find((c) => c.id === id))
    .filter(Boolean) as CahCardItem[];

  const toggleCard = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((x) => x !== id));
    } else if (selectedIds.length < pickCount) {
      setSelectedIds([...selectedIds, id]);
    }
  };

  if (publicState.phase === 'FINISHED') {
    const entries = Object.entries(publicState.scores || {}).map(([id, score]) => {
      if (id === RANDO_UID) {
        return {
          id,
          name: 'Rando Cardrissian',
          avatarIcon: '🤖',
          avatarColor: '#10B981',
          score,
          subtitle: 'Bot caótico',
        };
      }
      const p = room.players?.[id];
      return {
        id,
        name: p?.name || 'Jogador',
        avatarIcon: p?.avatarIcon,
        avatarColor: p?.avatarColor,
        score,
      };
    });
    const sorted = [...entries].sort((a, b) => b.score - a.score);
    const winnerLabel = `${sorted[0]?.name || 'Vencedor'} Venceu!`;

    const humanPlayers = Object.values(room.players || {}).filter((p) => p.role !== 'spectator');
    return (
      <MatchPodiumCard
        title={`Cartas Contra a Humanidade · ${publicState.round} Rodadas`}
        winnerLabel={winnerLabel}
        entries={entries}
        scoreSuffix="pretas"
        isHost={isHost}
        matchResultPayload={{
          matchId: publicState.matchId,
          roomCode: room.meta.code,
          gameId: 'cah',
          gameName: 'Cartas Contra a Humanidade',
          winnerLabel,
          players: humanPlayers.map((p) => ({
            uid: p.id,
            name: p.name,
            avatarIcon: p.avatarIcon,
            avatarColor: p.avatarColor,
            score: publicState.scores[p.id] || 0,
            won: sorted[0]?.id === p.id,
          })),
        }}
        onPlayAgain={() => dispatchAction('PLAY_AGAIN')}
        onReturn={returnToLobby}
      />
    );
  }

  const allRevealed =
    publicState.packets.length > 0 && publicState.packets.every((p) => p.revealed);

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <CoachBanner
        stepLabel={`Rodada ${publicState.round} · Meta ${publicState.pointsToWin} pretas · ${publicState.contentRating.toUpperCase()} · ${publicState.thematicPack}`}
        title={
          publicState.phase === 'JUDGE_PICK_BLACK'
            ? isJudge
              ? 'Você é o Juiz! Escolha 1 carta preta para a rodada.'
              : `${judge?.name || 'Juiz'} está escolhendo a carta preta...`
            : publicState.phase === 'SUBMIT_WHITE'
            ? isJudge
              ? 'Aguardando os jogadores enviarem as cartas brancas...'
              : hasSubmitted
              ? 'Cartas enviadas! Aguardando o resto da mesa...'
              : `Escolha ${pickCount} carta(s) branca(s) em ordem!`
            : publicState.phase === 'JUDGING'
            ? isJudge
              ? 'Revele as respostas e coroe a combinação vencedora!'
              : `${judge?.name || 'Juiz'} está revelando e julgando as cartas...`
            : `🏆 ${publicState.lastWinner?.winnerName} venceu a rodada!`
        }
        tone={publicState.phase === 'ROUND_WINNER' ? 'emerald' : 'purple'}
        icon={<Crown className="w-4 h-4" />}
        rightSlot={
          publicState.turnSeconds > 0 && publicState.phase === 'SUBMIT_WHITE' ? (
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

      {/* Scoreboard strip */}
      <div className="flex flex-wrap gap-2">
        {publicState.playerOrder.map((id) => {
          const p = room.players?.[id];
          const isTurnJudge = id === publicState.judgeId;
          const sent = publicState.submittedPlayerIds.includes(id);
          return (
            <span
              key={id}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${
                isTurnJudge
                  ? 'border-amber-400 bg-amber-500/15'
                  : sent && publicState.phase === 'SUBMIT_WHITE'
                  ? 'border-emerald-500 bg-emerald-500/15'
                  : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#14141C]'
              }`}
            >
              {isTurnJudge ? '👑' : p?.avatarIcon} {p?.name}:{' '}
              <strong className="tabular-nums">{publicState.scores[id] || 0}</strong>
            </span>
          );
        })}
        {publicState.randoEnabled && (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 text-xs font-bold">
            <Bot className="w-3.5 h-3.5 text-emerald-500" /> Rando:{' '}
            <strong>{publicState.scores[RANDO_UID] || 0}</strong>
          </span>
        )}
      </div>

      {/* Phase: JUDGE_PICK_BLACK */}
      {publicState.phase === 'JUDGE_PICK_BLACK' && (
        <div className="surface-card p-5 space-y-4">
          {isJudge && privateState?.blackChoices?.length ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {privateState.blackChoices.map((bc) => (
                <button
                  key={bc.id}
                  type="button"
                  onClick={() => dispatchAction('SELECT_BLACK_CARD', { cardId: bc.id })}
                  className="text-left transition-transform hover:-translate-y-1 active:scale-[0.98]"
                >
                  <BlackCardSurface card={bc} />
                </button>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center text-sm font-bold text-slate-500">
              Aguardando {judge?.name || 'Juiz'} sortear a carta preta...
            </div>
          )}
        </div>
      )}

      {/* Active Black Card */}
      {publicState.blackCard && publicState.phase !== 'JUDGE_PICK_BLACK' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 space-y-3">
            <BlackCardSurface
              card={publicState.blackCard}
              previewCards={
                publicState.phase === 'SUBMIT_WHITE' && !isJudge ? selectedCards : []
              }
            />
            {publicState.phase === 'SUBMIT_WHITE' && (isHost || isJudge) && publicState.submittedPlayerIds.length > 0 && (
              <button
                type="button"
                onClick={() => dispatchAction('FORCE_JUDGING')}
                className="w-full py-2.5 rounded-2xl bg-slate-100 dark:bg-white/10 text-xs font-bold text-slate-600 dark:text-slate-300"
              >
                Encerrar Envios & Julgar Agora
              </button>
            )}
          </div>

          <div className="lg:col-span-8 space-y-4">
            {/* Phase: SUBMIT_WHITE */}
            {publicState.phase === 'SUBMIT_WHITE' && (
              <div className="surface-card p-5 space-y-4">
                {isJudge || isSpectator || hasSubmitted ? (
                  <div className="space-y-4 text-center py-4">
                    <div className="flex flex-wrap justify-center gap-2.5">
                      {publicState.submittedPlayerIds.map((id) => (
                        <div
                          key={id}
                          className="w-24 h-32 rounded-2xl bg-white dark:bg-[#1D1D28] border-2 border-[#7C3AED]/50 shadow-md flex flex-col items-center justify-center p-2"
                        >
                          <Check className="w-6 h-6 text-emerald-500" />
                          <span className="text-[10px] font-extrabold text-slate-500 mt-1">
                            Na mesa
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs font-bold text-slate-500">
                      {publicState.submittedPlayerIds.length}/
                      {Math.max(0, publicState.playerOrder.length - 1)} enviaram.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {myHand.map((card) => {
                        const orderIdx = selectedIds.indexOf(card.id);
                        const selected = orderIdx >= 0;
                        return (
                          <button
                            key={card.id}
                            type="button"
                            onClick={() => toggleCard(card.id)}
                            className={`relative text-left p-2.5 sm:p-3.5 rounded-2xl min-h-[84px] sm:min-h-[104px] border-2 flex flex-col justify-between transition-all active:scale-[0.97] ${
                              selected
                                ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-500 shadow-lg -translate-y-0.5'
                                : 'bg-white dark:bg-[#09090B]/90 border-slate-200 dark:border-white/15 hover:border-[#7C3AED]/60'
                            }`}
                          >
                            <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug">
                              {card.text}
                            </p>
                            <div className="flex items-center justify-between pt-1.5">
                              <span
                                className={`text-[9px] font-extrabold uppercase ${
                                  card.rating === '18+' ? 'text-rose-500' : 'text-emerald-600'
                                }`}
                              >
                                {card.rating === '18+' ? '+18' : 'leve'}
                              </span>
                              {selected && (
                                <span className="w-5 h-5 rounded-full bg-emerald-500 text-white text-[10px] font-extrabold flex items-center justify-center">
                                  {orderIdx + 1}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="sticky bottom-2 z-30 flex items-center justify-between gap-2 rounded-2xl bg-white/95 dark:bg-[#14141C]/95 backdrop-blur-md border border-slate-200/80 dark:border-white/15 px-3.5 py-2.5 shadow-xl">
                      <span className="text-xs font-extrabold text-slate-600 dark:text-slate-300">
                        Selecionadas: <strong>{selectedIds.length}/{pickCount}</strong>
                      </span>
                      <button
                        type="button"
                        disabled={selectedIds.length !== pickCount}
                        onClick={() =>
                          dispatchAction('SUBMIT_WHITE', { cardIds: selectedIds })
                        }
                        className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] text-white font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 disabled:opacity-40"
                      >
                        <Send className="w-4 h-4" />
                        Enviar Cartas
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Phase: JUDGING & ROUND_WINNER */}
            {(publicState.phase === 'JUDGING' || publicState.phase === 'ROUND_WINNER') && (
              <div className="surface-card p-5 space-y-4">
                {publicState.phase === 'JUDGING' && isJudge && !allRevealed && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => dispatchAction('REVEAL_ALL')}
                      className="px-4 py-2 rounded-xl bg-[#E9D5FF] dark:bg-[#C084FC]/20 text-[#5B21B6] dark:text-[#E9D5FF] text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" /> Revelar Todas
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {publicState.packets.map((pkt) => {
                    const isWin = publicState.lastWinner?.packetId === pkt.packetId;
                    return (
                      <div
                        key={pkt.packetId}
                        className={`rounded-2xl border-2 p-4 space-y-2.5 transition-all ${
                          isWin
                            ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-400 shadow-lg'
                            : pkt.revealed
                            ? 'animate-card-flip bg-white dark:bg-[#09090B]/90 border-slate-200 dark:border-white/15'
                            : 'bg-gradient-to-br from-[#6D28D9]/15 to-[#C084FC]/15 border-dashed border-[#7C3AED]/50'
                        }`}
                      >
                        {pkt.revealed ? (
                          <>
                            <div className="space-y-1.5">
                              {pkt.cards.map((c, idx) => (
                                <p
                                  key={c.id}
                                  className="text-sm font-bold text-slate-900 dark:text-white leading-snug"
                                >
                                  {pkt.cards.length > 1 ? `${idx + 1}. ` : ''}
                                  {c.text}
                                </p>
                              ))}
                            </div>
                            {publicState.phase === 'JUDGING' && isJudge && allRevealed && (
                              <button
                                type="button"
                                onClick={() =>
                                  dispatchAction('PICK_WINNER', { packetId: pkt.packetId })
                                }
                                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-zinc-950 font-extrabold text-xs inline-flex items-center justify-center gap-1.5"
                              >
                                <Trophy className="w-4 h-4" /> Escolher Vencedora!
                              </button>
                            )}
                            {publicState.phase === 'ROUND_WINNER' && (
                              <p className="text-[11px] font-extrabold text-[#7C3AED] dark:text-[#C084FC] pt-1">
                                {isWin ? '🏆 ' : ''}Enviada por: {pkt.authorName}
                              </p>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={!isJudge}
                            onClick={() =>
                              dispatchAction('REVEAL_PACKET', { packetId: pkt.packetId })
                            }
                            className="w-full min-h-[100px] flex flex-col items-center justify-center gap-1 text-[#6D28D9] dark:text-[#E9D5FF] font-extrabold text-xs disabled:opacity-65"
                          >
                            <Eye className="w-5 h-5" />
                            {isJudge ? 'Toque para Revelar' : 'Carta Oculta'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {publicState.phase === 'ROUND_WINNER' && (isHost || isJudge) && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => dispatchAction('NEXT_ROUND')}
                      className="px-7 py-3 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white font-extrabold text-sm inline-flex items-center gap-2"
                    >
                      <Sparkles className="w-4 h-4" />
                      {Object.values(publicState.scores).some(
                        (s) => s >= publicState.pointsToWin
                      )
                        ? 'Ver Pódio Final'
                        : 'Próxima Rodada'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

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

const CahLocalView: React.FC<LocalGameRenderProps> = ({ onExit }) => {
  const [rules, setRules] = useState<Record<string, unknown>>(() =>
    getDefaultHouseRules(HOUSE_RULES_SCHEMA)
  );
  const [players, setPlayers] = useState<HubRoomPlayer[]>([]);
  const [pub, setPub] = useState<CahPublicState | null>(null);
  const [secret, setSecret] = useState<CahSecretState | null>(null);
  const [gateOpen, setGateOpen] = useState(false);
  const [submitCursor, setSubmitCursor] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const playersMap: Record<string, HubRoomPlayer> = {};
  players.forEach((p) => {
    playersMap[p.id] = p;
  });

  const startGame = (roster: HubRoomPlayer[]) => {
    setPlayers(roster);
    const snap = createCahMatch(roster, rules, 0);
    setPub(snap.publicState);
    setSecret(snap.secretState);
    setGateOpen(false);
    setSubmitCursor(0);
    setSelectedIds([]);
  };

  if (!pub || !secret) {
    return (
      <LocalPlayersSetup
        gameName="Cartas Contra a Humanidade"
        tagline="Passe o aparelho com tela protegida para cada pessoa escolher suas cartas brancas em segredo!"
        minPlayers={3}
        maxPlayers={10}
        houseRulesSchema={HOUSE_RULES_SCHEMA}
        houseRules={rules}
        onChangeHouseRules={setRules}
        onStart={(roster) => startGame(roster)}
        onCancel={onExit}
      />
    );
  }

  const judge = playersMap[pub.judgeId];
  const nonJudges = players.filter((p) => p.id !== pub.judgeId);

  if (pub.phase === 'FINISHED') {
    const entries = Object.entries(pub.scores).map(([id, score]) => ({
      id,
      name: id === RANDO_UID ? '🤖 Rando' : playersMap[id]?.name || 'Jogador',
      avatarIcon: id === RANDO_UID ? '🤖' : playersMap[id]?.avatarIcon,
      avatarColor: id === RANDO_UID ? '#10B981' : playersMap[id]?.avatarColor,
      score,
    }));
    const win = [...entries].sort((a, b) => b.score - a.score)[0];
    return (
      <MatchPodiumCard
        title="CAH · Modo Local"
        winnerLabel={`${win?.name || 'Vencedor'} Venceu!`}
        entries={entries}
        scoreSuffix="pretas"
        isHost
        isLocal
        onPlayAgain={() => startGame(players)}
        onReturn={onExit}
      />
    );
  }

  if (pub.phase === 'JUDGE_PICK_BLACK') {
    if (!gateOpen) {
      return (
        <PassDeviceGate
          playerName={judge?.name || 'Juiz'}
          avatarIcon={judge?.avatarIcon}
          avatarColor={judge?.avatarColor}
          roleLabel={`Juiz · Rodada ${pub.round}`}
          instruction="Escolha qual carta preta vai para a mesa."
          ctaLabel={`Sou ${judge?.name} — Escolher Carta Preta`}
          onConfirm={() => setGateOpen(true)}
        />
      );
    }
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <CoachBanner title={`${judge?.name}: escolha 1 carta preta!`} tone="purple" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {secret.blackChoices.map((bc) => (
            <button
              key={bc.id}
              type="button"
              onClick={() => {
                const snap = applySelectBlackCard(pub, secret, bc.id, judge?.name || 'Juiz', 0);
                setPub(snap.publicState);
                setSecret(snap.secretState);
                setGateOpen(false);
                setSubmitCursor(0);
                setSelectedIds([]);
                playSfx('card');
              }}
              className="text-left"
            >
              <BlackCardSurface card={bc} />
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (pub.phase === 'SUBMIT_WHITE' && pub.blackCard) {
    const actor = nonJudges[submitCursor];
    if (!actor) return null;
    if (!gateOpen) {
      return (
        <PassDeviceGate
          playerName={actor.name}
          avatarIcon={actor.avatarIcon}
          avatarColor={actor.avatarColor}
          roleLabel={`Jogador ${submitCursor + 1}/${nonJudges.length}`}
          instruction="Ninguém deve ver suas cartas brancas!"
          ctaLabel={`Sou ${actor.name} — Ver Minha Mão`}
          onConfirm={() => setGateOpen(true)}
        />
      );
    }
    const hand = secret.hands[actor.id] || [];
    const pickCount = pub.blackCard.pick || 1;
    const selectedCards = selectedIds
      .map((id) => hand.find((c) => c.id === id))
      .filter(Boolean) as CahCardItem[];

    return (
      <div className="max-w-4xl mx-auto space-y-3">
        <BlackCardSurface card={pub.blackCard} previewCards={selectedCards} />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {hand.map((c) => {
            const idx = selectedIds.indexOf(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() =>
                  setSelectedIds((prev) =>
                    prev.includes(c.id)
                      ? prev.filter((x) => x !== c.id)
                      : prev.length < pickCount
                      ? [...prev, c.id]
                      : prev
                  )
                }
                className={`p-2.5 sm:p-3.5 rounded-2xl border-2 text-left min-h-[82px] sm:min-h-[98px] flex flex-col justify-between transition-all ${
                  idx >= 0
                    ? 'bg-emerald-500/15 border-emerald-500 shadow-md'
                    : 'bg-white dark:bg-[#14141C] border-slate-200 dark:border-white/10'
                }`}
              >
                <p className="text-xs sm:text-sm font-bold leading-snug">{c.text}</p>
                {idx >= 0 && (
                  <span className="self-end mt-1 px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-extrabold">
                    #{idx + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="sticky bottom-2 z-30 flex items-center justify-between gap-2 rounded-2xl bg-white/95 dark:bg-[#14141C]/95 backdrop-blur-md border border-slate-200/80 dark:border-white/15 px-3.5 py-2.5 shadow-xl">
          <span className="text-xs sm:text-sm font-extrabold">
            {actor.name}: {selectedIds.length}/{pickCount} carta(s)
          </span>
          <button
            type="button"
            disabled={selectedIds.length !== pickCount}
            onClick={() => {
              const snap = applySubmitWhiteCards(pub, secret, actor.id, selectedIds, rules);
              setPub(snap.publicState);
              setSecret(snap.secretState);
              setSelectedIds([]);
              setGateOpen(false);
              setSubmitCursor((prev) => prev + 1);
              playSfx('card');
            }}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] text-white font-bold text-xs sm:text-sm disabled:opacity-45"
          >
            Enviar & Esconder
          </button>
        </div>
      </div>
    );
  }

  const allRevealed = pub.packets.every((p) => p.revealed);

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {pub.blackCard && <BlackCardSurface card={pub.blackCard} />}
      <CoachBanner
        title={
          pub.phase === 'JUDGING'
            ? `${judge?.name}: revele e escolha a vencedora!`
            : `🏆 ${pub.lastWinner?.winnerName} venceu a rodada!`
        }
        tone={pub.phase === 'ROUND_WINNER' ? 'emerald' : 'purple'}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {pub.packets.map((pkt) => (
          <div
            key={pkt.packetId}
            className="rounded-2xl border-2 border-slate-200 dark:border-white/10 bg-white dark:bg-[#14141C] p-4 space-y-2"
          >
            {pkt.revealed ? (
              <>
                {pkt.cards.map((c, idx) => (
                  <p key={c.id} className="font-bold text-sm">
                    {pkt.cards.length > 1 ? `${idx + 1}. ` : ''}
                    {c.text}
                  </p>
                ))}
                {pub.phase === 'JUDGING' && allRevealed && (
                  <button
                    type="button"
                    onClick={() => {
                      playSfx('correct');
                      setPub(applyPickWinnerCah(pub, secret, pkt.packetId, playersMap));
                    }}
                    className="w-full py-2 rounded-xl bg-amber-400 text-zinc-950 font-extrabold text-xs"
                  >
                    🏆 Escolher Vencedora
                  </button>
                )}
                {pub.phase === 'ROUND_WINNER' && (
                  <p className="text-[11px] font-extrabold text-[#7C3AED]">
                    Autor: {pkt.authorName}
                  </p>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  playSfx('reveal');
                  setPub(applyRevealPacket(pub, pkt.packetId, false));
                }}
                className="w-full min-h-[80px] font-bold text-xs text-[#7C3AED]"
              >
                Toque para Revelar
              </button>
            )}
          </div>
        ))}
      </div>
      {pub.phase === 'ROUND_WINNER' && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => {
              const snap = applyNextRoundCah(pub, secret, rules, playersMap, 0);
              setPub(snap.publicState);
              setSecret(snap.secretState);
              setGateOpen(false);
              setSubmitCursor(0);
              setSelectedIds([]);
            }}
            className="px-7 py-3 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white font-extrabold text-sm"
          >
            Próxima Rodada
          </button>
        </div>
      )}
    </div>
  );
};

export const cahPlugin: HubGamePlugin<CahPublicState, CahPrivateState, CahSecretState> = {
  id: 'cah',
  manifest: {
    id: 'cah',
    name: 'Cartas Contra a Humanidade',
    tagline: 'Humor ácido, caos e filtro Leve / +18',
    description:
      'Complete cartas pretas de 1, 2 ou 3 lacunas com as cartas brancas mais absurdas da sua mão. Filtre por Leve, Misto ou +18 e por pacote temático!',
    minPlayers: 3,
    maxPlayers: 10,
    avgDuration: '20–40 min',
    accentGradient: 'from-[#18181B] via-[#6D28D9] to-[#C084FC]',
    badgeText: 'Leve / +18',
    path: '/games/cah/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'party',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Um Juiz rotativo define a carta preta da rodada (com 1, 2 ou 3 lacunas).',
      'Todos os outros escolhem cartas brancas da mão privada e enviam anonimamente.',
      'O Juiz revela os pacotes virados na mesa e coroa a combinação mais engraçada (+1 pt).',
      'Use as House Rules no Lobby para filtrar Leve/+18 e pacotes temáticos ou importar JSON.',
    ],
  },
  houseRulesSchema: HOUSE_RULES_SCHEMA,
  deckConfig: {
    gameId: 'cah',
    gameName: 'Cartas Contra a Humanidade',
    itemLabel: 'Carta CAH',
    requiredFields: ['type', 'text', 'rating'],
    builtInPacks: [BUILTIN_CAH_PACK],
    normalizeImportedRaw: (raw) => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
      const obj = raw as {
        meta?: Record<string, unknown>;
        items?: unknown[];
        blackCards?: Array<string | { text: string; pick?: number; rating?: string; tags?: string[] }>;
        whiteCards?: Array<string | { text: string; rating?: string; tags?: string[] }>;
      };
      if (Array.isArray(obj.items)) return raw;
      if (Array.isArray(obj.blackCards) || Array.isArray(obj.whiteCards)) {
        const items: CahCardItem[] = [];
        (obj.blackCards || []).forEach((b, i) => {
          const text = typeof b === 'string' ? b : b.text;
          const blanks = (text.match(/_____/g) || []).length;
          const pick = (typeof b === 'object' && b.pick) || Math.max(1, Math.min(3, blanks || 1));
          items.push({
            id: `imp_b_${i + 1}`,
            type: 'black',
            text,
            pick: pick as 1 | 2 | 3,
            rating: (typeof b === 'object' && b.rating === '18+' ? '18+' : 'leve') as CahRating,
            tags: (typeof b === 'object' && b.tags) || ['cotidiano'],
          });
        });
        (obj.whiteCards || []).forEach((w, i) => {
          const text = typeof w === 'string' ? w : w.text;
          items.push({
            id: `imp_w_${i + 1}`,
            type: 'white',
            text,
            rating: (typeof w === 'object' && w.rating === '18+' ? '18+' : 'leve') as CahRating,
            tags: (typeof w === 'object' && w.tags) || ['cotidiano'],
          });
        });
        return { meta: obj.meta || { name: 'Baralho CAH Importado' }, items };
      }
      return raw;
    },
    sampleTemplate: {
      meta: {
        id: 'meu_cah',
        name: 'Meu Pacote CAH',
        language: 'pt-BR',
        rating: 'misto',
        tags: ['cotidiano'],
      },
      items: [
        { id: 'ex_b1', type: 'black', pick: 1, text: 'Na minha festa não pode faltar _____.', rating: 'leve', tags: ['cotidiano'] },
        { id: 'ex_w1', type: 'white', text: 'Um bode tocando saxofone', rating: 'leve', tags: ['caos-absurdo'] },
      ],
    },
    fields: [
      {
        key: 'type',
        label: 'Tipo',
        type: 'select',
        required: true,
        options: [
          { value: 'white', label: 'Carta Branca (Resposta)' },
          { value: 'black', label: 'Carta Preta (Pergunta)' },
        ],
      },
      { key: 'text', label: 'Texto (use _____ para lacunas na preta)', type: 'textarea', required: true },
      {
        key: 'pick',
        label: 'Lacunas (apenas preta)',
        type: 'select',
        options: [
          { value: 1, label: '1 lacuna' },
          { value: 2, label: '2 lacunas' },
          { value: 3, label: '3 lacunas' },
        ],
      },
      {
        key: 'rating',
        label: 'Classificação',
        type: 'select',
        required: true,
        options: [
          { value: 'leve', label: 'Leve' },
          { value: '18+', label: '+18' },
        ],
      },
      {
        key: 'tags',
        label: 'Pacote Temático',
        type: 'select',
        options: [
          { value: 'cotidiano', label: 'Cotidiano' },
          { value: 'cultura-pop', label: 'Cultura Pop' },
          { value: 'nerd-games', label: 'Nerd & Games' },
          { value: 'caos-absurdo', label: 'Caos & Absurdo' },
        ],
      },
    ],
  },
  async init({ players, houseRules, serverOffset, setState }) {
    const snap = createCahMatch(players, houseRules, serverOffset);
    await setState(snap);
  },
  async onAction(ctx, action) {
    const { room, publicState, secretState, serverOffset } = ctx;
    if (!secretState) return;
    const isHost = room.meta.hostId === action.senderId;
    const isJudge = action.senderId === publicState.judgeId;
    const rules = room.houseRules?.cah || {};

    switch (action.type) {
      case 'SELECT_BLACK_CARD': {
        if (!isJudge && !isHost) return;
        const jName = room.players?.[publicState.judgeId]?.name || 'Juiz';
        const snap = applySelectBlackCard(
          publicState,
          secretState,
          String(action.payload?.cardId || ''),
          jName,
          serverOffset
        );
        await ctx.updateSecret(snap.secretState);
        await ctx.updateAllPrivate(snap.privateByPlayer);
        await ctx.updatePublic(snap.publicState);
        break;
      }
      case 'SUBMIT_WHITE': {
        const cardIds = Array.isArray(action.payload?.cardIds)
          ? (action.payload.cardIds as string[])
          : [];
        const snap = applySubmitWhiteCards(publicState, secretState, action.senderId, cardIds, rules);
        await ctx.updateSecret(snap.secretState);
        if (Object.keys(snap.privateByPlayer).length > 0) {
          await ctx.updateAllPrivate(snap.privateByPlayer);
        }
        await ctx.updatePublic(snap.publicState);
        break;
      }
      case 'FORCE_JUDGING': {
        if (!isHost && !isJudge) return;
        const snap = applyForceJudging(publicState, secretState, rules);
        await ctx.updateSecret(snap.secretState);
        await ctx.updatePublic(snap.publicState);
        break;
      }
      case 'REVEAL_PACKET': {
        if (!isJudge && !isHost) return;
        await ctx.updatePublic(
          applyRevealPacket(publicState, String(action.payload?.packetId || ''), false)
        );
        break;
      }
      case 'REVEAL_ALL': {
        if (!isJudge && !isHost) return;
        await ctx.updatePublic(applyRevealPacket(publicState, '', true));
        break;
      }
      case 'PICK_WINNER': {
        if (!isJudge && !isHost) return;
        await ctx.updatePublic(
          applyPickWinnerCah(
            publicState,
            secretState,
            String(action.payload?.packetId || ''),
            room.players
          )
        );
        break;
      }
      case 'NEXT_ROUND': {
        if (!isHost && !isJudge) return;
        const snap = applyNextRoundCah(publicState, secretState, rules, room.players, serverOffset);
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
        const activePlayers = Object.values(room.players || {}).filter((p) => p.role !== 'spectator');
        const snap = createCahMatch(activePlayers, rules, serverOffset);
        await ctx.updateSecret(snap.secretState);
        await ctx.updateAllPrivate(snap.privateByPlayer);
        await ctx.updatePublic(snap.publicState);
        break;
      }
    }
  },
  render: CahOnlineView,
  renderLocal: CahLocalView,
};

export default cahPlugin;
