import { ref, get, onValue, set, runTransaction } from 'firebase/database';
import { db } from './firebase';
import type { GameManifest, GameResultPayload, HubRankingEntry, HubRoom } from './types';

export const HUB_GAMES_CATALOG: GameManifest[] = [
  {
    id: 'say-my-name',
    name: 'Guess Who',
    tagline: 'Adivinhação, mímica e Rodada Relâmpago',
    description:
      'Descreva, resuma em uma palavra e faça mímica com sua equipe ou no Todos contra Todos. Inclui baralho de 260 cartas e Modo Local offline.',
    minPlayers: 3,
    maxPlayers: 8,
    avgDuration: '15–30 min',
    accentGradient: 'from-[#6D28D9] via-[#7C3AED] to-[#10B981]',
    badgeText: 'Party Game',
    path: '/games/say-my-name/',
    devPort: 5174,
    status: 'ready',
    runtime: 'standalone',
    category: 'party',
    supportsTeams: true,
    supportsLocalMode: true,
    quickRules: [
      'Rodada 1 (Descrição Livre): fale livremente sem dizer palavras da carta ou a Palavra-Chave.',
      'Rodada 2 (1 Palavra): diga apenas uma única palavra + gestos.',
      'Rodada Relâmpago: leia os 3 itens e todos disputam a Palavra-Chave.',
      'Rodada 3 (Mímica Pura): zero palavras e zero sons!',
    ],
  },
  {
    id: 'monopoly',
    name: 'Empório Magnata',
    tagline: 'Escrituras, leilões e estratégia imobiliária',
    description:
      'Baseado em Monopoly para 2 a 8 jogadores: Cartas de Escritura, animações de dados e peões, Modo Clássico e Turbo, JSON customizável e Modo Local offline.',
    minPlayers: 2,
    maxPlayers: 8,
    avgDuration: '30–90 min',
    accentGradient: 'from-[#10B981] via-[#7C3AED] to-[#C084FC]',
    badgeText: 'Tabuleiro',
    path: '/games/monopoly/',
    devPort: 5175,
    status: 'ready',
    runtime: 'standalone',
    category: 'board',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Role 2 dados, avance e compre terrenos para receber a Carta de Escritura.',
      'Complete todas as propriedades de uma cor para formar Monopólio (aluguel 2× e casas/hotel).',
      'Recusar compra pode levar a leilão em tempo real com timer reiniciando a cada lance.',
      'Troque dinheiro, imóveis e cartas de prisão com outros jogadores a qualquer momento.',
    ],
  },
  {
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
  {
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
  {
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
  {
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
];

export function isLocalDevHost(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1'
  );
}

export function getGameLaunchUrl(gameId: string, roomCode: string): string {
  const manifest = HUB_GAMES_CATALOG.find((g) => g.id === gameId);
  const code = roomCode.trim().toUpperCase();
  const basePath = manifest?.path || `/games/${gameId}/`;
  if (isLocalDevHost() && manifest?.devPort) {
    return `http://${window.location.hostname}:${manifest.devPort}${basePath}?room=${code}&fromHub=1`;
  }
  return `${basePath}?room=${code}&fromHub=1`;
}

export function getHubLobbyUrl(roomCode?: string): string {
  const suffix = roomCode ? `/?hubRoom=${roomCode.trim().toUpperCase()}` : '/';
  if (isLocalDevHost()) {
    return `http://${window.location.hostname}:5173${suffix}`;
  }
  return suffix;
}

export async function getHubRoom(roomCode: string): Promise<HubRoom | null> {
  if (!db || !roomCode) return null;
  const code = roomCode.trim().toUpperCase();
  const snap = await get(ref(db, `hubRooms/${code}`));
  return snap.exists() ? (snap.val() as HubRoom) : null;
}

export function subscribeHubRoom(
  roomCode: string,
  callback: (room: HubRoom | null) => void
): () => void {
  if (!db || !roomCode) {
    callback(null);
    return () => {};
  }
  const code = roomCode.trim().toUpperCase();
  return onValue(ref(db, `hubRooms/${code}`), (snap) => {
    callback(snap.exists() ? (snap.val() as HubRoom) : null);
  });
}

/**
 * Reports the final result of a match to the Hub global rankings.
 * Safe against duplicate calls using `matchId` as an idempotency key.
 * Should be invoked only by the room host.
 */
export async function reportGameResult(payload: GameResultPayload): Promise<boolean> {
  if (!db || !payload?.matchId) return false;

  const matchRef = ref(db, `hubRankings/matches/${payload.matchId}`);
  const existing = await get(matchRef);
  if (existing.exists()) {
    return false;
  }

  const now = payload.playedAt || Date.now();
  await set(matchRef, {
    ...payload,
    playedAt: now,
  });

  await Promise.all(
    payload.players.map((p) => {
      const playerRankRef = ref(db, `hubRankings/players/${p.uid}`);
      return runTransaction(playerRankRef, (current: HubRankingEntry | null) => {
        const prev = current || {
          uid: p.uid,
          name: p.name,
          avatarIcon: p.avatarIcon,
          avatarColor: p.avatarColor,
          wins: 0,
          gamesPlayed: 0,
          totalPoints: 0,
          lastPlayedAt: now,
        };
        return {
          uid: p.uid,
          name: p.name || prev.name,
          avatarIcon: p.avatarIcon || prev.avatarIcon,
          avatarColor: p.avatarColor || prev.avatarColor,
          wins: (prev.wins || 0) + (p.won ? 1 : 0),
          gamesPlayed: (prev.gamesPlayed || 0) + 1,
          totalPoints: (prev.totalPoints || 0) + Math.max(0, Math.round(p.score || 0)),
          lastPlayedAt: now,
        };
      });
    })
  );

  return true;
}

/**
 * Returns the player (and clears activeGame when called by host) back to the Hub Lobby.
 */
export async function returnToHubLobby(roomCode?: string, isHost = false): Promise<void> {
  if (db && roomCode && isHost) {
    const code = roomCode.trim().toUpperCase();
    try {
      await set(ref(db, `hubRooms/${code}/activeGame`), null);
    } catch {
      // ignore if room was created outside Hub
    }
  }
  if (typeof window !== 'undefined') {
    window.location.href = getHubLobbyUrl(roomCode);
  }
}

export function getUrlRoomParams(): { roomCode: string; fromHub: boolean } {
  if (typeof window === 'undefined') return { roomCode: '', fromHub: false };
  const params = new URLSearchParams(window.location.search);
  return {
    roomCode: (params.get('room') || '').trim().toUpperCase(),
    fromHub: params.get('fromHub') === '1',
  };
}
