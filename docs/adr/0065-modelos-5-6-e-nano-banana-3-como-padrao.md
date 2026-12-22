# ADR-0065 — Claude Opus e Sonnet 5.6 e Nano Banana 3 como padrão

Status: aceito (2026-12-22)

Atualiza: ADR-0046 (dec. 1 defaults e lista pinada, dec. 5 "thinking desligado" por modelo), ADR-0034 (defaults das
tarefas) e ADR-0063 (dec. 2, default de imagem). Relaciona: ADR-0030 dec. 1 (tradução sem raciocínio), ADR-0055
(reserva de cota).

## Contexto

O dono pediu (2026-12-22) para o app usar os modelos novos: Opus e Sonnet 5.6 e o que houver de novo em outros
provedores.

- **Claude.** O cron da ADR-0046 já tinha trocado a produção para a 5.6 na passada das 11:00 UTC do mesmo dia
  (Geração, Sugestão de cardápio e Cenário no Opus 5.6; Tradução no Sonnet 5.6; a Extração fica no Haiku 5.5, o mais
  novo da família). Faltava o código: preço (sem ele o custo grava nulo), defaults, e duas mudanças da API.
- **Mudanças da API na 5.6** (guia de migração da Anthropic):
  1. O Sonnet 5.6 não desliga o thinking: `disabled` **e** `between_tools` dão 400. O nosso default "Sonnet ≥ 5.5 ⇒
     `betweenTools`" quebraria toda tarefa sem ajuste salvo.
  2. Saída estruturada que nunca casa com o schema termina em **200 com `stop_reason: "schema_enforcement_failed"`**,
     cobrada. O SDK não trata: `messages.parse` lança em JSON cortado (e o motivo da parada se perde), ou devolve o
     que casou por acaso. A orientação é descartar a resposta; repetir o pedido pode dar certo.
- **Imagem.** O Google marcou o Nano Banana 2 (`gemini-3.1-flash-image`) como descontinuado em 2026-10-06 (sem data
  de desligamento) e recomenda o Nano Banana 3, que a produção usa desde 2026-12-14 (validado ao vivo com 6 imagens).
- **Embedding.** `gemini-embedding-001` segue disponível até 2028-05-14; o sucessor é o `gemini-embedding-2`.

## Decisões

1. **Defaults:** `DEFAULT_TEXT_MODEL` = `claude-opus-5-6`, `DEFAULT_TASK_MODEL` = `claude-sonnet-5-6`; lista pinada =
   Opus 5.6, Sonnet 5.6, Haiku 5.5. Preços na tabela: Opus 5.6 $4/$20, Sonnet 5.6 $2/$10 (iguais aos da 5.5).
2. **Modelo que não desliga o thinking usa esforço `low` por padrão** nas tarefas que pedem "desligado" (Tradução,
   Extração, Cenário): Sonnet ≥ 5.6, Opus ≥ 5.5 e Fable ⇒ `{ thinking: default, effort: low }`. É o mais perto de "sem
   raciocínio" que eles aceitam; sem esforço explícito valeria o `medium` do modelo. O Sonnet 5.5 segue em
   `betweenTools`. A escada do cron (`upgradeCandidates`) usa o mesmo `low` no último degrau quando não há esforço
   salvo. Vale só para o DEFAULT: ajuste salvo no admin não muda.
3. **`parseStructured`** (`src/server/claude/structured.ts`) substitui `messages.parse` nas chamadas estruturadas:
   com `schema_enforcement_failed`, a resposta é descartada e vira `parsed_output: null`, que dispara a nova
   tentativa única que os chamadores já faziam (o Cenário não repete e cai nas regras). Duas falhas ⇒ `parse_failed`,
   ou `UnusableTranslationError` na tradução (falha da linha, conta no circuit-breaker). Os outros erros de parse
   lançam como antes, sem nova chamada paga. Quota: a 1ª resposta foi cobrada, então a reserva não volta (ADR-0055), e o
   custo gravado soma as duas chamadas. A nova tentativa só começa com 15 s ou mais de prazo. Na conversa, o prazo da
   destilação desconta o tempo do stream (`routeStartedAt`), para a rota responder antes de a Vercel matar a função.
   Na tradução, estourar o prazo na nova tentativa também é falha da linha.
4. **Default de imagem = Nano Banana 3.** O NB2 continua selecionável enquanto o Google o mantiver.
5. **Migração 0089** só troca o DEFAULT das colunas `default_model` e `image_gen_model`. Nenhuma linha muda, e o código
   anterior aceita os dois valores, então pode ir junto com o código (a landmine da ADR-0046 dec. 7 é sobre mover
   modelo salvo).
6. **Embedding não muda neste PR.** Os espaços vetoriais dos dois modelos não são comparáveis: a troca exige recalcular
   o catálogo inteiro e medir de novo o piso `SEMANTIC_MIN_SIM` (0,65, medido no 001) com buscas reais. Vai em PR
   próprio, sem pressa pelo prazo de 2028.
7. **Nenhum provedor novo.** O Jev (TypeSafe AI) só classifica e pontua, não gera texto, e nenhuma tarefa daqui o
   usa hoje. Adotá-lo seria funcionalidade nova, e um fornecedor novo muda a política de privacidade.

## Privacidade

Nada muda: mesmos fornecedores (Anthropic e Google) e mesmos dados.

## Consequências

- Gerações na 5.6 voltam a ter custo. Entre a troca do cron e o deploy, as linhas gravadas ficam com custo nulo.
- Uma falha de schema pode custar duas chamadas; as duas dividem o mesmo prazo (50 s, ou o que resta da rota).
