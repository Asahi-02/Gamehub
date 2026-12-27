---
name: design-system-ui
description: Padronização de componentes acessíveis (shadcn/ui, Radix UI e Tailwind CSS) e micro-estados de interface (hover, focus-visible, active, disabled e loading com skeletons suaves). Carregar ao criar ou refatorar componentes de UI e design systems.
---

# Design System, Componentes & Micro-estados

Use esta skill para construir interfaces consistentes, táteis e acessíveis, evitando componentes "mortos" ou inconsistentes entre telas.

## 1. Base de Componentes e Arquitetura
- Priorize primitivos acessíveis prontos (**shadcn/ui**, **Radix UI**, **Base UI** ou **React Aria**) estilizados com **Tailwind CSS** e tokens semânticos via CSS variables (`--background`, `--foreground`, `--surface`, `--border`, `--primary`, `--muted`, `--ring`).
- Centralize variantes com `cva` (class-variance-authority) ou utilitários equivalentes e mesclagem segura de classes (`cn` com `clsx` + `tailwind-merge`).
- Nunca recrie modais, comboboxes, menus dropdown, tabs ou tooltips do zero sem gerenciamento de foco, `aria-*` e navegação por teclado.

## 2. Micro-estados Obrigatórios em Todo Elemento Interativo
Todo botão, link estilizado, card clicável, input, switch ou item de menu deve definir explicitamente os 5 estados abaixo:

1. **`hover`**: feedback visual sutil e imediato (ajuste tonal de superfície/borda, leve elevação ou realce de ícone — nunca mudanças bruscas de layout que causem *layout shift*).
2. **`focus-visible`**: anel de foco claro e acessível (`focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`), nunca removido sem substituto visível.
3. **`active` (pressed)**: resposta tátil discreta (ex.: `active:scale-[0.98]` em botões ou leve escurecimento tonal) para confirmar o clique.
4. **`disabled`**: estado claramente inativo (`disabled:pointer-events-none disabled:opacity-50`), preservando contraste legível e bloqueando cliques/foco.
5. **`loading`**:
   - Em botões/ações: preserve a largura do botão (evite pulo de layout), desabilite duplo clique (`aria-busy="true"`) e exiba spinner discreto ou rótulo de progresso.
   - Em conteúdo/listas/cards: use **skeletons suaves** com proporções fiéis ao conteúdo final (`animate-pulse` suave ou shimmer sutil respeitando `prefers-reduced-motion`), nunca telas em branco ou spinners gigantes centralizados sem contexto.

## 3. Formulários, Feedback e Estados Vazios
- **Inputs:** diferencie claramente `default`, `hover`, `focus-visible`, `error` (`aria-invalid="true"` + mensagem objetiva logo abaixo) e `disabled`.
- **Empty states:** nunca deixe tabelas ou grids vazios sem orientação; inclua título curto, explicação de 1 linha e ação primária clara.
- **Toast / alertas:** hierarquia semântica consistente (`info`, `success`, `warning`, `error`) sem poluir o campo visual.

## 4. Checklist Rápido Antes de Entregar um Componente
- [ ] Tokens semânticos usados (sem cores hex soltas espalhadas).
- [ ] Todos os 5 micro-estados (`hover`, `focus-visible`, `active`, `disabled`, `loading`) implementados.
- [ ] Navegação por teclado (`Tab`, `Enter`, `Space`, `Escape`) funcional.
- [ ] Área clicável confortável em touch/mobile (mínimo `40px–44px` de alvo efetivo).
- [ ] Nenhum *layout shift* ao alternar entre estados.
