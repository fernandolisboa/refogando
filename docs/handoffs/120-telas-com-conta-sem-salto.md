# Handoff 120 — Telas com conta sem salto ao abrir (revisão geral, parte 15)

**Data:** 2026-12-29.
**Base:** `cfbd6a8`.
**Migração:** nenhuma.
**ADR:** nenhum.
**Política:** sem mudança (nenhum dado novo).

## 1. Escopo

R21: Perfil, Cardápio, Minhas criações e Seguindo saltavam ao abrir com conta (CLS de 0,17 a 0,38 no desktop,
medido em build local com dados semeados; depois, 0 a 0,001 no celular e no desktop).

- `LoadingSkeleton` marca `data-carregando`; o `globals.css` esconde o rodapé enquanto a marca existe (vale
  para todo `LoadingSkeleton`, inclusive Salvos, Despensa, Listas e Console). Falha na carga tira o esqueleto e o rodapé volta.
- Perfil: esqueleto `shape="form"`, alto o bastante para as seções de baixo ficarem fora da tela; a foto guarda
  o lugar enquanto a sessão está pendente.
- Cardápio: os dias em carga desenham almoço e jantar, a grade marca `data-carregando` e cada dia tem chave nova
  quando a semana chega.

## 2. O que ler primeiro

`src/components/ui/skeleton.tsx`, a regra `data-carregando` em `src/app/globals.css`, `DayCard` e a lista de dias
em `meal-plan-week-view.tsx`.

## 3. Landmines

- Esqueleto novo de tela usa `LoadingSkeleton` (ou marca `data-carregando`), senão o rodapé volta a saltar. A
  marca precisa sair quando a carga termina ou falha.
- O esboço do Cardápio tem a altura de um dia com duas receitas. Semana vazia troca por dias menores; a troca é de
  elementos (chave), então não conta como salto de layout.
- O formulário de Perfil que crescer ou encolher muito pede revisão das alturas do `shape="form"`.

## 4. Ficou de fora

Visitante que abre `/me/profile` vê um salto pequeno: o lugar da foto some quando a sessão responde que não há conta.

Home com conta em rede lenta no celular: CLS de 0,14 a 0,16, porque a faixa de visitante vem no HTML e some quando
a sessão chega (decisão do #631). Corrigir pede uma pista no navegador antes da pintura, o que mexe no item 8 da
Política de Privacidade.
