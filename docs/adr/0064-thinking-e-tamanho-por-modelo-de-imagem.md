# ADR-0064 — Thinking e tamanho por modelo de imagem, no admin

Status: aceito (2026-12-14)

Relaciona: ADR-0063 (Nano Banana 3 selecionável; tamanho fixo em 1K, emendado aqui), ADR-0034 (ajustes por modelo
das tarefas de texto, `byModel`), ADR-0017 (contrato da geração de imagem), ADR-0022 dec. 4 (custo como snapshot).

## Contexto

Primeiras 6 imagens do Nano Banana 3 em produção (2026-12-14): US$ 0,040 a 0,049 por imagem, não os US$ 0,034 do
preço por imagem. A diferença é o thinking (760 a 1970 tokens por imagem a US$ 7,50/1M), que o NB3 roda sempre, no
nível médio por padrão. O dono pediu, como nas tarefas de texto (modelo, esforço, thinking), poder ajustar o modelo
de imagem no Console.

Docs do Google (Gemini platform, página de thinking, 2026-12-14):

| Modelo | Níveis de thinking | Default | Rascunhos (`thought: true`) por padrão |
|---|---|---|---|
| Nano Banana 3 (`gemini-nano-banana-3`) | MINIMAL, MEDIUM, HIGH | MEDIUM | não |
| Nano Banana 2 (`gemini-3.1-flash-image`) | MINIMAL, HIGH | MINIMAL | sim (no MINIMAL, sem imagem de rascunho) |

Nenhum dos dois desliga o thinking. `imageConfig.imageSize` aceita `512`, `1K`, `2K`, `4K` (o NB3 também `8K`, sem
`512`); o default da API é 1K. Imagem 2K = 1680 tokens de saída (1,5× a 1K).

## Decisão

1. **Ajustes por modelo de imagem: `thinking` e `size`**, guardados em `app_config.image_gen_by_model` (jsonb
   `{ [modelo]: { thinking, size } }`, migração 0088). Cada modelo guarda os seus; trocar de modelo no seletor mostra
   os ajustes dele. Modelo sem entrada usa os defaults.
2. **O que cada modelo aceita mora em código**, `IMAGE_MODEL_CAPABILITIES` (domínio), com o default de cada um:
   NB2 thinking mínimo/alto (padrão mínimo), tamanhos 512/1K/2K; NB3 thinking mínimo/médio/alto (padrão médio),
   tamanhos 1K/2K; tamanho padrão 1K nos dois. Os defaults reproduzem o comportamento de antes deste ADR (thinking
   no default do Google, 1K). Modelo novo na allowlist sem capacidades não compila.
3. **Sem 4K e 8K**: o derivado WebP lê o blob com teto de 25 MB (`GET_MAX_BYTES`), que um PNG 4K pode passar; o
   custo sobe 2× (4K) a 10× (8K); 8K pede timeout de 300 s. Entram só se um dia o app precisar.
4. **PUT estrito, leitura tolerante.** O PUT do admin recusa (400 `config_invalida`) modelo fora da allowlist, nível
   ou tamanho que o modelo não aceita e chave estranha. A leitura do banco descarta só o que não vale mais (modelo
   que saiu da allowlist, nível que o modelo deixou de aceitar); o resto segue.
5. **O pedido** leva sempre `imageConfig.imageSize` e `thinkingConfig { thinkingLevel (maiúsculo), includeThoughts:
   false }`: a geração resolve o nível de toda chamada (o do admin ou o default do modelo), então o pedido do NB2
   passa a levar `MINIMAL` explícito, que é o default dele. Só a bancada `compare.ts` não manda nível.
   `includeThoughts: false` evita que o NB2 no nível alto devolva imagens de rascunho; o filtro de `thought: true` da
   ADR-0063 continua como rede.
8. **A UI grava só o que difere do default** do modelo: modelo sem entrada segue o default em código, e um default
   que mude depois vale para quem nunca mexeu (como o `byModel` das tarefas de texto, que grava só o modelo
   editado).
6. **Sem chamada de teste ao salvar** (diferente das tarefas de texto, ADR-0034): uma chamada de teste de imagem é
   paga (~US$ 0,04) e as combinações já se limitam ao que as docs garantem. Se o Google recusar, a geração responde
   503 e o log mostra `geração de imagem falhou: HTTP 400 …`; o admin volta o ajuste.
7. A bancada de comparação de prompts (`compare.ts`) continua no modelo default com os defaults (sem ajuste).

## Privacidade

Nada muda: mesmo fornecedor, mesmos dados, nenhum dado pessoal novo (a coluna é configuração do admin).

## Consequências

- O relatório de custo de IA mostra o efeito: o custo de cada linha do ledger já é calculado dos tokens, então
  thinking mínimo ou 2K aparecem no `cost_usd` sem mudança no cálculo.
- O nível e o tamanho usados não ficam gravados por imagem (só tokens e custo). Se precisar comparar qualidade por
  ajuste, é outra coluna no ledger.
