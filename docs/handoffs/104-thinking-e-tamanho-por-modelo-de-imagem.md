# Handoff 104 — Thinking e tamanho por modelo de imagem

**Data:** 2026-12-14.
**Base:** main depois do #666 (ADR-0063).
**Migração:** 0088 `image_gen_by_model` (jsonb, default `{}`); próxima livre 0089.
**ADR:** ADR-0064 (novo); emenda a dec. 3 do ADR-0063 (tamanho deixa de ser fixo em 1K).
**Política:** sem mudança.

## 1. Escopo

- `src/domain/image-gen-config.ts`: `IMAGE_THINKING_LEVELS`, `IMAGE_SIZES`, `IMAGE_MODEL_CAPABILITIES`,
  `resolveImageModelSettings`, `parseImageGenByModel` (PUT, estrito), `readImageGenByModel` (banco, tolerante);
  `ImageGenConfig.byModel`.
- `src/db/schema.ts` + `drizzle/0088_image_gen_por_modelo.sql`.
- `src/server/app-config.ts` (lê), `src/app/api/admin/config/route.ts` (grava só quando o corpo traz `byModel`).
- `src/server/images/image-generator.ts`: `thinkingLevel`/`imageSize` no pedido.
- `src/server/recipe/image.ts` (`generateAndStoreGalleryImage`): resolve os ajustes do modelo da config. Vale para
  o dono e para o catálogo (os dois passam por ali).
- `src/components/admin/ai-config-section.tsx`: selects Thinking e Tamanho ao lado de Modelo.
- Testes: `test/unit/image-gen-config.test.ts`, `test/unit/image-generator-request.test.ts`,
  `test/ui/ai-config-section.test.tsx`, `test/integration/admin-config.test.ts`.

## 2. O que ler primeiro

1. ADR-0064 (tabela de níveis por modelo).
2. `IMAGE_MODEL_CAPABILITIES` e `resolveImageModelSettings`.

## 3. Depois do merge

- Console → IA → Geração de imagem: escolher Thinking "Mínimo" no Nano Banana 3, salvar, gerar uma imagem. No
  relatório de custo (ou `image_generation.thinking_tokens`), o thinking deve cair bastante.
- Erro do Google com um ajuste aparece como `geração de imagem falhou: HTTP 400 …` nos logs da Vercel.

## 4. Princípios inegociáveis

- Ajuste de modelo de imagem é do admin, por modelo, com default em código; nunca fixo no pedido.
- Nível ou tamanho novo só entra em `IMAGE_MODEL_CAPABILITIES` com fonte do Google.

## 5. Landmines

- 4K/8K: o derivado WebP lê o blob com teto de 25 MB; liberar exige rever `GET_MAX_BYTES` e o custo.
- O NB2 devolve rascunhos por padrão no nível alto; o pedido manda `includeThoughts: false`. Não remover.
- O `fetch` ao Gemini não tem timeout próprio (anterior a este PR); as rotas têm `maxDuration = 60`. Thinking alto
  com 2K deixa a chamada mais lenta: se a função estourar, o Gemini cobra e não há imagem. Se aparecer, pôr um
  `AbortSignal.timeout` abaixo de 60 s.
- Depois do merge, o pedido do NB2 passa a levar `thinkingLevel: MINIMAL` explícito (antes ia sem); se o Google o
  recusar, o log mostra `HTTP 400` na primeira geração com o NB2.
