# Handoff 124 — A receita pronta não some com um clique fora da gaveta

**Data:** 2026-12-31.
**Base:** `7c6770f`.
**Migração:** nenhuma.
**ADR:** 0067, adendo 2026-12-31.
**Política:** sem mudança (nenhum dado novo; o atalho vive só na memória da página).

## 1. Escopo

- Com resultado na tela, o clique fora da gaveta "Criar" não fecha. X, Escape e links fecham como antes.
- O cabeçalho da gaveta (título, `‹`, passos e X) ficou fora da área que rola.
- Ao reabrir, o picker mostra "Sua última receita", até a pessoa segui-lo ou usar o "Ver receita".
- Escape no Modo cozinha aberto de dentro da gaveta fecha só o Modo cozinha (antes fechava a gaveta junto).

## 2. O que ler primeiro

1. Adendo 2026-12-31 do ADR-0067.
2. `src/components/recipe/create-drawer.tsx` e `src/hooks/use-report-result.ts`.
3. Testes: `test/ui/create-drawer.test.tsx` (P1 a P9) e `e2e/specs/criar-receita.spec.ts`.

## 3. Regras

- Caminho novo de criação reporta `onDirtyChange` e `onResultChange` (este substituiu `onRecipeShownChange`).
- `onResultChange` fica não nulo enquanto há resultado salvo na tela; `recipe` só quando o corpo dela carregou.
- Quem rola é o `div` depois do cabeçalho, não mais o `SheetContent`. Ele precisa ser `relative`: sem isso, focar um
  `sr-only` (o título que recebe o foco ao gerar, os chips de restrição) não rola até ele. O jsdom não pega; o e2e, sim.

## 4. O que ficou de fora

- Atalho compartilhado entre a gaveta do topo e a da `/create` (ver os limites no ADR).
- Fechar a gaveta durante a geração e ser avisado quando a receita ficar pronta.
