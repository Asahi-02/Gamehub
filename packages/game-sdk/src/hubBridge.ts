import { ref, get, onValue, set, runTransaction } from 'firebase/database';
import { db } from './firebase';
import type {
  GameManifest,
  GameResultPayload,
  HubRankingEntry,
  HubRoom,
  HubSessionScoreEntry,
} from './types';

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
  {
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
  {
    id: 'perudo',
    name: 'Perudo',
    tagline: 'Blefe clássico com dados ocultos (Liar’s Dice)',
    description:
      'Cada jogador tem um copo privado de dados. Aumente as apostas sobre o total da mesa ou grite "Duvidar!" para revelar tudo e eliminar um dado.',
    minPlayers: 2,
    maxPlayers: 8,
    avgDuration: '15–25 min',
    accentGradient: 'from-[#F59E0B] via-[#7C3AED] to-[#10B981]',
    badgeText: 'Dados & Blefe',
    path: '/games/perudo/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'dice',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Cada jogador vê apenas os próprios dados dentro do copo privado.',
      'Na sua vez, aumente a aposta (quantidade ou face) ou grite "Duvidar!".',
      'Com Ás Curinga ligado, faces 1 contam como qualquer número apostado.',
      'Na rodada Palafico (quando alguém fica com 1 dado pela 1ª vez), Ás não é curinga e só quem tem 1 dado troca a face.',
    ],
  },
  {
    id: 'coup',
    name: 'Coup',
    tagline: 'Blefe, política e eliminação relâmpago',
    description:
      'Cada jogador tem 2 influências secretas e pode alegar qualquer personagem! Duvide, bloqueie, dê Golpe de Estado e seja o último sobrevivente.',
    minPlayers: 2,
    maxPlayers: 6,
    avgDuration: '10–20 min',
    accentGradient: 'from-[#18181B] via-[#EC4899] to-[#7C3AED]',
    badgeText: 'Blefe Rápido',
    path: '/games/coup/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'deduction',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Cada jogador começa com 2 cartas secretas (influências) e 2 moedas.',
      'No seu turno, você pode usar qualquer ação — mesmo SEM ter a carta! Os rivais podem "Duvidar!".',
      'Se alguém provar que tinha a carta, ela é trocada automaticamente no baralho e quem duvidou perde 1 influência.',
      'Com 10 ou mais moedas, você é obrigado a dar um Golpe de Estado (7 moedas, incontestável).',
    ],
  },
  {
    id: 'card-sandbox',
    name: 'Mesa Livre de Baralho',
    tagline: 'Baralho sandbox livre para inventar jogos na call',
    description:
      'Use 1 ou 2 baralhos (com ou sem coringas) para distribuir, embaralhar, comprar e jogar cartas viradas para cima ou para baixo na mesa.',
    minPlayers: 1,
    maxPlayers: 8,
    avgDuration: 'Livre',
    accentGradient: 'from-[#10B981] via-[#059669] to-[#7C3AED]',
    badgeText: 'Sandbox',
    path: '/games/card-sandbox/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'cards',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Não há regras rígidas — é um baralho digital livre para inventar ou jogar qualquer jogo na call!',
      'Clique no monte para comprar, selecione cartas na sua mão e jogue viradas para cima ou ocultas.',
      'Clique em qualquer carta da mesa para virá-la ou em "Pegar" para trazer à sua mão.',
      'O Host pode distribuir +1 carta para todos, embaralhar ou recolher tudo a qualquer momento.',
    ],
  },
  {
    id: 'domino',
    name: 'Dominó Clássico',
    tagline: '28 peças, dorme e jogo trancado (1v1 ou 2v2)',
    description:
      'Encaixe automático nas duas pontas com validação de número, compra no dorme (ou modo fechado), detecção de jogo trancado e placar automático.',
    minPlayers: 2,
    maxPlayers: 4,
    avgDuration: '15–25 min',
    accentGradient: 'from-[#6D28D9] via-[#10B981] to-[#C084FC]',
    badgeText: 'Clássico',
    path: '/games/domino/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'board',
    supportsTeams: true,
    supportsLocalMode: true,
    quickRules: [
      'Cada jogador recebe 7 peças; o restante fica no dorme.',
      'Encaixe uma peça compatível em qualquer uma das duas pontas abertas.',
      'Se não tiver peça válida, compre do dorme (ou passe no modo fechado).',
      'Bateu ou trancou o jogo? Quem tiver menos pontos nas peças restantes soma os pontos da rodada!',
    ],
  },
  {
    id: 'truco',
    name: 'Truco',
    tagline: 'Paulista & Mineiro em 1v1 ou 2v2',
    description:
      'Melhor de 3 vazas com vira e manilha variável (Paulista) ou fixa (Mineiro), pedidos de Truco/6/9/12, Mão de 11 e Mão de Ferro.',
    minPlayers: 2,
    maxPlayers: 4,
    avgDuration: '10–20 min',
    accentGradient: 'from-[#F59E0B] via-[#EF4444] to-[#7C3AED]',
    badgeText: 'Cartas BR',
    path: '/games/truco/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'cards',
    supportsTeams: true,
    supportsLocalMode: true,
    quickRules: [
      'Cada jogador recebe 3 cartas. Quem vencer 2 das 3 vazas leva os pontos da mão.',
      'No Paulista, a vira define a manilha (ordem ♦ < ♠ < ♥ < ♣). No Mineiro, as manilhas são fixas (7♦ < A♠ < 7♥ < 4♣).',
      'Peça TRUCO, 6, 9 ou 12 para aumentar o valor da mão ou forçar o adversário a correr!',
      'Em 11 pontos, a equipe decide se joga a Mão de 11 valendo 3. Em 11×11 é Mão de Ferro às cegas.',
    ],
  },
  {
    id: 'poker',
    name: "Poker Texas Hold'em",
    tagline: 'Blinds, apostas, side pots e avaliador automático',
    description:
      'Jogue Texas Hold’em com 2 a 8 amigos: blinds progressivos, Pré-Flop, Flop, Turn, River, divisão automática de potes laterais e mãos privadas.',
    minPlayers: 2,
    maxPlayers: 8,
    avgDuration: '20–45 min',
    accentGradient: 'from-[#18181B] via-[#10B981] to-[#7C3AED]',
    badgeText: 'Estratégia',
    path: '/games/poker/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'cards',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Cada jogador recebe 2 cartas ocultas e combina com até 5 cartas comunitárias na mesa.',
      'As rodadas seguem Pré-Flop, Flop (3 cartas), Turn (4ª) e River (5ª).',
      'Blinds sobem automaticamente conforme a configuração da sala.',
      'O avaliador escolhe automaticamente a melhor mão de 5 cartas e divide side pots em All-In.',
    ],
  },
  {
    id: 'buraco',
    name: 'Buraco / Tranca',
    tagline: '2 baralhos, mortos e canastras limpas ou sujas',
    description:
      'Alterne entre Buraco Aberto, Fechado ou Tranca! Monte sequências e trincas, pegue o morto e feche canastras limpas (+200) ou sujas (+100).',
    minPlayers: 2,
    maxPlayers: 4,
    avgDuration: '25–50 min',
    accentGradient: 'from-[#059669] via-[#7C3AED] to-[#C084FC]',
    badgeText: 'Canastra',
    path: '/games/buraco/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'cards',
    supportsTeams: true,
    supportsLocalMode: true,
    quickRules: [
      '2 baralhos (104 cartas), 11 cartas por jogador e dois mortos de 11 cartas.',
      'Compre 1 carta do monte ou o lixo inteiro (na Tranca, um 3 preto trava o lixo!).',
      'Sequências do mesmo naipe (e trincas em Aberto/Tranca) aceitam até 1 curinga (2). Jogos com 7+ cartas viram Canastra (+200 limpa / +100 suja).',
      'Para bater de vez após o morto, a equipe precisa de pelo menos 1 Canastra.',
    ],
  },
  {
    id: 'skull-king',
    name: 'Skull King',
    tagline: 'Apostas secretas, Piratas, Sereias e Kraken',
    description:
      '10 rodadas de vazas com aposta secreta simultânea! Domine Piratas, Sereias, o temido Rei Caveira, Kraken e Baleia Branca.',
    minPlayers: 2,
    maxPlayers: 8,
    avgDuration: '20–35 min',
    accentGradient: 'from-[#0EA5E9] via-[#18181B] to-[#F59E0B]',
    badgeText: 'Vazas & Blefe',
    path: '/games/skull-king/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'cards',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Em cada rodada (1 a 10), aposte secretamente quantas vazas vai ganhar.',
      'Siga o naipe puxado quando possível; cartas especiais podem ser jogadas a qualquer hora.',
      'Hierarquia: Sereia vence Rei Caveira (+50) > Rei Caveira vence Piratas (+30) > Pirata vence Sereia (+20).',
      'Kraken destrói a vaza (ninguém leva) e Baleia Branca anula especiais.',
    ],
  },
  {
    id: 'exploding-kittens',
    name: 'Exploding Kittens',
    tagline: 'Bombas, Desarme, Ver o Futuro e NOPE!',
    description:
      'Compre cartas torcendo para não explodir! Use Desarme para esconder a bomba de volta no monte, Ataque, Pular, Ver o Futuro e interrompa tudo com NOPE!',
    minPlayers: 2,
    maxPlayers: 6,
    avgDuration: '10–20 min',
    accentGradient: 'from-[#EF4444] via-[#F59E0B] to-[#7C3AED]',
    badgeText: 'Caos & Cartas',
    path: '/games/exploding-kittens/',
    devPort: 5173,
    status: 'ready',
    runtime: 'embedded',
    category: 'cards',
    supportsTeams: false,
    supportsLocalMode: true,
    quickRules: [
      'Cada jogador começa com 1 Desarme e cartas de ação. As bombas ficam misturadas no monte.',
      'No seu turno, jogue quantas ações quiser e termine comprando 1 carta (a menos que jogue Pular ou Ataque).',
      'Puxou a bomba? Com Desarme você escolhe a posição exata para devolvê-la ao monte; sem Desarme você explode!',
      'Durante a janela de NOPE!, qualquer jogador vivo com NOPE pode anular a ação (ou anular o NOPE!).',
    ],
  },
  {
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
];

const VITE_DEV_PORTS = new Set(['5173', '5174', '5175', '5176']);

export function isLocalDevHost(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1'
  );
}

/**
 * True only when running inside one of the monorepo's Vite dev server ports.
 * Prevents local preview servers of built `dist/` (e.g. `4173`, `5000`, `8080`)
 * from blindly redirecting to closed standalone dev ports.
 */
export function isViteDevPort(): boolean {
  if (typeof window === 'undefined') return false;
  return isLocalDevHost() && VITE_DEV_PORTS.has(window.location.port);
}

export function getGameLaunchUrl(gameId: string, roomCode: string): string {
  const manifest = HUB_GAMES_CATALOG.find((g) => g.id === gameId);
  const code = roomCode.trim().toUpperCase();
  const basePath = manifest?.path || `/games/${gameId}/`;
  const query = code ? `?room=${code}&fromHub=1` : '';
  if (isViteDevPort() && manifest?.devPort) {
    return `http://${window.location.hostname}:${manifest.devPort}${basePath}${query}`;
  }
  return `${basePath}${query}`;
}

export function getHubLobbyUrl(roomCode?: string, returned = false): string {
  const params = new URLSearchParams();
  if (roomCode && roomCode.trim()) {
    params.set('hubRoom', roomCode.trim().toUpperCase());
  }
  if (returned) {
    params.set('returned', '1');
  }
  const qs = params.toString();
  const suffix = qs ? `/?${qs}` : '/';
  if (isViteDevPort()) {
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
  callback: (room: HubRoom | null) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db || !roomCode) {
    callback(null);
    return () => {};
  }
  const code = roomCode.trim().toUpperCase();
  return onValue(
    ref(db, `hubRooms/${code}`),
    (snap) => {
      callback(snap.exists() ? (snap.val() as HubRoom) : null);
    },
    (err) => {
      onError?.(err);
    }
  );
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

  // Also update the active Hub room's session leaderboard (if this room lives in hubRooms)
  const roomCode = (payload.roomCode || '').trim().toUpperCase();
  if (roomCode) {
    try {
      const metaSnap = await get(ref(db, `hubRooms/${roomCode}/meta`));
      if (metaSnap.exists()) {
        await Promise.all(
          payload.players.map((p) => {
            const sessionRef = ref(db, `hubRooms/${roomCode}/sessionScores/${p.uid}`);
            return runTransaction(sessionRef, (current: HubSessionScoreEntry | null) => {
              const prev = current || {
                uid: p.uid,
                name: p.name,
                avatarIcon: p.avatarIcon,
                avatarColor: p.avatarColor,
                wins: 0,
                gamesPlayed: 0,
                totalPoints: 0,
              };
              return {
                uid: p.uid,
                name: p.name || prev.name,
                avatarIcon: p.avatarIcon || prev.avatarIcon,
                avatarColor: p.avatarColor || prev.avatarColor,
                wins: (prev.wins || 0) + (p.won ? 1 : 0),
                gamesPlayed: (prev.gamesPlayed || 0) + 1,
                totalPoints: (prev.totalPoints || 0) + Math.max(0, Math.round(p.score || 0)),
                lastWonAt: p.won ? now : prev.lastWonAt,
              };
            });
          })
        );
      }
    } catch {
      // ignore if sessionScores write is rejected by older rules or standalone room
    }
  }

  return true;
}

/**
 * Returns the player (and clears activeGame when called by host) back to the Hub Lobby.
 * Appends `returned=1` so the Hub never auto-redirects back to the game just exited.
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
    window.location.href = getHubLobbyUrl(roomCode, true);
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
