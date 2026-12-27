---
name: create-hub-game
description: >-
  Guia e padrão obrigatório para criar novos jogos multiplayer no monorepo
  Heid Gameboard (React + TypeScript + Vite + Tailwind + Firebase + @hub/game-sdk),
  exigindo sempre isolamento em games/<game-id>/ e uma versão jogável localmente
  em um único dispositivo (Modo Local / Pass-and-Play 100% offline com telas anti-spoiler).
  Ativar sempre que o usuário pedir para criar, adicionar ou estruturar um novo jogo no Hub.
---

# Skill: Criação de Novo Jogo — Heid Gameboard

Sempre que o usuário solicitar a criação de um novo jogo para o monorepo **Heid Gameboard**, siga rigorosamente este procedimento e estes padrões obrigatórios.

---

## 1. Alinhamento Prévio (Antes de Escrever Código)
Antes de gerar arquivos, faça uma lista curta e objetiva de perguntas (com sugestões padrão) caso algum ponto não esteja definido:
- Nome do jogo e `game-id` (slug da pasta em `games/<game-id>/`).
- Limite mínimo e máximo de jogadores (ex.: 2–6 ou 3–8).
- Modos de jogo / presets (ex.: Clássico vs. Rápido/Turbo) e regras de borda.
- Se há conteúdo customizável via JSON (baralhos, tabuleiros, listas de palavras).

---

## 2. Regras Arquiteturais Obrigatórias

### 2.1 Isolamento Total
- Todo o código, assets, temas/baralhos JSON e lógica do jogo devem ficar **exclusivamente em `games/<game-id>/`**.
- A única dependência externa ao pacote do jogo no monorepo é **`@hub/game-sdk`**.
- Todo o estado online no Firebase Realtime Database deve ficar isolado sob o namespace **`/games/<game-id>/{roomCode}`**.
- Não implementar áudio/vídeo embutido (WebRTC); os jogos são feitos para jogar em chamada externa (Discord / Google Meet), usando apenas efeitos sonoros sutis via **Web Audio API** (com botão de mudo salvo em `localStorage`).

### 2.2 Modo Local / 1 Único Dispositivo (OBRIGATÓRIO EM TODO JOGO)
Todo jogo criado no **Heid Gameboard** **DEVE** vir acompanhado desde a primeira versão de um **Modo Local (1 Aparelho / Offline)** — assim como o `LocalGameMode` do *Guess Who* (`games/say-my-name/`):
- **Acesso imediato:** botão destacado **"Jogar Localmente (1 Aparelho / Offline)"** na tela inicial do jogo, funcionando **100% sem internet e sem Firebase**.
- **Cadastro rápido:** formulário simples para adicionar/editar/remover todos os jogadores (nomes, avatares e equipes, se aplicável) e configurar todas as regras da partida antes de iniciar.
- **Proteção Anti-Spoiler (Pass-and-Play):**
  - Sempre que o jogo envolver informações privadas (cartas na mão, papéis secretos, draft, palavra secreta, escolha oculta), **OBRIGATORIAMENTE** exibir uma tela intermediária de bloqueio antes de revelar a tela do jogador: *"Passe o aparelho para [Avatar] [Nome] — Os outros não olhem!"* com botão explícito *"Sou [Nome] — Ver minha tela"*.
  - Ao finalizar a ação ou o turno, ocultar novamente as informações privadas antes de passar o aparelho ao próximo jogador.
- **Rejogabilidade presencial:** ao final da partida local, exibir pódio/estatísticas com botão **"Jogar Novamente (Mesmo Grupo)"** preservando os nomes e equipes já cadastrados.

### 2.3 Identidade Visual & UX Padrão
- **Stack:** React + TypeScript + Vite + Tailwind CSS + `lucide-react` (+ `canvas-confetti` no pódio).
- **Paleta Heid Gameboard:** Roxo (`#6D28D9` / `#7C3AED`), Lilás (`#C084FC` / `#E9D5FF`), Verde Esmeralda (`#10B981` / `#059669`), Modo Claro (`#FFFFFF` / `#F8FAFC`), Modo Escuro (`#09090B` / `#14141C`).
- **Tema sincronizado:** usar `getSavedTheme()`, `applyTheme()` e `toggleSavedTheme()` de `@hub/game-sdk`, com alternador de Light/Dark Mode acessível em todas as telas.
- **Mobile-first:** botões grandes e fáceis de tocar no celular, além de boa legibilidade em desktop.
- **Resiliência online:** presença com `onDisconnect()`, migração automática de Host se o anfitrião cair, ações críticas protegidas por `runTransaction` no Firebase para evitar cliques duplicados ou ações fora de hora, e botão de **Pausar** quando houver cronômetro.

---

## 3. Checklist de Integração no Monorepo

Ao criar `games/<game-id>/`, complete **todos** os passos abaixo:

1. **Criar o pacote do jogo em `games/<game-id>/`** (usando `games/_template/` como base):
   - `package.json`: `"name": "@games/<game-id>"`, dependência `"@hub/game-sdk": "*"`.
   - `tsconfig.json`: `{ "extends": "../../tsconfig.base.json", "include": ["src"] }`.
   - `vite.config.ts`:
     ```ts
     import { defineConfig } from 'vite';
     import react from '@vitejs/plugin-react';

     export default defineConfig({
       plugins: [react()],
       envDir: '../../',
       base: '/games/<game-id>/',
       server: { host: true, port: <PROXIMA_PORTA_LIVRE> },
       build: {
         outDir: '../../dist/games/<game-id>',
         emptyOutDir: true,
       },
     });
     ```
   - `tailwind.config.js`, `postcss.config.js`, `index.html`, `src/index.css`, `src/main.tsx`.

2. **Integrar com `@hub/game-sdk`:**
   - Autenticação e banco: `ensureAnonymousAuth`, `db`, `isFirebaseConfigured`.
   - Perfil e tema compartilhados: `getSavedProfile`, `saveProfile`, `getSavedTheme`, `applyTheme`, `toggleSavedTheme`.
   - Entrada via Hub: ler `getUrlRoomParams()` (`?room=CODE&fromHub=1`) para entrar/criar automaticamente a sala vinda do lobby `/hubRooms/{roomCode}`.
   - Fim de partida: chamar `reportGameResult()` **somente pelo Host** (usando um `matchId` único para evitar duplicidade) e oferecer o botão **"Voltar ao Lobby do Hub"** chamando `returnToHubLobby(roomCode, isHost)`.
   - Navbar: incluir botão discreto **"Hub"** (`returnToHubLobby`).

3. **Implementar ambos os modos:**
   - **Modo Online Multiplayer** sob `/games/<game-id>/{roomCode}`.
   - **Modo Local (1 Aparelho / Offline)** em `src/components/LocalGameMode.tsx` (com telas anti-spoiler de passar o aparelho).

4. **Registrar o jogo nos arquivos raiz do monorepo:**
   - **`packages/game-sdk/src/hubBridge.ts`**: adicionar o manifesto do novo jogo em `HUB_GAMES_CATALOG` (com `id`, `name`, `tagline`, `description`, `minPlayers`, `maxPlayers`, `avgDuration`, `accentGradient`, `badgeText`, `path: '/games/<game-id>/'`, `devPort`, `status: 'ready'`).
   - **`firebase.json`**: adicionar o rewrite **antes** do fallback `**`:
     ```json
     {
       "source": "/games/<game-id>/**",
       "destination": "/games/<game-id>/index.html"
     }
     ```
   - **`database.rules.json`**: adicionar o namespace isolado `games/<game-id>/$roomCode` com regras de segurança adequadas (separando nós privados/anti-spoiler quando o jogo tiver cartas ou papéis secretos).
   - **`package.json` (raiz)**: adicionar scripts `dev:<game-id>`, `build:<game-id>` e incluir `&& npm run build:<game-id>` em `build:all`.

5. **Validação final obrigatória (`verify-hub-game`):**
   - Ative e siga integralmente a skill [verify-hub-game](file:///c:/Users/Pedro%20Heidemann/Documents/DOCUMENTOS/PROGRAMA%C3%87%C3%83O/codigos/antigravity/jogos%20de%20tabuleiro/say%20my%20name/.agents/skills/verify-hub-game/SKILL.md) (4 Gates: build/CSS/estática, estabilidade & navegação anti-regressão com `F5` sem reset, playtest real Desktop `1280×800` & Mobile `390×844` `100dvh`, e acabamento/QoL).
   - Validar todos os arquivos `.json` modificados/criados (`package.json`, `firebase.json`, `database.rules.json`, baralhos/tabuleiros JSON).
   - Garantir que `fetch` de assets estáticos use `${import.meta.env.BASE_URL}` para funcionar sob `/games/<game-id>/`.
   - Garantir `postcss.config.js` e `tailwind.config.js` independentes de `cwd`, e `<AppErrorBoundary>` no entrypoint de jogos `standalone`.
   - Informar ao usuário os comandos para instalar/buildar/publicar (`npm install`, `npm run build:all`, `firebase deploy`).
