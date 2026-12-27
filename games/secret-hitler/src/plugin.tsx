import React, { useState } from 'react';
import { Check, Eye, EyeOff, Scale, Shield, Skull } from 'lucide-react';
import {
  ActionLogFeed,
  CoachBanner,
  LocalPlayersSetup,
  MatchPodiumCard,
  PassDeviceGate,
  playSfx,
  useTurnNotification,
  type GameRenderProps,
  type HubGamePlugin,
  type HubRoomPlayer,
  type LocalGameRenderProps,
} from '@hub/game-sdk';
import {
  applyCastSHVote,
  applyChancEnact,
  applyDecideVeto,
  applyExecute,
  applyFinishPeek,
  applyInvestigate,
  applyNominateChancellor,
  applyPresDiscard,
  applyProposeVeto,
  applySpecialElection,
  createSecretHitlerMatch,
  getEligibleChancellorIds,
  type SHPolicy,
  type SHPrivateState,
  type SHPublicState,
  type SHRole,
  type SHSecretState,
} from './secretHitlerEngine';

const ROLE_INFO: Record<SHRole, { label: string; color: string }> = {
  liberal: { label: 'Liberal', color: 'text-sky-600 dark:text-sky-400 border-sky-500/40 bg-sky-500/10' },
  fascist: { label: 'Fascista', color: 'text-rose-600 dark:text-rose-400 border-rose-500/40 bg-rose-500/10' },
  hitler: { label: 'Hitler', color: 'text-amber-600 dark:text-amber-300 border-amber-500/60 bg-zinc-900/90' },
};

const PolicyTracks: React.FC<{ liberal: number; fascist: number; tracker: number }> = ({
  liberal,
  fascist,
  tracker,
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
    <div className="rounded-2xl border-2 border-sky-500/40 bg-sky-500/10 p-2.5 space-y-1.5">
      <div className="flex justify-between text-[11px] font-extrabold text-sky-700 dark:text-sky-300">
        <span>Leis Liberais ({liberal}/5)</span>
        <span>Eleições falhas: {tracker}/3</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className={`h-7 rounded-lg border flex items-center justify-center text-[10px] font-black ${
              i < liberal ? 'bg-sky-500 text-white border-sky-300' : 'border-sky-500/30 text-sky-500/50'
            }`}
          >
            {i < liberal ? 'LIB' : i + 1}
          </div>
        ))}
      </div>
    </div>
    <div className="rounded-2xl border-2 border-rose-500/40 bg-rose-500/10 p-2.5 space-y-1.5">
      <div className="flex justify-between text-[11px] font-extrabold text-rose-700 dark:text-rose-300">
        <span>Leis Fascistas ({fascist}/6)</span>
        <span>{fascist >= 5 ? 'VETO ATIVO' : fascist >= 3 ? 'PERIGO HITLER' : ''}</span>
      </div>
      <div className="grid grid-cols-6 gap-1">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className={`h-7 rounded-lg border flex items-center justify-center text-[10px] font-black ${
              i < fascist ? 'bg-rose-600 text-white border-rose-300' : 'border-rose-500/30 text-rose-500/50'
            }`}
          >
            {i < fascist ? 'FAS' : i + 1}
          </div>
        ))}
      </div>
    </div>
  </div>
);

const PolicyCardBtn: React.FC<{ policy: SHPolicy; label: string; onClick?: () => void }> = ({
  policy,
  label,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`px-5 py-4 rounded-2xl border-2 font-black text-sm shadow-md transition-transform hover:scale-105 ${
      policy === 'liberal'
        ? 'bg-sky-500 text-white border-sky-300'
        : 'bg-rose-600 text-white border-rose-300'
    }`}
  >
    <span className="block text-base uppercase">{policy === 'liberal' ? 'Liberal' : 'Fascista'}</span>
    <span className="text-[10px] opacity-90">{label}</span>
  </button>
);

const SecretHitlerOnlineView: React.FC<
  GameRenderProps<SHPublicState, SHPrivateState>
> = ({ room, uid, isHost, isSpectator, publicState, privateState, dispatchAction, returnToLobby }) => {
  const [hideRole, setHideRole] = useState(false);

  const isAlive = Boolean(publicState && !(publicState.executedIds || []).includes(uid));
  const isPres = Boolean(publicState && publicState.presidentId === uid);
  const isChanc = Boolean(publicState && publicState.chancellorId === uid);
  const myTurn = Boolean(
    publicState &&
      !isSpectator &&
      isAlive &&
      ((publicState.phase === 'NOMINATE_CHANCELLOR' && isPres) ||
        (publicState.phase === 'ELECTION_VOTE' && !(publicState.votedIds || []).includes(uid)) ||
        (publicState.phase === 'PRES_DISCARD' && isPres) ||
        (publicState.phase === 'CHANC_ENACT' && isChanc) ||
        (publicState.phase === 'VETO_DECISION' && isPres) ||
        (publicState.phase.startsWith('POWER_') && isPres))
  );
  useTurnNotification(myTurn, 'Sua vez no Secret Hitler');

  if (!publicState) return null;
  const eligibleChancellors = getEligibleChancellorIds(publicState);
  const activePres = room.players?.[publicState.presidentId];
  const candChanc = publicState.chancellorCandidateId ? room.players?.[publicState.chancellorCandidateId] : null;

  if (publicState.phase === 'FINISHED') {
    const entries = publicState.playerOrder.map((id) => {
      const r = publicState.revealedRoles?.[id] || 'liberal';
      const won =
        publicState.winnerFaction === 'liberal' ? r === 'liberal' : r === 'fascist' || r === 'hitler';
      return {
        id,
        name: room.players?.[id]?.name || 'Jogador',
        avatarIcon: room.players?.[id]?.avatarIcon,
        avatarColor: room.players?.[id]?.avatarColor,
        score: won ? 1 : 0,
        subtitle: ROLE_INFO[r].label,
      };
    });
    const winnerLabel =
      publicState.winnerFaction === 'liberal' ? 'Liberais Venceram!' : 'Fascistas Venceram!';
    return (
      <MatchPodiumCard
        title="Secret Hitler"
        winnerLabel={winnerLabel}
        subtitle={publicState.winReason || undefined}
        entries={entries}
        scoreSuffix="vitória"
        isHost={isHost}
        matchResultPayload={{
          matchId: publicState.matchId,
          roomCode: room.meta.code,
          gameId: 'secret-hitler',
          gameName: 'Secret Hitler',
          winnerLabel,
          players: entries.map((e) => ({
            uid: e.id,
            name: e.name,
            avatarIcon: e.avatarIcon || '🕵️',
            avatarColor: e.avatarColor || '#7C3AED',
            score: e.score,
            won: e.score > 0,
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
        stepLabel={`Monte: ${publicState.deckCount} leis · Descarte: ${publicState.discardCount}`}
        title={
          publicState.phase === 'NOMINATE_CHANCELLOR'
            ? isPres
              ? 'Você é o Presidente! Nomeie um Chanceler.'
              : `Aguardando ${activePres?.name} nomear um Chanceler...`
            : publicState.phase === 'ELECTION_VOTE'
            ? `Votação: ${activePres?.name} (Pres.) + ${candChanc?.name} (Chanc.)`
            : publicState.phase === 'PRES_DISCARD'
            ? isPres
              ? 'Descarte 1 lei e envie 2 ao Chanceler.'
              : 'Presidente analisando as 3 leis...'
            : publicState.phase === 'CHANC_ENACT'
            ? isChanc
              ? 'Escolha 1 lei para APROVAR!'
              : 'Chanceler escolhendo 1 lei...'
            : publicState.phase === 'VETO_DECISION'
            ? 'Decisão de Veto pelo Presidente!'
            : 'Poder Presidencial ativo!'
        }
        tone={publicState.phase.startsWith('POWER_') ? 'amber' : 'purple'}
        icon={<Scale className="w-4 h-4" />}
      />

      <PolicyTracks
        liberal={publicState.liberalPolicies}
        fascist={publicState.fascistPolicies}
        tracker={publicState.electionTracker}
      />

      {/* Private Role Card */}
      {!isSpectator && privateState && (
        <div className={`rounded-2xl border-2 px-3.5 py-2 flex items-center justify-between gap-2 ${ROLE_INFO[privateState.role].color}`}>
          <div className="text-xs space-y-0.5">
            <span className="text-[10px] font-extrabold uppercase opacity-75">Seu Papel Secreto</span>
            <p className="font-display font-bold text-base">
              {hideRole ? '••••••••' : ROLE_INFO[privateState.role].label}
            </p>
            {!hideRole && privateState.knownHitlerId && (
              <p className="text-[11px] font-bold">
                Hitler: {room.players?.[privateState.knownHitlerId]?.name}
              </p>
            )}
            {!hideRole && privateState.knownFascists.length > 0 && (
              <p className="text-[11px] font-bold">
                Aliado(s): {privateState.knownFascists.map((id) => room.players?.[id]?.name).join(', ')}
              </p>
            )}
            {!hideRole && privateState.investigatedResult && (
              <p className="text-[11px] font-bold">
                Investigação: {room.players?.[privateState.investigatedResult.playerId]?.name} ={' '}
                {privateState.investigatedResult.party.toUpperCase()}
              </p>
            )}
          </div>
          <button type="button" onClick={() => setHideRole((v) => !v)} className="p-2 rounded-xl bg-white/30">
            {hideRole ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>
        </div>
      )}

      {/* Players Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
        {publicState.playerOrder.map((id) => {
          const p = room.players?.[id];
          const dead = (publicState.executedIds || []).includes(id);
          const isP = publicState.presidentId === id;
          const isC = publicState.chancellorId === id || publicState.chancellorCandidateId === id;
          const lv = publicState.lastVotes?.[id];
          return (
            <div
              key={id}
              className={`rounded-2xl border-2 p-2 text-xs space-y-0.5 ${
                dead
                  ? 'opacity-40 line-through border-rose-400'
                  : isP
                  ? 'border-amber-400 bg-amber-500/10'
                  : isC
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : 'border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#14141C]'
              }`}
            >
              <p className="font-bold truncate">{p?.avatarIcon} {p?.name}</p>
              <p className="text-[10px] font-extrabold text-slate-500">
                {dead ? 'Executado' : isP ? 'Presidente' : isC ? 'Chanceler' : 'Cidadão'}
                {lv && ` · ${lv === 'JA' ? '✅ JA' : '❌ NEIN'}`}
              </p>
            </div>
          );
        })}
      </div>

      {/* Phase Action Panel */}
      <div className="surface-card p-3.5 sm:p-4 text-center space-y-3">
        {publicState.phase === 'NOMINATE_CHANCELLOR' && isPres && (
          <div className="flex flex-wrap justify-center gap-2">
            {eligibleChancellors.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => dispatchAction('NOMINATE_CHANCELLOR', { targetId: id })}
                className="btn-primary text-xs py-2 px-4"
              >
                Nomear {room.players?.[id]?.name}
              </button>
            ))}
          </div>
        )}

        {publicState.phase === 'ELECTION_VOTE' && (
          <div className="space-y-2">
            {!isSpectator && isAlive && !(publicState.votedIds || []).includes(uid) ? (
              <div className="flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => dispatchAction('CAST_VOTE', { vote: 'JA' })}
                  className="btn-emerald px-8 py-3 text-sm font-black"
                >
                  JA! (Sim)
                </button>
                <button
                  type="button"
                  onClick={() => dispatchAction('CAST_VOTE', { vote: 'NEIN' })}
                  className="px-8 py-3 rounded-2xl bg-rose-600 text-white font-black text-sm"
                >
                  NEIN! (Não)
                </button>
              </div>
            ) : (
              <p className="text-xs font-bold text-slate-500">
                Votos: {(publicState.votedIds || []).length}/{publicState.playerOrder.length - (publicState.executedIds || []).length}
              </p>
            )}
            {isHost && (
              <button type="button" onClick={() => dispatchAction('FORCE_TALLY_VOTES')} className="btn-ghost text-xs py-1.5 px-3">
                Host: Apurar Agora
              </button>
            )}
          </div>
        )}

        {publicState.phase === 'PRES_DISCARD' && isPres && privateState?.presHand && (
          <div className="space-y-2">
            <p className="text-xs font-bold">Clique na lei que deseja DESCARTAR:</p>
            <div className="flex flex-wrap justify-center gap-2.5">
              {privateState.presHand.map((pol, idx) => (
                <PolicyCardBtn key={idx} policy={pol} label="Descartar" onClick={() => dispatchAction('PRES_DISCARD', { index: idx })} />
              ))}
            </div>
          </div>
        )}

        {publicState.phase === 'CHANC_ENACT' && isChanc && privateState?.chancHand && (
          <div className="space-y-2">
            <p className="text-xs font-bold">Clique na lei que deseja APROVAR:</p>
            <div className="flex flex-wrap justify-center gap-2.5">
              {privateState.chancHand.map((pol, idx) => (
                <PolicyCardBtn key={idx} policy={pol} label="Aprovar" onClick={() => dispatchAction('CHANC_ENACT', { keepIndex: idx })} />
              ))}
            </div>
            {publicState.fascistPolicies >= 5 && (
              <button type="button" onClick={() => dispatchAction('PROPOSE_VETO')} className="btn-lilac text-xs py-2 px-4">
                Propor VETO
              </button>
            )}
          </div>
        )}

        {publicState.phase === 'VETO_DECISION' && isPres && (
          <div className="flex justify-center gap-2">
            <button type="button" onClick={() => dispatchAction('DECIDE_VETO', { accept: true })} className="btn-emerald text-xs py-2 px-4">Aceitar Veto</button>
            <button type="button" onClick={() => dispatchAction('DECIDE_VETO', { accept: false })} className="btn-ghost text-rose-500 text-xs py-2 px-4">Recusar Veto</button>
          </div>
        )}

        {publicState.phase === 'POWER_PEEK' && isPres && privateState?.peekCards && (
          <div className="space-y-2">
            <p className="text-xs font-bold">Próximas 3 leis no topo do monte:</p>
            <div className="flex justify-center gap-2">
              {privateState.peekCards.map((pol, i) => (
                <PolicyCardBtn key={i} policy={pol} label={`#${i + 1}`} />
              ))}
            </div>
            <button type="button" onClick={() => dispatchAction('FINISH_PEEK')} className="btn-primary text-xs py-2 px-5">
              <Check className="w-4 h-4" /> Entendi
            </button>
          </div>
        )}

        {(publicState.phase === 'POWER_INVESTIGATE' ||
          publicState.phase === 'POWER_SPECIAL_ELECTION' ||
          publicState.phase === 'POWER_EXECUTION') &&
          isPres && (
            <div className="flex flex-wrap justify-center gap-2">
              {publicState.playerOrder
                .filter((id) => id !== uid && !(publicState.executedIds || []).includes(id))
                .map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      const act =
                        publicState.phase === 'POWER_INVESTIGATE'
                          ? 'INVESTIGATE_PLAYER'
                          : publicState.phase === 'POWER_SPECIAL_ELECTION'
                          ? 'PICK_SPECIAL_PRESIDENT'
                          : 'EXECUTE_PLAYER';
                      dispatchAction(act, { targetId: id });
                    }}
                    className={publicState.phase === 'POWER_EXECUTION' ? 'px-4 py-2 rounded-2xl bg-rose-600 text-white font-bold text-xs inline-flex items-center gap-1' : 'btn-primary text-xs py-2 px-4'}
                  >
                    {publicState.phase === 'POWER_EXECUTION' && <Skull className="w-3.5 h-3.5" />}
                    {room.players?.[id]?.name}
                  </button>
                ))}
            </div>
          )}
      </div>

      <ActionLogFeed entries={publicState.log || []} maxItems={6} />
    </div>
  );
};

const SecretHitlerLocalMode: React.FC<LocalGameRenderProps> = ({ onExit }) => {
  const [players, setPlayers] = useState<HubRoomPlayer[]>([]);
  const [pub, setPub] = useState<SHPublicState | null>(null);
  const [secret, setSecret] = useState<SHSecretState | null>(null);
  const [roleIdx, setRoleIdx] = useState(0);
  const [roleOpen, setRoleOpen] = useState(false);
  const [unlockedFor, setUnlockedFor] = useState<string | null>(null);

  const playersMap: Record<string, HubRoomPlayer> = {};
  players.forEach((p) => { playersMap[p.id] = p; });

  const startGame = (roster: HubRoomPlayer[]) => {
    setPlayers(roster);
    const snap = createSecretHitlerMatch(roster);
    setPub(snap.publicState);
    setSecret(snap.secretState || null);
    setRoleIdx(0);
    setRoleOpen(false);
    setUnlockedFor(null);
  };

  if (!pub || !secret) {
    return (
      <LocalPlayersSetup
        gameName="Secret Hitler"
        tagline="Dedução social para 5 a 10 jogadores com telas anti-spoiler para papéis e leis!"
        minPlayers={5}
        maxPlayers={10}
        onStart={startGame}
        onCancel={onExit}
      />
    );
  }

  if (pub.phase === 'FINISHED') {
    const entries = pub.playerOrder.map((id) => {
      const r = pub.revealedRoles?.[id] || 'liberal';
      const won = pub.winnerFaction === 'liberal' ? r === 'liberal' : r !== 'liberal';
      return {
        id,
        name: playersMap[id]?.name || 'Jogador',
        avatarIcon: playersMap[id]?.avatarIcon,
        avatarColor: playersMap[id]?.avatarColor,
        score: won ? 1 : 0,
        subtitle: ROLE_INFO[r].label,
      };
    });
    return (
      <MatchPodiumCard
        title="Secret Hitler — Local"
        winnerLabel={pub.winnerFaction === 'liberal' ? 'Liberais Venceram!' : 'Fascistas Venceram!'}
        subtitle={pub.winReason || undefined}
        entries={entries}
        scoreSuffix="vitória"
        isHost
        isLocal
        onPlayAgain={() => startGame(players)}
        onReturn={onExit}
      />
    );
  }

  if (roleIdx < pub.playerOrder.length) {
    const currUid = pub.playerOrder[roleIdx];
    const curr = playersMap[currUid];
    const role = secret.roles[currUid];
    const seesTeam = role === 'fascist' || (role === 'hitler' && pub.playerOrder.length <= 6);
    if (!roleOpen) {
      return (
        <PassDeviceGate
          playerName={curr?.name || 'Jogador'}
          avatarIcon={curr?.avatarIcon}
          avatarColor={curr?.avatarColor}
          subtitle="Veja seu papel secreto. Os outros não olhem!"
          actionLabel={`Sou ${curr?.name} — Ver meu papel`}
          onConfirm={() => {
            playSfx('card');
            setRoleOpen(true);
          }}
        />
      );
    }
    return (
      <div className="max-w-md mx-auto surface-card p-6 text-center space-y-4">
        <div className={`rounded-2xl border-2 p-4 ${ROLE_INFO[role].color}`}>
          <p className="font-display font-bold text-3xl">{ROLE_INFO[role].label}</p>
          {seesTeam && (
            <p className="text-xs font-bold mt-2">
              Time Fascista: {pub.playerOrder.filter((id) => secret.roles[id] !== 'liberal').map((id) => `${playersMap[id]?.name} (${ROLE_INFO[secret.roles[id]].label})`).join(', ')}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setRoleOpen(false);
            setRoleIdx((i) => i + 1);
          }}
          className="btn-primary w-full py-3"
        >
          <Check className="w-4 h-4" /> Memorizei! Próximo
        </button>
      </div>
    );
  }

  if ((pub.phase === 'PRES_DISCARD' || pub.phase === 'POWER_PEEK') && unlockedFor !== pub.presidentId) {
    return (
      <PassDeviceGate
        playerName={playersMap[pub.presidentId]?.name || 'Presidente'}
        subtitle="Decisão secreta do Presidente."
        actionLabel="Ver Leis"
        onConfirm={() => setUnlockedFor(pub.presidentId)}
      />
    );
  }
  if (pub.phase === 'CHANC_ENACT' && pub.chancellorId && unlockedFor !== pub.chancellorId) {
    return (
      <PassDeviceGate
        playerName={playersMap[pub.chancellorId]?.name || 'Chanceler'}
        subtitle="Decisão secreta do Chanceler."
        actionLabel="Ver Leis"
        onConfirm={() => setUnlockedFor(pub.chancellorId)}
      />
    );
  }

  const commit = (res: ReturnType<typeof applyNominateChancellor>) => {
    setPub(res.publicState);
    setSecret(res.secretState);
    setUnlockedFor(null);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-3">
      <CoachBanner
        stepLabel={`Presidente: ${playersMap[pub.presidentId]?.name}`}
        title={`Fase: ${pub.phase.replace(/_/g, ' ')}`}
        tone="purple"
        icon={<Shield className="w-4 h-4" />}
      />
      <PolicyTracks liberal={pub.liberalPolicies} fascist={pub.fascistPolicies} tracker={pub.electionTracker} />
      <div className="surface-card p-4 text-center space-y-3">
        {pub.phase === 'NOMINATE_CHANCELLOR' && (
          <div className="flex flex-wrap justify-center gap-2">
            {getEligibleChancellorIds(pub).map((id) => (
              <button key={id} type="button" onClick={() => commit(applyNominateChancellor(pub, secret, pub.presidentId, id, playersMap))} className="btn-primary text-xs py-2 px-4">
                Nomear {playersMap[id]?.name}
              </button>
            ))}
          </div>
        )}
        {pub.phase === 'ELECTION_VOTE' && (
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                const votes: Record<string, 'JA' | 'NEIN'> = {};
                pub.playerOrder.forEach((id) => { votes[id] = 'JA'; });
                commit(applyCastSHVote(pub, { ...secret, votes }, pub.presidentId, 'JA', playersMap, true));
              }}
              className="btn-emerald text-xs py-2.5 px-5"
            >
              Maioria votou JA!
            </button>
            <button
              type="button"
              onClick={() => {
                const votes: Record<string, 'JA' | 'NEIN'> = {};
                pub.playerOrder.forEach((id) => { votes[id] = 'NEIN'; });
                commit(applyCastSHVote(pub, { ...secret, votes }, pub.presidentId, 'NEIN', playersMap, true));
              }}
              className="px-5 py-2.5 rounded-2xl bg-rose-600 text-white font-bold text-xs"
            >
              Maioria votou NEIN!
            </button>
          </div>
        )}
        {pub.phase === 'PRES_DISCARD' && (
          <div className="flex flex-wrap justify-center gap-2">
            {secret.presHand.map((pol, idx) => (
              <PolicyCardBtn key={idx} policy={pol} label="Descartar" onClick={() => commit(applyPresDiscard(pub, secret, pub.presidentId, idx))} />
            ))}
          </div>
        )}
        {pub.phase === 'CHANC_ENACT' && pub.chancellorId && (
          <div className="flex flex-wrap justify-center gap-2">
            {secret.chancHand.map((pol, idx) => (
              <PolicyCardBtn key={idx} policy={pol} label="Aprovar" onClick={() => commit(applyChancEnact(pub, secret, pub.chancellorId!, idx))} />
            ))}
          </div>
        )}
        {pub.phase === 'POWER_PEEK' && (
          <div className="space-y-2">
            <div className="flex justify-center gap-2">
              {secret.peekCards.map((pol, i) => <PolicyCardBtn key={i} policy={pol} label={`#${i + 1}`} />)}
            </div>
            <button type="button" onClick={() => commit(applyFinishPeek(pub, secret, pub.presidentId))} className="btn-primary text-xs py-2 px-5">Entendi</button>
          </div>
        )}
        {(pub.phase === 'POWER_INVESTIGATE' || pub.phase === 'POWER_SPECIAL_ELECTION' || pub.phase === 'POWER_EXECUTION') && (
          <div className="flex flex-wrap justify-center gap-2">
            {pub.playerOrder
              .filter((id) => id !== pub.presidentId && !pub.executedIds.includes(id))
              .map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    if (pub.phase === 'POWER_INVESTIGATE') commit(applyInvestigate(pub, secret, pub.presidentId, id, playersMap));
                    else if (pub.phase === 'POWER_SPECIAL_ELECTION') commit(applySpecialElection(pub, secret, pub.presidentId, id, playersMap));
                    else commit(applyExecute(pub, secret, pub.presidentId, id, playersMap));
                  }}
                  className="btn-primary text-xs py-2 px-4"
                >
                  {playersMap[id]?.name}
                </button>
              ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const secretHitlerPlugin: HubGamePlugin<SHPublicState, SHPrivateState, SHSecretState> = {
  id: 'secret-hitler',
  manifest: {
    id: 'secret-hitler',
    name: 'Secret Hitler',
    tagline: 'Dedução social, eleições e leis secretas (5–10 jog.)',
    description:
      'Liberais vs. Fascistas e Hitler! Eleja Presidente e Chanceler (Ja!/Nein!), aprove leis em segredo e use poderes presidenciais como Execução.',
    minPlayers: 5,
    maxPlayers: 10,
    avgDuration: '25–45 min',
    accentGradient: 'from-[#0EA5E9] via-[#18181B] to-[#EF4444]',
    badgeText: 'Dedução 5–10',
    path: '/games/secret-hitler/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'deduction',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Papéis secretos: Liberais (maioria), Fascistas e Hitler (distribuição oficial para 5 a 10 jogadores).',
      'Presidente nomeia Chanceler → todos votam Ja! ou Nein!. Três eleições falhas seguidas aprovam uma lei no caos.',
      'Presidente descarta 1 de 3 leis; Chanceler aprova 1 de 2. Em 5 leis fascistas libera Veto.',
      'Liberais vencem com 5 leis ou executando Hitler. Fascistas vencem com 6 leis ou elegendo Hitler Chanceler após 3 leis fascistas.',
    ],
  },
  houseRulesSchema: [],
  async init({ players, setState }) {
    await setState(createSecretHitlerMatch(players));
  },
  async onAction(ctx, action) {
    const { room, publicState, secretState } = ctx;
    if (!secretState) return;
    const isHost = room.meta.hostId === action.senderId;
    const playersMap = room.players || {};

    const commit = async (res: ReturnType<typeof applyNominateChancellor>) => {
      await ctx.updateAllPrivate(res.privateByPlayer);
      await ctx.updateSecret(res.secretState);
      await ctx.updatePublic(res.publicState);
    };

    switch (action.type) {
      case 'NOMINATE_CHANCELLOR':
        await commit(applyNominateChancellor(publicState, secretState, action.senderId, String(action.payload?.targetId || ''), playersMap));
        break;
      case 'CAST_VOTE':
        await commit(applyCastSHVote(publicState, secretState, action.senderId, (action.payload?.vote || 'NEIN') as 'JA' | 'NEIN', playersMap, false));
        break;
      case 'FORCE_TALLY_VOTES':
        if (!isHost) return;
        await commit(applyCastSHVote(publicState, secretState, action.senderId, 'NEIN', playersMap, true));
        break;
      case 'PRES_DISCARD':
        await commit(applyPresDiscard(publicState, secretState, action.senderId, Number(action.payload?.index ?? 0)));
        break;
      case 'CHANC_ENACT':
        await commit(applyChancEnact(publicState, secretState, action.senderId, Number(action.payload?.keepIndex ?? 0)));
        break;
      case 'PROPOSE_VETO':
        await commit(applyProposeVeto(publicState, secretState, action.senderId));
        break;
      case 'DECIDE_VETO':
        await commit(applyDecideVeto(publicState, secretState, action.senderId, Boolean(action.payload?.accept)));
        break;
      case 'FINISH_PEEK':
        await commit(applyFinishPeek(publicState, secretState, action.senderId));
        break;
      case 'INVESTIGATE_PLAYER':
        await commit(applyInvestigate(publicState, secretState, action.senderId, String(action.payload?.targetId || ''), playersMap));
        break;
      case 'PICK_SPECIAL_PRESIDENT':
        await commit(applySpecialElection(publicState, secretState, action.senderId, String(action.payload?.targetId || ''), playersMap));
        break;
      case 'EXECUTE_PLAYER':
        await commit(applyExecute(publicState, secretState, action.senderId, String(action.payload?.targetId || ''), playersMap));
        break;
      case 'PLAY_AGAIN':
        if (!isHost) return;
        {
          const roster = Object.values(playersMap).filter((p) => p.role !== 'spectator');
          const snap = createSecretHitlerMatch(roster);
          if (snap.privateByPlayer) await ctx.updateAllPrivate(snap.privateByPlayer);
          if (snap.secretState) await ctx.updateSecret(snap.secretState);
          await ctx.updatePublic(snap.publicState);
        }
        break;
    }
  },
  render: SecretHitlerOnlineView,
  renderLocal: SecretHitlerLocalMode,
};

export default secretHitlerPlugin;
