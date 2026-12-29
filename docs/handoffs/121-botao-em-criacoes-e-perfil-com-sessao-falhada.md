# Handoff 121 — Tentar de novo em Minhas criações e sessão falhada no perfil público (revisão geral, parte 16)

**Data:** 2026-12-29.
**Base:** `ab5a89d`.
**Migração:** nenhuma.
**ADR:** nota no 2º adendo de 29/12 do ADR-0067.
**Política:** sem mudança (nenhum dado novo).

## 1. Escopo

- R22: a falha de carga de Minhas criações ganhou "Tentar de novo" (`LoadError`), que refaz a busca.
- Resto do R18: com a 1ª leitura da sessão falhada, o perfil público não convida mais a entrar e mostra o
  `AccountCheckNotice`. Em `/cooks`, os cartões ficam sem "Seguir" (nem link para o login) e há um aviso só.
  Na Busca, os CTAs seguem o ramo logado, como enquanto a sessão está pendente; quem avisa é o topo.

## 2. O que ler primeiro

`src/lib/use-account-view.ts`, `profile-follow-section.tsx`, a prop `authed` de `cook-card.tsx`
(`null` = não se sabe).

## 3. Landmines

- Convite para entrar só com `view === 'out'`.
- A nova tentativa passa por `pending`: use `useAccountUnresolved` onde o convite reapareceria.
- `ProfileFollowSection` agora usa `useLocale` (via `AccountCheckNotice`): teste que renderiza o perfil
  público precisa de `LocaleProvider`.

## 4. Ficou de fora

A faixa de visitante da home (decisão do #631). R3 e R8 da revisão geral.
