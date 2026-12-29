# Handoff 114 — Conta sem rede e texto do perfil (revisão geral, parte 9)

**Data:** 2026-12-29.
**Base:** `59ec9e4`.
**Migração:** nenhuma.
**ADR:** nenhum novo (adendo no ADR-0067).
**Política:** sem mudança (nenhum dado novo).

## 1. Escopo

- R1a: cair a rede e voltar para a aba não desmonta mais o perfil (nem Cardápio, Minhas criações, Seguindo,
  cabeçalho, sino, abas e página da receita). Correção num lugar só, o `useSession` de `@/lib/auth-client`.
  Se o primeiro `get-session` falha, as quatro telas mostram "Algo deu errado" com nova tentativa, não "Entre".
- R1b: sair do perfil com mudança por salvar pergunta (links, idioma, voltar, recarregar).
- R2: trocar, escolher ou tirar a capa, e a retirada por moderação, esquecem as listas guardadas (ADR-0066).
  Salvar o perfil também (nome e @ aparecem nos cards).
- R16: esqueleto em Perfil, Seguindo, Criações, Cardápio e nas seções do Console.

## 2. O que ler primeiro

1. Adendo do ADR-0067.
2. `src/lib/leave-guard.ts`, `src/components/discard-guard.tsx` (`usePageDiscardGuard`),
   `src/components/profile/unsaved-changes.tsx`.
3. `test/ui/profile-unsaved.test.tsx`, `e2e/specs/perfil-sem-salvar.spec.ts`.

## 3. Landmines

- `session.error` só chega à tela quando não há `data`. Quem precisar saber que a revalidação falhou com a sessão
  viva não tem como pelo `useSession` (hoje ninguém precisa).
- Formulário novo no perfil: chamar `useUnsavedChanges`. Página nova com texto: envolver na
  `UnsavedChangesGuard`.
- `Link` novo que não passe pelo `Link` do app nem pelo `RecipeLink` fura a guarda (o ESLint já barra `next/link`).
