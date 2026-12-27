# Guia de Integração — Heid Gameboard (Sprint 1 • `@hub/game-sdk`)

Este guia documenta como plugar novos jogos no monorepo **Heid Gameboard** usando o sistema modular `HubGamePlugin`.

---

## 1. Arquitetura Híbrida (`embedded` vs `standalone`)
- **`runtime: 'embedded'` (Padrão para Sprints 1–5):** o jogo vive isolado em `games/<id>/`, exporta um `HubGamePlugin` em `src/plugin.tsx` e é carregado sob demanda dentro do `hub/` (`PluginHost.tsx` online / `LocalPluginHost.tsx` offline) — **zero reload**, mantendo o Lobby Persistente e a mesma conexão WebSocket.
- **`runtime: 'standalone'` (Legado compatível):** `games/say-my-name/` (*Guess Who*) e `games/monopoly/` (*Empório Magnata*) continuam com build/rotas próprias (`/games/<id>/`).

### Jogos Registrados
- **Standalone:** `say-my-name` (*Guess Who*), `monopoly` (*Empório Magnata*)
- **Sprint 1 (Embedded):** `wavelength` (*Sintonia*), `just-one` (*Só Uma*), `perfil` (*Perfil 20 Dicas*), `cah` (*Cartas Contra a Humanidade*)

---

## 2. Contrato Padrão `HubGamePlugin`
Consulte `games/_template/src/plugin.tsx` como referência copiável:
- `id`: slug único do jogo.
- `manifest`: metadados do catálogo, `category`, `supportsTeams`, `supportsLocalMode`, `quickRules`.
- `houseRulesSchema`: array de `HouseRuleField` (`boolean | number | select`) renderizado automaticamente pelo `HouseRulesForm` no Lobby e no Modo Local.
- `deckConfig` (opcional): descreve o schema do baralho para o **Gerenciador de Baralhos JSON do Hub (`HubDeckManagerModal`)**, suportando importação/exportação, normalização customizada e editor visual salvo em `localStorage`.
- `init(ctx)`: inicializa `public`, `private/{uid}` e `secret` sob `/hubGameStates/{roomCode}/`.
- `onAction(ctx, action)`: processa ações enviadas pelos jogadores via fila serializada `actions` (com trava anti-race-condition para envios simultâneos).
- `render`: componente React online.
- `renderLocal`: **obrigatório** pela skill `create-hub-game` — versão 100% offline para 1 único dispositivo com telas anti-spoiler (`PassDeviceGate`).

---

## 3. Segurança & Privacidade (Sem Vazamento por Cascata)
O estado dos plugins embutidos fica em **`/hubGameStates/{roomCode}/`** (irmão de `/hubRooms/{roomCode}/`, **sem** `.read` no nó pai `$roomCode`!):
- `public`: todos leem; jogadores da sala/host escrevem.
- `private/$uid`: **somente `auth.uid == $uid` lê** (impede trapaça via DevTools).
- `secret`: **somente `hostId` lê/escreve** (baralhos fechados, alvo secreto, envelopes).
- `actions`: jogadores enviam ações; Host processa em fila serial e remove o nó.

**Regra de ouro:** nunca coloque um caminho pai e um filho dentro do mesmo `update(ref(db), updates)`.

---

## 4. Recursos Reutilizáveis em `@hub/game-sdk`
- **Estado & Plugins:** `initEmbeddedGameState`, `dispatchEmbeddedAction`, `useEmbeddedGameState`, `returnEmbeddedRoomToLobby`, `getDefaultHouseRules`.
- **Reconexão & Relógio:** `saveReconnectSession`, `getReconnectSession`, `clearReconnectSession`, `useServerTimeOffset`.
- **Motor de Baralhos JSON:** `validateDeckPack`, `loadCustomDeckPacks`, `saveCustomDeckPack`, `deleteCustomDeckPack`, `exportDeckPackAsJson`, `parseImportedDeckFile`, `filterDeckItems`, `resolveActiveDeckItems`.
- **Áudio SFX:** `playSfx`, `isSfxMuted`, `toggleSfxMuted` (Web Audio API, zero dependências).
- **Componentes de UI:** `SyncedTimer` (com suporte a `pausedRemainingMs`), `DiceRoller`, `QuickRulesModal`, `ActionLogFeed`, `HouseRulesForm`, `PassDeviceGate`, `LocalPlayersSetup`, `CoachBanner`, `MatchPodiumCard`.
