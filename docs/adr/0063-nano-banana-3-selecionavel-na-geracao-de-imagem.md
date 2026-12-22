# ADR-0063 — Nano Banana 3 selecionável na geração de imagem

Status: aceito (2026-12-14)

> **Revisado por ADR-0065 (2026-12-22):** dec. 2 revogada: o default passou a ser o Nano Banana 3 (código + migração 0089).

> **Nota (ADR-0064, 2026-12-14):** o tamanho deixou de ser fixo em 1K e o thinking passou a ser escolhido por modelo
> no admin (1K e o thinking padrão do Google seguem como defaults).

Relaciona: ADR-0017 (contrato da geração de imagem, Gemini por REST sem SDK), ADR-0022 dec. 4 (custo gravado como
snapshot), ADR-0044 (diretor de arte do cenário), ADR-0055 (reserva de cota antes da chamada paga).

## Contexto

O Google lançou o **Nano Banana 3** (`gemini-nano-banana-3`) em dezembro de 2026. Fontes oficiais consultadas em
2026-12-14:

- Página de preços da Gemini API (aistudio.google.com/docs/pricing), tier Standard: input $1.50/1M, texto e
  thinking $7.50/1M, **imagem $30/1M**; imagem 1K = 1120 tokens ⇒ **$0.0336** (2K $0.0504, 4K $0.113, 8K $0.3402).
  O Nano Banana 2 (`gemini-3.1-flash-image`, o nosso default) custa $60/1M de imagem ⇒ $0.067 a imagem 1K, input
  $0.50, texto/thinking $3. **O NB3 custa metade por imagem.**
- Guia de geração de imagem: "Use Nano Banana 3 for new projects"; o NB2 vira "previous-generation". O NB3 traz
  transparência (RGBA), decomposição em camadas, segmentação e 8K; não tem 0.5K.
- Página do modelo (Google Cloud): suporta **GenerateContent** e Interactions; `temperature`, `topP`, `topK`,
  `seed` e logprobs dão HTTP 400; thinking sempre ligado (nível médio por padrão, `includeThoughts` desligado);
  as "imagens de rascunho" do raciocínio não são cobradas.

O seam `RealGeminiImageGenerator` já chama `:generateContent` com a mesma `GEMINI_API_KEY`, sem parâmetro de
amostragem, e a config do admin já tem um seletor de modelo de imagem com allowlist em código (ADR-0017).

## Decisão

1. **O NB3 entra na allowlist** `IMAGE_GEN_MODELS` (`NANO_BANANA_3_MODEL`) e aparece no seletor "Modelo" da
   aba IA do Console como "Nano Banana 3 (Gemini)". Nada de migração: a coluna `image_gen_model` é texto livre.
2. **O default continua o Nano Banana 2.** O default também é o `DEFAULT` da coluna `image_gen_model`; trocá-lo
   pediria migração, e trocar o modelo de produção é escolha do admin (um clique, reversível), não do deploy.
   Quando o NB3 estiver provado em produção, um PR à parte pode mudar o default (código + migração do default).
3. **Pedido explícito `generationConfig.responseModalities: ['TEXT', 'IMAGE']` e `imageConfig.imageSize: '1K'`**
   para todos os modelos (a forma documentada para a família; o app só usa 1K, e fixar o tamanho impede que uma
   mudança no default do Google suba o custo por imagem; a referência da API diz que o default é 1K, mas o guia
   de imagem diz que a saída acompanha o tamanho da imagem de entrada, o que numa edição poderia passar de 1K), e
   nenhum parâmetro de amostragem. A proporção continua livre.
4. **A resposta ignora partes `thought: true`**: se uma imagem de rascunho vier (só viria com `includeThoughts`,
   que não pedimos), ela nunca vira a imagem da receita.
5. **Tabela de preço com snapshot novo (2026-12-14)**: NB3 (1.50 / 30 / 7.50) e o NB2 corrigido para os preços
   atuais (input 0.50, thinking 3; antes 0.30 e 60). Só gerações novas usam a tabela; o `cost_usd` das antigas
   fica como foi gravado (ADR-0022 dec. 4). `candidatesTokenCount` continua todo na taxa de imagem (o texto que
   vem junto é mais barato, o erro é pequeno e para cima).
6. **Cota e reserva não mudam**: o teto diário conta imagens, não dinheiro, e a reserva da ADR-0055 vale para
   qualquer modelo do seam.

## Privacidade

Nenhuma mudança na política nem no registro de operações: o fornecedor (Google, Gemini API), a chave, os dados
enviados (prompt da imagem e, na edição, a foto-base), o país (EUA) e a base de transferência são os mesmos já
descritos (política item 5, ROPA linha "Google LLC (Gemini API)" e operação 4). Não há chave nova no ambiente.

## Consequências

- O admin compara os dois modelos trocando o seletor; o custo por imagem aparece no relatório de custo de IA.
- Recursos exclusivos do NB3 (fundo transparente, camadas, 2K/4K/8K) ficam de fora: o app usa só a imagem 1K
  (2K virou opção do admin no ADR-0064).
  Usá-los é outra decisão (tamanho e custo do blob, derivados WebP).
- Ajustes por modelo (nível de thinking do NB3, tamanho da imagem; entraram no ADR-0064) vão para o admin por
  modelo com default (como o `byModel` das tarefas de texto, ADR-0034), nunca fixos no código.
- O banco de comparação de geração (`src/server/generation/compare.ts`) segue no `DEFAULT_IMAGE_MODEL`, de
  propósito; não acompanha o seletor.
- O caminho real não é exercitado por teste (dublê de `fetch`); a primeira imagem gerada com o NB3 em produção é
  a validação ao vivo.
