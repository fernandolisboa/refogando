# Handoff 105 — Opus/Sonnet 5.6 e Nano Banana 3 como padrão

**Data:** 2026-12-22.
**Base:** main depois do #667 (ADR-0064).
**Migração:** 0089 `modelos_default_5_6` (só DEFAULT de duas colunas); próxima livre 0090.
**ADR:** ADR-0065 (novo).
**Política:** sem mudança.

## 1. Escopo

- `src/domain/claude-models.ts`, `text-cost.ts`, `image-gen-config.ts`: defaults, lista pinada, preços.
- `src/domain/ai-task-config.ts`: `thinkingOffFor`, `defaultSettings`, `upgradeCandidates` (esforço `low` quando o
  thinking não desliga).
- `src/server/claude/structured.ts` (novo): `parseStructured`, usado por `client.ts` e `translator.ts`.
- Testes: `test/unit/claude-structured.test.ts` (SDK real, `fetch` dublado), `ai-task-config`, `text-cost`.

## 2. O que ler primeiro

ADR-0065, depois ADR-0046 (cron de troca de versão).

## 3. Depois do merge

- Gerar uma receita: `generation.model = 'claude-opus-5-6'` com `cost_usd` preenchido.

## 4. Princípios inegociáveis

- Chamada estruturada nova usa `parseStructured`, nunca `messages.parse` direto.
- Modelo novo na tabela de preço no mesmo PR que o torna default (há teste para a lista pinada).

## 5. Landmines

- A chamada de teste do admin e do cron não manda schema: ela não prova que a saída estruturada funciona no modelo.
- `gemini-embedding-2` não é troca de string: ver ADR-0065 dec. 6.
