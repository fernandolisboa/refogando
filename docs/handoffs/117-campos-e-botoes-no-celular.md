# Handoff 117 — Campos, botões e acabamento no celular (revisão geral, parte 12)

**Data:** 2026-12-29.
**Base:** `eaf5437`.
**Migração:** nenhuma.
**ADR:** adendos ao 0017 e ao 0018.
**Política:** sem mudança (nenhum dado novo).

## 1. Escopo

- R9/R10: letra de 16px nos campos e 44px de altura em campos e ações principais, só com toque.
- R11: a contagem de receitas no cartão de Cozinheiro desce para a linha de baixo em vez de ser cortada.
- R12: na miniatura da lista o selo vira "✨ IA" (o rótulo inteiro segue para o leitor de tela e no `title`).
- R13: o atalho ativo de Usuários no Console usa o mesmo estilo dos outros filtros.
- R14: `RetryButton` mantém o foco do teclado; os feeds não usam `disabled` no "Carregar mais".
- R15: miniatura dos resultados com `alt` vazio.
- R17: "Formulário estruturado" passou a "Escolher ingredientes" (pt-BR e en-US, guia junto).

## 2. Landmines

- `pointer-coarse:` não aparece no jsdom: confira no navegador com `isMobile` e `hasTouch`.
- A regra de 16px está fora de `@layer`; um `text-*` menor num campo não vale no toque, de propósito.
- `RetryButton` é para botão que sai da tela. Os diálogos de confirmação já cuidam do próprio foco.
