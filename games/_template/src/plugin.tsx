import React, { useState } from 'react';
import {
  ActionLogFeed,
  DiceRoller,
  SyncedTimer,
  type ActionLogItem,
  type GameRenderProps,
  type HubGamePlugin,
  type LocalGameRenderProps,
} from '@hub/game-sdk';

interface TemplatePublicState {
  round: number;
  activePlayerId: string;
  lastRoll: number[];
  turnEndsAt: number | null;
  logs: ActionLogItem[];
}

interface TemplatePrivateState {
  secretNumber: number;
}

const TemplateOnlineView: React.FC<GameRenderProps<TemplatePublicState, TemplatePrivateState>> = ({
  room,
  uid,
  publicState,
  privateState,
  houseRules,
  serverOffset,
  dispatchAction,
  returnToLobby,
}) => {
  if (!publicState) return null;
  const isMyTurn = publicState.activePlayerId === uid;
  const turnSec = Number(houseRules.turnSeconds || 30);

  return (
    <div className="max-w-3xl mx-auto p-4 space-y-4">
      <div className="rounded-3xl bg-white dark:bg-[#14141C] border border-slate-200 dark:border-white/10 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-2xl">Template Plugin</h2>
            <p className="text-xs text-slate-500">
              Rodada {publicState.round} • Seu número secreto (privado):{' '}
              <strong className="text-[#7C3AED] dark:text-[#C084FC]">
                {privateState?.secretNumber ?? '—'}
              </strong>
            </p>
          </div>
          <SyncedTimer
            endsAt={publicState.turnEndsAt}
            durationSec={turnSec}
            serverOffset={serverOffset}
            compact
          />
        </div>

        <div className="flex flex-col items-center gap-3 py-4">
          <DiceRoller values={publicState.lastRoll || [1, 6]} size="lg" />
          <button
            type="button"
            disabled={!isMyTurn}
            onClick={() => dispatchAction('ROLL_AND_PASS', {})}
            className="px-6 py-3 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white font-bold disabled:opacity-45"
          >
            {isMyTurn
              ? 'Rolar & Passar a Vez'
              : `Aguardando ${room.players[publicState.activePlayerId]?.name || '...'}`}
          </button>
        </div>

        <ActionLogFeed entries={publicState.logs || []} />

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => returnToLobby()}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-white/10 text-xs font-bold"
          >
            Voltar ao Lobby
          </button>
        </div>
      </div>
    </div>
  );
};

const TemplateLocalView: React.FC<LocalGameRenderProps> = ({ onExit }) => {
  const [roll, setRoll] = useState([1, 6]);
  return (
    <div className="max-w-md mx-auto p-6 space-y-4 text-center">
      <h2 className="font-display font-bold text-2xl">Template — Modo Local (Offline)</h2>
      <DiceRoller values={roll} size="lg" />
      <div className="flex justify-center gap-2">
        <button
          type="button"
          onClick={() =>
            setRoll([Math.floor(Math.random() * 6) + 1, Math.floor(Math.random() * 6) + 1])
          }
          className="px-5 py-2.5 rounded-2xl bg-emerald-500 text-white font-bold text-sm"
        >
          Rolar Dados
        </button>
        <button
          type="button"
          onClick={onExit}
          className="px-5 py-2.5 rounded-2xl bg-slate-200 dark:bg-white/10 font-bold text-sm"
        >
          Sair
        </button>
      </div>
    </div>
  );
};

export const templatePlugin: HubGamePlugin<TemplatePublicState, TemplatePrivateState> = {
  id: '_template',
  manifest: {
    id: '_template',
    name: 'Jogo Template',
    tagline: 'Base modular HubGamePlugin',
    description: 'Exemplo mínimo de plugin embutido com estado público/privado e modo local.',
    minPlayers: 2,
    maxPlayers: 8,
    avgDuration: '10 min',
    accentGradient: 'from-[#6D28D9] to-[#10B981]',
    badgeText: 'Template',
    path: '/games/_template/',
    devPort: 5176,
    status: 'beta',
    runtime: 'embedded',
    category: 'party',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Cada jogador recebe um número secreto armazenado em gameState/private/{uid}.',
      'Na sua vez, role os dados para passar o turno ao próximo jogador.',
    ],
  },
  houseRulesSchema: [
    {
      key: 'turnSeconds',
      label: 'Tempo por turno (seg)',
      type: 'select',
      defaultValue: 30,
      options: [
        { value: 15, label: '15s' },
        { value: 30, label: '30s' },
        { value: 60, label: '60s' },
      ],
    },
    {
      key: 'allowSpectators',
      label: 'Permitir espectadores',
      type: 'boolean',
      defaultValue: true,
    },
  ],
  async init({ players, houseRules, serverOffset, setState }) {
    const privateByPlayer: Record<string, TemplatePrivateState> = {};
    players.forEach((p) => {
      privateByPlayer[p.id] = { secretNumber: Math.floor(Math.random() * 100) + 1 };
    });
    const turnSec = Number(houseRules.turnSeconds || 30);
    await setState({
      publicState: {
        round: 1,
        activePlayerId: players[0]?.id || '',
        lastRoll: [1, 1],
        turnEndsAt: Date.now() + serverOffset + turnSec * 1000,
        logs: [{ id: 'start', text: 'Partida iniciada!', timestamp: Date.now(), tone: 'success' }],
      },
      privateByPlayer,
      secretState: { createdAt: Date.now() },
    });
  },
  async onAction({ room, publicState, serverOffset, updatePublic }, action) {
    if (action.type !== 'ROLL_AND_PASS') return;
    if (action.senderId !== publicState.activePlayerId) return;

    const ids = Object.values(room.players)
      .filter((p) => p.role !== 'spectator')
      .map((p) => p.id);
    const curIdx = ids.indexOf(publicState.activePlayerId);
    const nextId = ids[(curIdx + 1) % ids.length] || publicState.activePlayerId;
    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const turnSec = Number(room.houseRules?.['_template']?.turnSeconds || 30);

    await updatePublic({
      ...publicState,
      round: (curIdx + 1) % ids.length === 0 ? publicState.round + 1 : publicState.round,
      activePlayerId: nextId,
      lastRoll: [d1, d2],
      turnEndsAt: Date.now() + serverOffset + turnSec * 1000,
      logs: [
        {
          id: `${Date.now()}`,
          text: `${room.players[action.senderId]?.name} rolou ${d1}+${d2} = ${d1 + d2}.`,
          timestamp: Date.now(),
          tone: 'info',
        },
        ...(publicState.logs || []),
      ].slice(0, 20),
    });
  },
  render: TemplateOnlineView,
  renderLocal: TemplateLocalView,
};

export default templatePlugin;
