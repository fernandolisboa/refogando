# Handoff 103 — Nano Banana 3 selecionável na geração de imagem

**Data:** 2026-12-14.
**Base:** main depois do #665.
**Migração:** nenhuma (próxima livre segue 0088).
**ADR:** ADR-0063 (novo); nota no ADR-0017.
**Política:** sem mudança (mesmo fornecedor, mesma chave, mesmos dados; ver ADR-0063 "Privacidade").

## 1. Escopo

- `src/domain/image-gen-config.ts`: `NANO_BANANA_3_MODEL = 'gemini-nano-banana-3'` na allowlist
  `IMAGE_GEN_MODELS`; o default (`DEFAULT_IMAGE_MODEL`) continua `gemini-3.1-flash-image`.
- `src/domain/image-cost.ts`: snapshot de preço 2026-12-14 (NB3 novo; NB2 corrigido).
- `src/server/images/image-generator.ts`: `responseModalities: ['TEXT', 'IMAGE']` e `imageSize: '1K'`; ignora
  partes `thought: true`.
- `src/components/admin/ai-config-section.tsx` + `aiModeloNanoBanana3` (pt-BR/en-US): opção no seletor.
- Testes: `test/unit/image-generator-request.test.ts` (novo), `image-cost`, `image-gen-config`,
  `test/ui/ai-config-section.test.tsx`.

## 2. O que ler primeiro

1. ADR-0063 (preços e fontes).
2. `RealGeminiImageGenerator.generateDishImage`.

## 3. Depois do merge

- Console → IA → Modelo (imagem) → "Nano Banana 3 (Gemini)" → Salvar. Gerar uma imagem em qualquer receita.
- Nos logs da Vercel, um erro aparece como `geração de imagem falhou: HTTP <status> …` (o corpo do Gemini vai
  junto). 400/404 ⇒ voltar o seletor para o Nano Banana 2 (nenhum dado muda) e ler o corpo.
- No relatório de custo de IA, a imagem NB3 deve sair perto de US$ 0,034.

## 4. Princípios inegociáveis

- Modelo de imagem é escolha do admin, com default em código; nunca trocar o modelo de produção num deploy.
- Nada de `temperature`/`topP`/`topK`/`seed` no pedido de imagem (400 no NB3).
- Preço novo só para gerações novas; nunca recalcular `cost_usd` gravado.

## 5. Landmines

- Mudar `DEFAULT_IMAGE_MODEL` muda o default da coluna `image_gen_model` no schema do Drizzle ⇒ pede migração.
- Novo modelo de imagem sem linha em `IMAGE_PRICE_TABLE` grava custo nulo (honesto, mas some do relatório).
