import type { HouseRuleField, HubGamePlugin } from '@hub/game-sdk';

export interface EmbeddedPluginEntry {
  id: string;
  label: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  loader: () => Promise<{ default: HubGamePlugin<any, any, any> }>;
  houseRulesSchema: HouseRuleField[];
}

/**
 * Registry of embedded (in-Hub, zero-reload) game plugins.
 * Sprints 1–5 register their lazy-loaded plugins here so players stay inside
 * the same persistent Hub lobby across games.
 */
const EMBEDDED_PLUGINS: Record<string, EmbeddedPluginEntry> = {
  wavelength: {
    id: 'wavelength',
    label: 'Sintonia',
    loader: () => import('../../../games/wavelength/src/plugin'),
    houseRulesSchema: [
      {
        key: 'gameMode',
        label: 'Modo de Jogo',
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
    ],
  },
  'just-one': {
    id: 'just-one',
    label: 'Só Uma',
    loader: () => import('../../../games/just-one/src/plugin'),
    houseRulesSchema: [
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
        type: 'boolean',
        defaultValue: true,
      },
      {
        key: 'autoCancelIdentical',
        label: 'Pré-anular dicas idênticas',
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
    ],
  },
  perfil: {
    id: 'perfil',
    label: 'Perfil 20 Dicas',
    loader: () => import('../../../games/perfil/src/plugin'),
    houseRulesSchema: [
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
    ],
  },
  cah: {
    id: 'cah',
    label: 'Cartas Contra a Humanidade',
    loader: () => import('../../../games/cah/src/plugin'),
    houseRulesSchema: [
      {
        key: 'contentRating',
        label: 'Filtro de Conteúdo',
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
        type: 'boolean',
        defaultValue: true,
      },
      {
        key: 'randoBot',
        label: 'Bot Rando Cardrissian',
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
    ],
  },
};

export function getEmbeddedPluginEntry(gameId: string): EmbeddedPluginEntry | null {
  return EMBEDDED_PLUGINS[gameId] || null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function loadEmbeddedPlugin(gameId: string): Promise<HubGamePlugin<any, any, any> | null> {
  const entry = EMBEDDED_PLUGINS[gameId];
  if (!entry) return null;
  const mod = await entry.loader();
  return mod.default;
}

export function listEmbeddedPluginIds(): string[] {
  return Object.keys(EMBEDDED_PLUGINS);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function loadAllEmbeddedPlugins(): Promise<HubGamePlugin<any, any, any>[]> {
  const entries = Object.values(EMBEDDED_PLUGINS);
  const mods = await Promise.all(entries.map((e) => e.loader()));
  return mods.map((m) => m.default);
}
