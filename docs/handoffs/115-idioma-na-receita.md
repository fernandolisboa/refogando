# Handoff 115 — Troca de idioma na receita (revisão geral, parte 10)

**Data:** 2026-12-28.
**Base:** `59ec9e4`.
**Migração:** nenhuma.
**ADR:** atualização no ADR-0020.
**Política:** sem mudança (nenhum dado novo).

## 1. Escopo

- R4: trocar o idioma numa receita abria "Not found" quando o slug é diferente por idioma.
- R5: a aba do caminho do dono mostrava só "Refogando".
- R6: Salvos vazio ganhou o link para Descobrir.

## 2. O que ler primeiro

1. `src/i18n/page-paths.ts` e `src/i18n/locale-switcher.tsx`.
2. `src/server/recipe/sibling-slug.ts`.
3. `src/app/[locale]/recipes/[id]/page.tsx` (`loadOwnerViewCached`, `generateMetadata`, o fim do caminho do dono).

## 3. Armadilhas

- Página nova com URL que muda de um idioma para o outro precisa declarar `LOCALE_PATHS_ATTR`; sem ele o seletor só troca o prefixo e o "Voltar" a trata como outra tela.
- O `redirect()` de slug de outro idioma só funciona como 307 porque não há Suspense/`loading.tsx` acima do detalhe (#578).
- `generateMetadata` só pode ler `headers()` fora do caminho público por slug.

## 4. Testes

`test/integration/recipe-language-switch.test.ts`, `test/ui/locale-switcher*.test.tsx`, `test/unit/in-app-history.test.ts`, `test/ui/saved-recipes-view.test.tsx` e o cenário de idioma em `e2e/specs/visitante.spec.ts`.
