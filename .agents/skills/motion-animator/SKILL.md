---
name: motion-animator
description: Skill dedicada de animações e coreografia de movimento para interfaces e landing pages usando Framer Motion (motion/react), GSAP + ScrollTrigger e Lenis, com física calibrada, performance GPU e consulta prévia ao Context7. Carregar sempre que construir interfaces ou landing pages.
---

# Motion Animator — Coreografia, Física & Performance

Carregue esta skill sempre que for construir interfaces, componentes interativos, portfólios ou landing pages. Animação deve comunicar hierarquia, continuidade espacial e resposta tátil — nunca ser ruído gratuito.

## 1. Regra Obrigatória do Context7
- **Antes de escrever código complexo de GSAP (ScrollTrigger, timelines, SplitText, MatchMedia) ou Framer Motion (`motion/react`, `layoutId`, `useScroll`, `AnimatePresence`)**, consulte o servidor MCP **Context7** (`resolve-library-id` + `query-docs`) para confirmar a sintaxe, imports e APIs mais atualizadas da versão em uso.

## 2. Stack Padrão de Motion
Escolha a ferramenta certa para cada camada de movimento:
- **Framer Motion (`motion/react`)**: padrão para transições de página/rota, layout animations compartilhadas (`layoutId`), modais/drawers (`AnimatePresence`), micro-interações de componentes e gestos (`whileHover`, `whileTap`).
- **GSAP + ScrollTrigger**: padrão para narrativas orientadas à rolagem (*scrollytelling*), seções fixadas (*pinning*), parallax coordenado e timelines complexas sincronizadas com o scroll. Sempre use `gsap.context()` (ou `useGSAP`) para cleanup seguro no React.
- **Lenis**: habilitar *smooth scroll* fluido quando o projeto for uma **landing page**, **showcase** ou **portfólio** (integrado ao `ScrollTrigger.update` e `gsap.ticker` quando combinado com GSAP). Não force Lenis em dashboards densos com múltiplos containers de scroll interno.

## 3. Física, Easing e Coreografia
- **Proibido** usar transições `linear` ou `ease` genérico em elementos de UI (exceção apenas para loops contínuos como marquees ou rotação constante de loaders).
- **Curvas cúbicas expressivas:** prefira curvas de desaceleração orgânica como:
  - Entrada / revelação suave: `cubic-bezier(0.22, 1, 0.36, 1)` (expo-out refinado)
  - Micro-interação rápida: `cubic-bezier(0.16, 1, 0.3, 1)`
  - Transição simétrica de superfície: `cubic-bezier(0.65, 0, 0.35, 1)`
- **Spring physics (Framer Motion):** use molas calibradas para interações táteis, drawers, tabs com `layoutId` e modais:
  - Resposta ágil de UI: `{ type: "spring", stiffness: 420, damping: 32, mass: 0.8 }`
  - Entrada editorial fluida: `{ type: "spring", stiffness: 220, damping: 28, mass: 1 }`
- **Coreografia com Stagger:** aplique escalonamento (*stagger*) de **40ms a 80ms** (`0.04`–`0.08s`) entre elementos irmãos (itens de lista, cards, linhas de headline), mantendo a duração total da entrada curta e objetiva para não atrasar a leitura.

## 4. Performance e Acessibilidade
- **GPU-accelerated only:** anime preferencialmente `transform` (`translate`, `scale`, `rotate`), `opacity` e `clip-path`. Evite animar `width`, `height`, `top`, `left`, `margin` ou `padding` diretamente (use `layout` / `layoutId` ou `transform` em vez disso).
- **Respeite `prefers-reduced-motion` obrigatoriamente:**
  - No React/Framer Motion: envolva o app em `<MotionConfig reducedMotion="user">` ou verifique `useReducedMotion()`.
  - No GSAP: use `gsap.matchMedia()` com `(prefers-reduced-motion: no-preference)` para desativar parallax/deslocamentos longos e manter apenas fades sutis ou estado final imediato.
  - No CSS: inclua `@media (prefers-reduced-motion: reduce)` desativando transições longas e animações contínuas.
- **Cleanup e hidratação:** garanta que animações de entrada não deixem conteúdo invisível caso JS falhe ou em SSR, e faça cleanup de instâncias do Lenis e ScrollTrigger ao desmontar componentes.
