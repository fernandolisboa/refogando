# Handoff 116 — Home sem salto de layout (revisão geral, parte 11)

**Data:** 2026-12-28.
**Base:** `59ec9e4`.
**Migração:** nenhuma.
**ADR:** nenhum novo.
**Política:** sem mudança (nenhum dado novo).

## 1. Escopo

Achado R7: em produção o rodapé pintava antes do conteúdo e saltava.

- Causa: a home é transmitida com o esqueleto de `(com-carregamento)/loading.tsx` + rodapé, e o conteúdo chega
  depois no mesmo HTML. O esqueleto é mais baixo que a tela, então o rodapé ficava visível e era empurrado.
- Antes, em produção, 30 cargas por perfil: desktop 1440x900 com CLS 0,166 a 0,19 em 19 das 30; celular 412x915
  com 0 nas 30 de rede lenta e nas 30 de rede normal.
- Correção: o rodapé fica `visibility: hidden` enquanto o `<main>` do esqueleto está na tela
  (`data-carregando-rota` + regra `:has` no `globals.css`). Vale para o esqueleto de
  todas as rotas do grupo. Os esqueletos de quem busca dado no navegador (listas, despensa, salvos) não entram.

## 2. Landmines

- A regra exige o esqueleto como filho direto de `#conteudo`, e o rodapé como filho direto do `body`.
- Novo `loading.tsx` precisa do mesmo atributo.
- O E2E (`visitante.spec.ts`, sem JavaScript) confere o esqueleto de verdade e o rodapé escondido.
- Não troque por altura mínima no esqueleto: medido com conteúdo curto num celular 412x915, o rodapé que
  volta de fora da tela dá CLS 0,106.
- Localmente o salto não aparece (o HTML chega de uma vez). Para reproduzir, sirva o HTML de produção em dois
  pedaços, cortando antes de `<div hidden id="S:0">`.
