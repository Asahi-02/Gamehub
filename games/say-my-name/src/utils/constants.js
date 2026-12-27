export const APP_NAME = 'Guess Who';
export const MAX_PLAYERS = 8;
export const MIN_PLAYERS_TEAMS = 4;
export const MIN_PLAYERS_FFA = 3;

export const GAME_MODES = {
  TEAMS: 'TEAMS',
  FFA: 'FFA',
};

export const CATEGORIES = {
  PERSONALIDADES: {
    id: 'PERSONALIDADES',
    label: 'Personalidades',
    shortLabel: 'Personalidades',
    field: 'personalidade',
    subtypeField: 'subtipo_personalidade',
    colorHex: '#10B981',
    bgClass: 'bg-emerald-500',
    bgSoftClass: 'bg-emerald-50 dark:bg-emerald-500/15',
    borderClass: 'border-emerald-500',
    textClass: 'text-emerald-700 dark:text-emerald-300',
    badgeClass: 'bg-emerald-500 text-white',
    gradient: 'from-[#10B981] to-[#059669]',
  },
  FILMES_TV_MUSICA: {
    id: 'FILMES_TV_MUSICA',
    label: 'Filmes, Televisão e Música',
    shortLabel: 'Filmes, TV e Música',
    field: 'filmes_tv_musica',
    subtypeField: 'subtipo_filmes_tv_musica',
    colorHex: '#C084FC',
    bgClass: 'bg-[#C084FC]',
    bgSoftClass: 'bg-purple-50 dark:bg-[#C084FC]/15',
    borderClass: 'border-[#C084FC]',
    textClass: 'text-purple-700 dark:text-[#E9D5FF]',
    badgeClass: 'bg-[#A855F7] text-white',
    gradient: 'from-[#C084FC] to-[#9333EA]',
  },
  VALE_TUDO: {
    id: 'VALE_TUDO',
    label: 'Vale Tudo',
    shortLabel: 'Vale Tudo',
    field: 'vale_tudo',
    subtypeField: 'subtipo_vale_tudo',
    colorHex: '#6D28D9',
    bgClass: 'bg-[#6D28D9]',
    bgSoftClass: 'bg-violet-50 dark:bg-[#6D28D9]/20',
    borderClass: 'border-[#6D28D9]',
    textClass: 'text-violet-800 dark:text-violet-300',
    badgeClass: 'bg-[#6D28D9] text-white',
    gradient: 'from-[#7C3AED] to-[#5B21B6]',
  },
};

export const CATEGORY_LIST = [
  CATEGORIES.PERSONALIDADES,
  CATEGORIES.FILMES_TV_MUSICA,
  CATEGORIES.VALE_TUDO,
];

export const TURN_DURATIONS = [10, 20, 30, 45, 60, 120, 300];

export const LIGHTNING_DURATIONS = [
  { value: 0, label: 'Sem limite' },
  { value: 15, label: '15s' },
  { value: 30, label: '30s' },
  { value: 45, label: '45s' },
  { value: 60, label: '60s' },
];

export const PASS_LIMIT_OPTIONS = [
  { value: 0, label: 'Ilimitado' },
  { value: 1, label: '1 por turno' },
  { value: 2, label: '2 por turno' },
  { value: 3, label: '3 por turno' },
];

export const REACTION_EMOJIS = ['😂', '🔥', '🤯', '👏', '😱'];

export const DECK_THEME_FILTERS = [
  { id: 'FILMES', label: 'Filmes', keywords: ['filme', 'ator', 'atriz', 'diretor'] },
  { id: 'SERIES_ANIME', label: 'Séries & Animes', keywords: ['série', 'anime', 'desenho', 'programa'] },
  { id: 'MUSICA', label: 'Música', keywords: ['música', 'cantor', 'cantora', 'músico', 'compositor', 'dupla', 'musical'] },
  { id: 'ESPORTES', label: 'Esportes', keywords: ['atleta', 'esporte'] },
  { id: 'PERSONAGENS', label: 'Personagens & Heróis', keywords: ['personagem', 'super-herói', 'vilão', 'mitologia', 'lenda', 'lendário'] },
  { id: 'HISTORIA_CIENCIA', label: 'História & Ciência', keywords: ['histórico', 'cientista', 'astronauta', 'ciência', 'astronomia', 'química', 'autor', 'autora', 'monarca', 'filósofo', 'empresário', 'político'] },
];

export const PHASES = {
  LOBBY: 'LOBBY',
  DRAFT: 'DRAFT',
  RODADA_1: 'RODADA_1',
  PLACAR_1: 'PLACAR_1',
  RODADA_2: 'RODADA_2',
  PLACAR_2: 'PLACAR_2',
  PRE_RELAMPAGO: 'PRE_RELAMPAGO',
  RODADA_RELAMPAGO: 'RODADA_RELAMPAGO',
  PLACAR_RELAMPAGO: 'PLACAR_RELAMPAGO',
  RODADA_3: 'RODADA_3',
  DESEMPATE_RELAMPAGO: 'DESEMPATE_RELAMPAGO',
  PLACAR_FINAL: 'PLACAR_FINAL',
  // FFA
  DRAFT_FFA: 'DRAFT_FFA',
  FFA_RODADA_1: 'FFA_RODADA_1',
  FFA_PLACAR_1: 'FFA_PLACAR_1',
  FFA_RODADA_2: 'FFA_RODADA_2',
  FFA_PLACAR_2: 'FFA_PLACAR_2',
  FFA_RODADA_3: 'FFA_RODADA_3',
};

export const ROUND_RULES = {
  [PHASES.RODADA_1]: {
    title: 'Rodada 1 — Descrição Livre',
    shortTitle: 'Descrição Livre',
    badge: 'Rodada 1',
    canPass: true,
    foulEndsTurn: false,
    summary: 'Fale livremente, cantarole, gesticule e diga o subtipo para sua equipe acertar suas 5 cartas.',
    bullets: [
      'Cada jogador recebeu 5 cartas embaralhadas do baralho da partida.',
      'Permitido passar a carta (ela volta para sua mão no próximo turno).',
      'PROIBIDO dizer palavras da carta, derivados, traduções ou a Palavra-Chave.',
      'Falta desconta -1 ponto e passa a carta sem encerrar o turno.',
    ],
  },
  [PHASES.RODADA_2]: {
    title: 'Rodada 2 — Uma Única Palavra',
    shortTitle: 'Apenas 1 Palavra',
    badge: 'Rodada 2',
    canPass: true,
    foulEndsTurn: false,
    summary: 'Diga apenas 1 palavra por carta + gestos/atuação com suas 5 novas cartas.',
    bullets: [
      'As cartas da partida foram reembaralhadas e redistribuídas (5 por jogador).',
      'Passar ou errar move a carta para a pilha temporária do turno.',
      'Falta desconta -1 ponto e passa a carta sem encerrar o turno.',
      'Se suas cartas do turno acabarem, as passadas só voltam no seu próximo turno.',
    ],
  },
  [PHASES.RODADA_3]: {
    title: 'Rodada 3 — Mímica Pura',
    shortTitle: 'Mímica Pura',
    badge: 'Rodada 3',
    canPass: true,
    foulEndsTurn: false,
    summary: 'Apenas mímica! Zero palavras, zero sons com suas 5 cartas da reta final.',
    bullets: [
      'As cartas da partida foram reembaralhadas e redistribuídas (5 por jogador).',
      'Passar ou errar move a carta para a pilha temporária do turno.',
      'Falta desconta -1 ponto e passa a carta sem encerrar o turno.',
      'Quem zerar a mão primeiro aguarda os demais fecharem a rodada!',
    ],
  },
  [PHASES.FFA_RODADA_1]: {
    title: 'Rodada 1 — Personalidades',
    shortTitle: 'Personalidades',
    badge: 'FFA • Rodada 1',
    canPass: true,
    foulEndsTurn: false,
    category: 'PERSONALIDADES',
    summary: 'Descrição livre na categoria Personalidades. Todos competem!',
    bullets: [
      'Todos os outros jogadores competem simultaneamente.',
      'Permitido passar a carta (vai para a pilha temporária do turno).',
      'Falta desconta -1 ponto e passa a carta sem encerrar o turno.',
      'Quem acertar + quem deu a dica ganham +1 ponto cada!',
    ],
  },
  [PHASES.FFA_RODADA_2]: {
    title: 'Rodada 2 — Filmes, TV e Música',
    shortTitle: 'Filmes, TV e Música',
    badge: 'FFA • Rodada 2',
    canPass: true,
    foulEndsTurn: false,
    category: 'FILMES_TV_MUSICA',
    summary: 'Descrição livre na categoria Filmes, Televisão e Música.',
    bullets: [
      'Todos os outros jogadores competem simultaneamente.',
      'Permitido passar a carta; Falta tira -1 ponto sem encerrar o turno.',
      'Quem acertar + quem deu a dica ganham +1 ponto cada!',
    ],
  },
  [PHASES.FFA_RODADA_3]: {
    title: 'Rodada 3 — Vale Tudo',
    shortTitle: 'Vale Tudo',
    badge: 'FFA • Rodada 3',
    canPass: true,
    foulEndsTurn: false,
    category: 'VALE_TUDO',
    summary: 'Descrição livre na categoria Vale Tudo. Reta final!',
    bullets: [
      'Todos os outros jogadores competem simultaneamente.',
      'Permitido passar a carta; Falta tira -1 ponto sem encerrar o turno.',
      'Quem acertar + quem deu a dica ganham +1 ponto cada!',
    ],
  },
};

export const AVATAR_ICONS = [
  '🦊', '🐼', '🦁', '🐙', '🦄', '🐸',
  '🚀', '⚡', '🎭', '🎸', '👑', '💎',
  '🌟', '🔥', '🎯', '🧩',
];

export const AVATAR_COLORS = [
  '#7C3AED',
  '#10B981',
  '#C084FC',
  '#6D28D9',
  '#059669',
  '#8B5CF6',
  '#EC4899',
  '#0EA5E9',
];

export const TEAM_COLOR_PRESETS = [
  { id: 'emerald', name: 'Equipe Esmeralda', color: '#10B981', badgeBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40' },
  { id: 'purple', name: 'Equipe Roxo', color: '#7C3AED', badgeBg: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/40' },
  { id: 'lilac', name: 'Equipe Lilás', color: '#C084FC', badgeBg: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-400/40' },
  { id: 'teal', name: 'Equipe Turquesa', color: '#14B8A6', badgeBg: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/40' },
];
