---
name: verify-hub-game
description: >-
  Checklist e protocolo obrigatório de QA/verificação (4 Gates) para validar
  qualquer jogo novo ou alterado no monorepo Heid Gameboard antes da entrega:
  build/CSS/estática, estabilidade & navegação anti-regressão (F5 sem reset,
  ErrorBoundary, isolamento de Modo Local e retorno ao Hub sem loop), playtest
  real em Desktop (1280×800) e Mobile (390×844) com foco em ergonomia 100dvh
  ("Zero Scroll"), e acabamento/QoL. Ativar sempre que criar, refatorar ou
  validar um jogo no Hub.
---

# Skill: Verificação e Playtest Obrigatório — Heid Gameboard

Sempre que um novo jogo for criado ou sofrer alterações relevantes no **Heid Gameboard**, execute **todos os 4 Gates abaixo** antes de considerá-lo pronto para o usuário.

---

## Gate 1 — Build, CSS, Segurança e Auditoria Estática
- [ ] **PostCSS & Tailwind à prova de `cwd`:** `postcss.config.js` aponta para `tailwind.config.js` via `fileURLToPath(new URL('./tailwind.config.js', import.meta.url))`, e `tailwind.config.js` resolve `content` com caminho absoluto (com `/` no Windows). Assim, mesmo que o Vite rode da raiz do monorepo, 100% das classes utilitárias e `dark:` serão compiladas.
- [ ] **JSONs & Baralhos íntegros:** todos os `.json` do jogo e da raiz parseiam sem erro; baralhos padrão PT-BR não têm itens duplicados, campos obrigatórios vazios ou vazamento literal da resposta dentro de dicas.
- [ ] **Imports & Exports `@hub/game-sdk`:** zero imports relativos quebrados e zero símbolos importados inexistentes em `packages/game-sdk/src/index.ts`.
- [ ] **Segurança Firebase RTDB:**
  - Plugins embutidos (`runtime: 'embedded'`) armazenam estado sob **`/hubGameStates/$roomCode/`** (irmão de `/hubRooms/$roomCode/`, **sem** `.read` no nó pai `$roomCode` para evitar vazamento em cascata de `private/$uid` e `secret`).
  - Zero colisões de paths ancestrais em qualquer `update(ref(db), updates)`.
- [ ] **Build real de produção:** `npm run build:all` (ou `vite build` em cada workspace alterado) conclui com exit code `0` e gera bundles CSS completos (`> 40 KB`).

---

## Gate 2 — Estabilidade & Navegação (Anti-Regressão Fase 1)
- [ ] **Error Boundary global:** entrypoints (`main.tsx` / `main.jsx`) envolvem `<App />` com `<AppErrorBoundary>` contendo **"Tentar novamente"** e **"Limpar sessão e recarregar"**.
- [ ] **Storage blindado:** leituras/escritas em `localStorage` e `sessionStorage` usam `try/catch` e validam `typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)`. Uma sala antiga/excluída nunca trava o carregamento inicial.
- [ ] **`F5` do Host NÃO reseta partida ativa:** `PluginHost` aguarda `stateLoaded === true` e executa `hasEmbeddedGameState(roomCode)` (`get()` no Firebase) **antes** de chamar `plugin.init(...)`. Recarregar a aba do Host no meio da rodada deve preservar turno, cartas, pista e placar.
- [ ] **Navegação local soberana:** atualizações remotas do Firebase **nunca** fecham abas/modais locais (Ranking, Regras, Tema, Perfil) nem travam a barra de navegação. Botões da navbar (`Catálogo & Sala`, `Ranking`) funcionam mesmo a partir de `/?local=<jogo>`.
- [ ] **Sem loop de redirecionamento:** jogos `standalone` passam o **`isHost` real** em `returnToHubLobby(roomCode, isHost)` e o Hub registra `launchId` já tratado em `sessionStorage` (`markLaunchIdHandled` / `returned=1`).
- [ ] **Isolamento de `/?local=<jogo>`:** abrir Modo Local offline **não** dispara auto-reconnect de sala salva nem altera a URL para `/?hubRoom=...`.
- [ ] **Fechamento limpo de modais:** ao iniciar uma partida, modais de lobby (ex.: *Baralhos*) são fechados automaticamente.
- [ ] **Portas dev seguras:** `getGameLaunchUrl` / `getHubLobbyUrl` checam `isViteDevPort()` (portas `5173–5176`), não apenas `hostname === 'localhost'`.

---

## Gate 3 — Playtest Real (Desktop `1280×800` & Mobile `390×844`)
Suba o servidor local (`npm run dev` ou Vite dentro do workspace) e teste visualmente como um jogador real:
- [ ] **Modo Claro e Modo Escuro:** ambos com contraste confortável, bordas visíveis e zero elementos invisíveis ou estourando cor.
- [ ] **Zero overflow horizontal no Mobile (`390×844`):** `header`/navbar, cards e botões cabem inteiros dentro de `390px` (nenhum botão cortado à direita).
- [ ] **Ergonomia `100dvh` ("Zero Scroll") durante a partida:**
  - Mesa/carta/alvo principal + timer + ações primárias (*Confirmar*, *Rolar*, *Comprar*, *Acertou/Passar*, *Pronto!*) visíveis acima da dobra ou em barra `sticky bottom-0` acessível ao polegar no celular.
  - Em telas de seleção longa (ex.: Draft de 8 cartas, mão de 7 cartas), o botão de confirmação deve ficar fixo ou sempre visível.
  - SVGs/tabuleiros possuem `max-h` responsivo para não empurrar CTAs para fora de `800px` no Desktop.
- [ ] **Modo Local (1 Aparelho / Offline) completo:**
  - Cadastro de jogadores, partida inteira jogável sem internet e sem Firebase, **telas anti-spoiler `PassDeviceGate`** sempre que houver informação oculta, e pódio com *"Jogar Novamente (Mesmo Grupo)"*.
  - Sem controles duplicados de Tema/Som na sub-barra quando renderizado dentro do Hub.
- [ ] **Multi-aba / `F5`:** recarregar durante uma rodada em andamento e validar que o estado sincroniza sem apagar dados.

---

## Gate 4 — Clareza, Feedback & QoL
- [ ] **Zero erros no console** do navegador e zero HTTP 404/500 durante o fluxo completo.
- [ ] **1 segundo de leitura:** fica óbvio de quem é a vez, qual é o objetivo da fase atual e quanto tempo resta.
- [ ] **Feedback instantâneo:** ações disparam mudança visual imediata e SFX opcional via Web Audio API (respeitando botão de mudo).
- [ ] **Texto em PT-BR revisado:** sem mistura de prefixos (ex.: evitar `"Vez de Carla: Era 'Amazônia'!"` no fim da rodada) e mensagens amigáveis para erros de rede/`PERMISSION_DENIED`.
- [ ] **Atalhos e conforto:** onde fizer sentido (ex.: inputs de dica/palpite), suportar `Enter` e foco acessível (`focus-visible`).

---

## Como Reportar a Verificação
Ao finalizar, informe objetivamente:
1. Resultado do **Gate 1** (arquivos JSON/baralhos validados, imports/exports e status do build).
2. Resultado do **Gate 2** (confirmação de `F5` sem reset, troca de abas e retorno ao Hub).
3. Resultado do **Gate 3** (medidas Desktop `1280×800` e Mobile `390×844` + eventuais ajustes de scroll).
4. Quaisquer pendências restantes antes de liberar para o usuário.
