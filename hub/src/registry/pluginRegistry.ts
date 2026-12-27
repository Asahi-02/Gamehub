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
  'fake-artist': {
    id: 'fake-artist',
    label: 'O Artista Falso',
    loader: () => import('../../../games/fake-artist/src/plugin'),
    houseRulesSchema: [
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
    ],
  },
  perudo: {
    id: 'perudo',
    label: 'Perudo',
    loader: () => import('../../../games/perudo/src/plugin'),
    houseRulesSchema: [
      {
        key: 'startingDice',
        label: 'Dados Iniciais por Jogador',
        type: 'select',
        defaultValue: 5,
        options: [
          { value: 3, label: '3 dados (Rápido)' },
          { value: 4, label: '4 dados (Médio)' },
          { value: 5, label: '5 dados (Clássico)' },
        ],
      },
      {
        key: 'acesWild',
        label: 'Ás (1) como curinga',
        type: 'boolean',
        defaultValue: true,
      },
      {
        key: 'palaficoEnabled',
        label: 'Rodada Palafico',
        type: 'boolean',
        defaultValue: true,
      },
      {
        key: 'exactCallEnabled',
        label: 'Permitir gritar "Exato!" (Calza)',
        type: 'boolean',
        defaultValue: false,
      },
      {
        key: 'turnSeconds',
        label: 'Tempo por Jogada',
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
  coup: {
    id: 'coup',
    label: 'Coup',
    loader: () => import('../../../games/coup/src/plugin'),
    houseRulesSchema: [
      {
        key: 'challengeWindowSec',
        label: 'Janela de Contestação / Bloqueio',
        type: 'select',
        defaultValue: 12,
        options: [
          { value: 8, label: '8s (Rápido)' },
          { value: 12, label: '12s (Padrão)' },
          { value: 15, label: '15s' },
          { value: 20, label: '20s (Calmo)' },
        ],
      },
      {
        key: 'startingCoins',
        label: 'Moedas Iniciais',
        type: 'select',
        defaultValue: 2,
        options: [
          { value: 2, label: '2 moedas (Clássico)' },
          { value: 3, label: '3 moedas (Acelerado)' },
        ],
      },
    ],
  },
  'card-sandbox': {
    id: 'card-sandbox',
    label: 'Mesa Livre de Baralho',
    loader: () => import('../../../games/card-sandbox/src/plugin'),
    houseRulesSchema: [
      {
        key: 'deckCount',
        label: 'Quantidade de Baralhos',
        type: 'select',
        defaultValue: 1,
        options: [
          { value: 1, label: '1 Baralho (52 cartas)' },
          { value: 2, label: '2 Baralhos (104 cartas)' },
        ],
      },
      {
        key: 'includeJokers',
        label: 'Incluir Coringas (2 por baralho)',
        type: 'boolean',
        defaultValue: true,
      },
      {
        key: 'initialDeal',
        label: 'Cartas Iniciais por Jogador',
        type: 'select',
        defaultValue: 5,
        options: [
          { value: 0, label: '0 (Começar vazio)' },
          { value: 5, label: '5 cartas' },
          { value: 7, label: '7 cartas' },
          { value: 9, label: '9 cartas' },
          { value: 11, label: '11 cartas' },
        ],
      },
    ],
  },
  domino: {
    id: 'domino',
    label: 'Dominó Clássico',
    loader: () => import('../../../games/domino/src/plugin'),
    houseRulesSchema: [
      {
        key: 'mode',
        label: 'Modo de Jogo',
        type: 'select',
        defaultValue: 'auto',
        options: [
          { value: 'auto', label: 'Automático (2v2 com 4 jog.)' },
          { value: 'teams', label: 'Duplas (2v2)' },
          { value: 'ffa', label: 'Individual' },
        ],
      },
      {
        key: 'boneyardEnabled',
        label: 'Compra no Dorme',
        type: 'boolean',
        defaultValue: true,
      },
      {
        key: 'targetPoints',
        label: 'Meta de Pontos',
        type: 'select',
        defaultValue: 50,
        options: [
          { value: 1, label: '1 rodada rápida' },
          { value: 50, label: '50 pts (Curto)' },
          { value: 100, label: '100 pts (Clássico)' },
        ],
      },
    ],
  },
  truco: {
    id: 'truco',
    label: 'Truco',
    loader: () => import('../../../games/truco/src/plugin'),
    houseRulesSchema: [
      {
        key: 'variant',
        label: 'Variante',
        type: 'select',
        defaultValue: 'paulista',
        options: [
          { value: 'paulista', label: 'Truco Paulista (Vira / manilha variável)' },
          { value: 'mineiro', label: 'Truco Mineiro (Manilhas fixas)' },
        ],
      },
      {
        key: 'targetPoints',
        label: 'Meta de Pontos',
        type: 'select',
        defaultValue: 12,
        options: [
          { value: 12, label: '12 pontos (Clássico)' },
          { value: 6, label: '6 pontos (Rápido)' },
        ],
      },
      {
        key: 'ironHandEnabled',
        label: 'Mão de Ferro no 11×11',
        type: 'boolean',
        defaultValue: true,
      },
    ],
  },
  poker: {
    id: 'poker',
    label: "Poker Texas Hold'em",
    loader: () => import('../../../games/poker/src/plugin'),
    houseRulesSchema: [
      {
        key: 'startingChips',
        label: 'Fichas Iniciais',
        type: 'select',
        defaultValue: 1000,
        options: [
          { value: 500, label: '500 fichas' },
          { value: 1000, label: '1.000 fichas' },
          { value: 2000, label: '2.000 fichas' },
        ],
      },
      {
        key: 'smallBlind',
        label: 'Small Blind Inicial',
        type: 'select',
        defaultValue: 10,
        options: [
          { value: 10, label: '10 / 20' },
          { value: 25, label: '25 / 50' },
          { value: 50, label: '50 / 100' },
        ],
      },
      {
        key: 'blindEscalationHands',
        label: 'Subir Blinds a cada',
        type: 'select',
        defaultValue: 5,
        options: [
          { value: 0, label: 'Blinds fixos' },
          { value: 5, label: '5 mãos (Dobra)' },
          { value: 8, label: '8 mãos (Dobra)' },
        ],
      },
      {
        key: 'turnSeconds',
        label: 'Tempo por Jogada',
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
  buraco: {
    id: 'buraco',
    label: 'Buraco / Tranca',
    loader: () => import('../../../games/buraco/src/plugin'),
    houseRulesSchema: [
      {
        key: 'variant',
        label: 'Modalidade',
        type: 'select',
        defaultValue: 'aberto',
        options: [
          { value: 'aberto', label: 'Buraco Aberto' },
          { value: 'fechado', label: 'Buraco Fechado (Só sequências)' },
          { value: 'tranca', label: 'Tranca (3 preto tranca lixo)' },
        ],
      },
      {
        key: 'targetPoints',
        label: 'Meta de Pontos',
        type: 'select',
        defaultValue: 1500,
        options: [
          { value: 1, label: '1 rodada rápida' },
          { value: 1500, label: '1.500 pts (Clássico)' },
          { value: 3000, label: '3.000 pts (Longo)' },
        ],
      },
    ],
  },
  'skull-king': {
    id: 'skull-king',
    label: 'Skull King',
    loader: () => import('../../../games/skull-king/src/plugin'),
    houseRulesSchema: [
      {
        key: 'totalRounds',
        label: 'Número de Rodadas',
        type: 'select',
        defaultValue: 10,
        options: [
          { value: 5, label: '5 rodadas (Rápido)' },
          { value: 7, label: '7 rodadas (Médio)' },
          { value: 10, label: '10 rodadas (Clássico)' },
        ],
      },
      {
        key: 'krakenEnabled',
        label: 'Incluir Kraken',
        type: 'boolean',
        defaultValue: true,
      },
      {
        key: 'whiteWhaleEnabled',
        label: 'Incluir Baleia Branca',
        type: 'boolean',
        defaultValue: true,
      },
    ],
  },
  'exploding-kittens': {
    id: 'exploding-kittens',
    label: 'Exploding Kittens',
    loader: () => import('../../../games/exploding-kittens/src/plugin'),
    houseRulesSchema: [
      {
        key: 'startingHandSize',
        label: 'Cartas Iniciais (+1 Desarme)',
        type: 'select',
        defaultValue: 5,
        options: [
          { value: 5, label: '5 cartas + Desarme (Rápido)' },
          { value: 7, label: '7 cartas + Desarme (Clássico)' },
        ],
      },
      {
        key: 'nopeWindowSec',
        label: 'Janela de NOPE!',
        type: 'select',
        defaultValue: 8,
        options: [
          { value: 6, label: '6s (Frenético)' },
          { value: 8, label: '8s (Padrão)' },
          { value: 12, label: '12s (Calmo)' },
        ],
      },
    ],
  },
  'secret-hitler': {
    id: 'secret-hitler',
    label: 'Secret Hitler',
    loader: () => import('../../../games/secret-hitler/src/plugin'),
    houseRulesSchema: [],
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
