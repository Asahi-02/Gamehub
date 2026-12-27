# Heid Gameboard — Hub de Jogos Online Multiplayer

Monorepo unificado (npm workspaces + React + TypeScript + Vite + Tailwind CSS + Firebase) reunindo múltiplos jogos multiplayer de mesa para jogar em call (Discord / Google Meet).

## Estrutura do Monorepo
```text
/
├── hub/                        # App principal do Hub (catálogo, perfil, lobby, ranking)
├── packages/
│   └── game-sdk/               # Contrato compartilhado (@hub/game-sdk)
├── games/
│   ├── _template/              # Template copiável para novos jogos
│   ├── say-my-name/            # Guess Who (adivinhação, mímica, Relâmpago + Modo Local)
│   └── monopoly/               # Empório Magnata (Monopoly 2–8 jogadores, Clássico/Turbo, Trocas & Leilões)
├── firebase.json               # Rewrites por rota para deploy unificado
├── database.rules.json         # Regras de segurança separadas por namespace
├── INTEGRATION_GUIDE.md        # Como criar ou plugar novos jogos
└── package.json                # Scripts raiz do monorepo
```

## Como Rodar e Fazer Deploy

### 1. Instalar dependências do monorepo inteiro
```cmd
npm install
```

### 2. Desenvolvimento local
Abra terminais separados para os apps que quiser testar:
```cmd
npm run dev:hub           # http://localhost:5173
npm run dev:say-my-name   # http://localhost:5174/games/say-my-name/
npm run dev:monopoly      # http://localhost:5175/games/monopoly/
```

### 3. Build unificado e Deploy no Firebase
```cmd
npm run build:all
firebase deploy
```
*(Ou diretamente `npm run deploy`.)*
