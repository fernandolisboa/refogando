# Handoff 106 — Componentes e contraste (review geral, parte 6)

**Data:** 2026-12-28.
**Base:** main depois do #668.
**Migração:** nenhuma. **ADR:** adendo ao ADR-0018. **Política:** sem mudança.

## 1. Escopo (ids do review)

- A1: texto do botão destructive usa a cor do canvas (era branco: 1,54:1 no escuro).
- C2, V4: caixa e opção com uma regra só no `globals.css` (24px de alvo, desenho de 18px); `ui/native-select`
  para todos os `<select>`; links e botões de texto menores que 24px; fechar do `Sheet`.
- V3: "Seguindo" discreto no cartão e no perfil. V5: a mistura de cor do card do Console é em `oklab`.
- V9: `<h1>` sempre `text-fg`. A6: níveis de título em `/seus-direitos`, `/following` e `/admin/catalog`.
- A7: o nome do botão da lista de usuários inclui "(você)" e o `@handle`. T3: data da retirada no idioma da página.
- Do painel de revisão: custo de IA no idioma da página (`formatUsd` recebe o locale), links soltos que mediam
  20px e o `Checkbox` no alto contraste do sistema.
- A2 foi retirado do review (falso positivo do axe 4.14.1).

## 2. Para as partes 4, 7 e 8

- `<select>` novo: `NativeSelect` (`className` só para largura). `<select>` cru reprova no teste.
- Checkbox/radio novo: sem `size-*`, `m*-`, `accent-*`, `border-*`, `bg-*`.
- Link ou botão de texto solto: `min-h-6` (ou `leading-6`).
- Confirmação destrutiva: `Button variant="destructive"` já passa AA nos dois temas.
- O sino não mudou.

## 3. Landmines

- `color-mix(in oklch, …)` entre cores quase neutras sai rosado (o build converte os tokens para `lab()` e o
  navegador trata a matiz como ausente). Misture em `oklab`.
