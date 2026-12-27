---
name: ui-ux-art-direction
description: Direção de arte, paletas de cores (60-30-10), escala tipográfica contrastada, ritmo espacial, Dark/Light mode refinado e contraste WCAG AA para interfaces e landing pages de alto nível visual. Carregar sempre antes de projetar ou estilizar qualquer tela ou site.
---

# UI/UX Art Direction & Paletas

Use esta skill em toda criação ou redesign de interface, landing page, dashboard ou app web para garantir identidade visual autoral, legibilidade impecável e sofisticação estética.

## 1. Anti-padrões proibidos ("AI Slop")
- **Proibido** usar gradientes genéricos roxo/azul/ciano como estética padrão.
- **Proibido** criar grades de cards idênticos sem variação de escala, peso ou hierarquia visual.
- **Proibido** usar fundos preto puro (`#000000`) com texto branco puro (`#FFFFFF`) sem intenção editorial explícita; prefira superfícies tonais com profundidade.
- **Proibido** empilhar sombras pesadas e bordas grossas simultaneamente; escolha uma linguagem clara (elevação sutil, hairline borders ou superfícies tonais).

## 2. Regra de Paleta 60-30-10 (definir antes de codar)
Antes de escrever CSS/Tailwind, declare explicitamente os tokens semânticos do projeto:
- **60% Superfície dominante (Base):** fundo principal e áreas de respiro (ex.: off-white quente, pedra, ardósia profunda ou grafite tonal).
- **30% Superfície secundária e estrutura:** cards elevados, sidebars, painéis, divisores suaves e tipografia secundária.
- **10% Cor de destaque (Accent):** apenas 1 cor principal de ação (CTA, estado ativo, foco) + 1 cor de suporte opcional para feedback semântico (`success`, `warning`, `destructive`).

## 3. Tipografia com Contraste Real
- Combine **1 fonte Display/Editorial** (títulos, métricas de impacto, hero) com **1 fonte Sans/Mono neutra de alta legibilidade** para corpo e UI (ex.: `Instrument Serif` + `Inter`, `Space Grotesk` + `Plus Jakarta Sans`, `Syne` + `DM Sans`, ou `Geist` + `Geist Mono`).
- Evite usar apenas uma família genérica sem contraste de peso/escala.
- **Escala e ritmo:**
  - Hero / H1: tamanho generoso, `tracking` levemente negativo (`-0.03em` a `-0.02em`), `leading` compacto (`1.05`–`1.15`).
  - Corpo: mínimo `16px`, `leading` confortável (`1.55`–`1.7`), largura de leitura limitada (`max-w-prose` / `60ch–72ch`).
  - Micro-labels / eyebrows: caixa alta controlada ou `font-mono` com `tracking` aberto (`+0.06em`–`+0.12em`).

## 4. Espaçamento, Hierarquia e Composição
- **Respiro generoso:** priorize margens amplas entre seções (`py-20` a `py-32` em desktop) e padding interno proporcional ao tamanho do bloco.
- **Ponto focal único por dobra:** cada seção deve ter um elemento dominante claro (título, visual principal ou métrica) e elementos de apoio subordinados.
- **Assimetria intencional:** prefira grids editoriais (ex.: 12 colunas com proporções 7/5, 8/4 ou bento assimétrico) em vez de 3 colunas idênticas repetidas em toda a página.

## 5. Dark Mode, Light Mode e Acessibilidade (WCAG AA)
- **Contraste mínimo WCAG AA:**
  - Texto normal: relação mínima **4.5:1**.
  - Texto grande (`>= 18px` bold ou `>= 24px`) e ícones/controles essenciais: relação mínima **3:1**.
- **Dark Mode refinado:** construa hierarquia por **elevação tonal** (superfícies mais próximas ficam levemente mais claras) e bordas translúcidas sutis (`white/8` a `white/14`), reduzindo saturação de cores vibrantes para não vibrar no fundo escuro.
- **Light Mode refinado:** use off-whites tonais e sombras difusas de baixa opacidade com matiz da superfície, evitando cinzas lavados sem contraste.

## 6. Referências e Brand Consistency
- Quando **Mobbin** estiver disponível, consulte padrões reais de layout e fluxo antes de inventar estruturas complexas.
- Quando **Figma** ou **Canva** estiverem conectados, extraia tokens, cores de marca e assets diretamente da fonte oficial em vez de estimar valores.
