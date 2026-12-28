# Observabilidade — catálogo das linhas de log

O app não tem fornecedor de observabilidade (ADR-0048). O que existe são linhas curtas no log de runtime da Vercel, cada uma com uma tag `[x]` no começo e, nas mais novas, campos `chave=valor`. Nenhuma linha catalogada aqui carrega dado pessoal (e-mail, nome, handle, id de usuário, IP, cookie, query string); as exceções conhecidas são o log CRU que o Next escreve por conta própria (abaixo) e o resíduo catalogado em `[claude/*]`.

**Privacidade.** O conteúdo destes registros está descrito na Política de Privacidade, item 3.7 ("Registros técnicos", chave `privacidade.s37Valores` em `src/i18n/messages/`): campo novo em log precisa caber no que ela diz, ou o mesmo PR muda a política (regra "Privacidade" do `CLAUDE.md`). A política afirma que **as linhas que nós escrevemos** não trazem IP, cookies, identificador da conta nem conteúdo de receita, e avisa que, num erro inesperado do servidor, o Next grava também a mensagem e a stack do erro (o log cru, abaixo em "Achar a stack"), que em casos raros pode trazer um trecho do dado que estava sendo processado.

## Como buscar

- **Painel:** Vercel → projeto → **Logs** (runtime). Busque pelo texto da tag (`[erro]`, `[mail]`…) e, se quiser, filtre pelo nível (`error`/`warning`/`info`). A busca é por substring: `origem=cliente`, `tipo=hidratacao`, `rota=/[locale]/recipes` funcionam.
- **CLI:** `vercel logs <url-do-deploy>` mostra o log ao vivo de um deploy; filtre com `grep '\[erro\]'`.
- **Retenção curta.** O log de runtime da Vercel guarda pouco tempo (depende do plano). Estas linhas servem para notar e investigar logo, não como histórico.

## `[erro]` — erros de servidor e de cliente (#590, ADR-0048)

### `[erro] origem=servidor` — `console.error`

Uma linha por erro que o Next entrega ao `onRequestError` (`src/instrumentation.ts`), em qualquer runtime.

```
[erro] origem=servidor rota=/[locale]/recipes/[id] metodo=GET tipo=render fonte=react-server-components erro=Error digest=2968751377
[erro] origem=servidor rota=/api/u/[handle] metodo=GET tipo=route fonte=- erro=DrizzleQueryError codigo=23505 digest=-
```

| Campo | Valor |
|---|---|
| `rota` | a DEFINIÇÃO da rota (`context.routePath`), sem grupo: `/[locale]/recipes/[id]`, `/[locale]/admin`, `/api/feed`. Nunca a URL pedida. |
| `metodo` | `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS` ou `OUTRO`. |
| `tipo` | `render` (página), `route` (route handler), `action` (server action), `proxy`, ou `-`. |
| `fonte` | `server-rendering`, `react-server-components`, `react-server-components-payload` ou `-`. |
| `revalidacao` | só quando o erro aconteceu numa revalidação: `stale` ou `on-demand`. |
| `erro` | o `name` do erro (`TypeError`, `DrizzleQueryError`); valor lançado que não é erro sai como o `typeof` (`string`). |
| `codigo` | só quando existe e é curto: SQLSTATE do Postgres (`23505` = unique, `40P01` = deadlock…) ou código do Node (`ECONNREFUSED`), no erro ou na `cause`. |
| `digest` | o digest do Next (`\d+` ou `\d+@E\d+`), ou `-` (route handler não tem). |

**Achar a stack:** busque o valor do `digest` no mesmo log. O Next escreve, junto, a mensagem e a stack do mesmo erro (é o log cru dele; pode conter o que o código pôs na mensagem). Sem digest, olhe as linhas vizinhas no mesmo request.

**O mesmo digest pode aparecer em duas linhas** (o render RSC e o SSR do mesmo request reportam o mesmo erro). Para contar erros, agrupe por digest.

**A resposta pode ter saído 200:** numa página com streaming (o grupo `(com-carregamento)` tem `loading.tsx`), o erro acontece depois do shell enviado; a linha sai do mesmo jeito. O export da conta (`GET /api/me/export`, também em streaming, #595) escreve a mesma linha quando falha no meio do corpo, porque esse erro não chega ao `onRequestError`.

`notFound()`, `redirect()` e o bailout de render dinâmico não geram linha (o Next filtra). Se o próprio formatador falhar, sai `[erro] origem=servidor formato=falhou`.

### `[erro] origem=cliente` — `console.warn`

Um relato do navegador recebido por `POST /api/client-errors` (`src/server/http/client-error-intake.ts`).

```
[erro] origem=cliente rota=/[locale]/recipes/[param] tipo=hidratacao erro=Error digest=- msg="React #418"
[erro] origem=cliente rota=/[locale]/me tipo=boundary erro=Error digest=2738485511
```

| Campo | Valor |
|---|---|
| `rota` | só a FORMA da página: `[locale]` (ou `[sem-locale]`), os segmentos estáticos do app e `[param]` no lugar de slug, handle e id. Sem query. |
| `tipo` | `boundary` (`src/app/[locale]/error.tsx`), `global` (`src/app/global-error.tsx`, erro no root layout), `janela` (erro não pego), `promessa` (rejeição sem `catch`), `hidratacao` (erro de hidratação do React). |
| `erro` | o `name` do erro no navegador. |
| `digest` | presente quando o erro veio de um Server Component: busque o mesmo digest em `origem=servidor` para achar a stack. |
| `msg` | só sem digest. Mensagem sanitizada, em JSON, ≤160: aspas viram `"…"`/`'…'` (menos `(reading 'title')`), URL/caminho `<url>`, e-mail e palavra com `@` `<email>`, `@handle` solto `<handle>`, UUID `<id>`, token `<token>`, número longo `<num>`, `Minified React error #N` vira `React #N` (decodifique em `react.dev/errors/N`). `=` vira `:` e `[erro]` vira `(erro)`: a `msg` nunca casa `origem=servidor`, `tipo=…` ou `digest=…` numa busca por substring. |

Um erro de hidratação recuperado pode chegar com a mensagem da CAUSA (o Next desembrulha `error.cause`), não com o `#418`.

Não viram relato: erro de chunk velho pós-deploy (é atualização; a página recarrega), falha de rede (`Failed to fetch`, `NetworkError`, `Load failed`), `AbortError`, o loop do `ResizeObserver`, `Script error.` e erros de script de outra origem ou de extensão. O navegador manda no máximo 5 relatos por carga de página e 20 por sessão; o endpoint aceita uma rajada de 5 requests a cada 10 s por IP (IPv6 pela /64). Corpo inválido ⇒ 400 `{ error: 'dados_invalidos' }`, sem linha.

### `[erro] origem=cliente limite=atingido` — `console.warn`

O endpoint passou de 60 linhas de relato no minuto nesta instância (conta só relato válido escrito; request inválido não gasta). Sai uma vez por janela de 1 minuto; o resto da janela é descartado em silêncio (429). O teto GLOBAL persistido (300 linhas por minuto somando as instâncias, ADR-0057) também responde 429 sem linha; quando ele está cheio, a instância guarda isso até a virada do minuto e nem consulta o banco. Se aparecer com frequência, algo está quebrando para muita gente ao mesmo tempo — ou alguém está martelando o endpoint.

## Outras tags

| Tag | Onde | Nível | O que diz |
|---|---|---|---|
| `[db]` | `src/server/deps.ts` | info | `runtime conecta como papel=<papel> origem=<APP_DATABASE_URL\|DATABASE_URL>`: uma linha por instância, na primeira conexão (#644, ADR-0058). Em produção, depois de criada a `APP_DATABASE_URL`, tem que dizer `papel=app_rw origem=APP_DATABASE_URL`; `papel=neondb_owner` em Production é a app rodando como dona do banco de novo. Só o nome do papel, nunca senha ou host. |
| `[mail]` | `src/server/mail/mailer.ts` | info/warn | `envio desligado (<tipo>): falta …`, `Resend aceitou o envio (<tipo>)`, `Resend recusou o envio (<tipo>): HTTP <status>`, `falha ao chamar o Resend (<tipo>): <nome do erro>`. |
| `[auth]` | `src/lib/auth.ts` | warn | `e-mail de conta não enviado (<reset\|verify\|finish>)`; `<etapa> falhou: <nome do erro> [código da causa]` (limpeza pós-cadastro e envio da confirmação). |
| `[admin-erasure]` | `src/server/admin/account-closure.ts` | info/warn | uma linha por encerramento de conta pela equipe no Console (#606): `concluída: motivo=<menor_16\|violacao_grave> conteudoPublicoRemovido=<true\|false> emailEnviado=<true\|false>` (info; `emailEnviado` é se o Resend aceitou o e-mail de encerramento; se foi tentado, com o e-mail de conta ligado, fica em `account_closure.notified_by_email`); `e-mail de encerramento não enviado: erro=<nome>` (warn). Sem id, e-mail, nome ou @: quem decidiu e quando ficam em `account_closure`. O envio em si deixa também a linha `[mail] … (conta)`. |
| `[account-purge]` | `src/app/api/cron/account-purge/route.ts`, `src/server/legal/account-purge-scan.ts` | info/warn/error | uma linha por passada: `passada concluída: <contagens>` (info) ou `passada com falha: <contagens>` (warn, e a rota responde 500). As contagens saem na ordem das etapas: `pendingSignupsPurged` (cadastros pendentes); `scanned`, `blobsReaped`, `reviewsCleared` (fotos de avaliação com 180 dias; `scanned` conta só as contas passadas do prazo que ainda tinham foto, então fica em 0 nos dias sem nada a expurgar); e a varredura do conteúdo privado das contas eliminadas (ADR-0050): `privateAccountsSwept`, `privateAccountsFailed`, `privateAccountsDeferred` (contas do lote da passada, até 25, que o orçamento de tempo não deixou começar; voltam amanhã. Conta só as do lote, não o total de contas com sobra), `privateRecipesDeleted`, `privateImagesDeleted`, `privateBlobsReaped`, `privateRowsDeleted` (só linhas apagadas) e `privateRowsScrubbed` (linhas que ficam sem o texto: sessões de criação, gerações, Briefings). Uma etapa que lançou some da linha. `<etapa> falhou: erro=<nome> [codigo=…]` (error); `conteúdo privado de uma conta anonimizada falhou: erro=<nome> [codigo=…]` (uma por conta; a conta volta na passada seguinte — a mesma conta falhando todo dia é o sinal). |
| `[retencao]` | `src/app/api/cron/retention/route.ts` | info/warn/error | uma linha por passada: `passada concluída: <contagens por passo>` (info) ou `passada com falha: <contagens>` (warn, e a rota responde 500), com `deferredSteps=N` quando o orçamento de tempo acabou e N passos ficaram para o dia seguinte; `<passo> falhou: erro=<nome> [codigo=…]` (error, uma por passo; o passo é o `label` de `RETENTION_STEPS`, ex. `expurgo das sessões vencidas falhou: erro=Error codigo=57014`). Prazos no ADR-0050. |
| `[ai-models]` | `src/app/api/cron/ai-models/route.ts`, `src/server/claude/model-auto-upgrade.ts` | info/warn | passada do cron (`passada concluída: <contagens>`), troca de versão (`<tarefa>: A → B (…)`), modelo sem preço, recusas e Models API fora. |
| `[claude/<método>]` | `src/server/claude/client.ts`, `model-catalog.ts`, `model-probe.ts` | warn/error | `falha na chamada (→ parse_failed)` (nome, status, tipo e id do erro da Anthropic, mensagem com aspas mascaradas); `parse_failed (<motivo>)` (id e `stop_reason` da resposta); `valores fora do vocabulário caíram no fallback` (total e, por valor, só o campo e o tamanho, nunca o valor: é conteúdo de receita); Models API ou chamada de teste indisponível (nome e status). |
| `[blob-sweep]` | `src/app/api/cron/blob-sweep/route.ts`, `src/server/images/blob-sweep.ts` | info/warn | uma linha por passada semanal (#603): `passada concluída: <contagens>` (info), `passada travada: <contagens>` (warn: nada foi apagado nem re-encodado, porque os órfãos passaram de 25% dos `antigos`, sinal de banco que perdeu linhas; ver o módulo) ou `passada com falha: erro=<nome> [codigo=…]` (warn, 500, nada apagado). Contagens: `listados`, `antigos` (gravados há mais de 24 h), `orfaos`, `apagados` (até 500 por passada), `travada`, `listagemIncompleta` (o orçamento acabou no meio da listagem) e, até 2026-11-30, as fotos antigas com metadado: `fotosVerificadas`, `fotosComMetadado`, `fotosReencodadas`, `fotosFalhas`, `fotosRestantes` (ficaram para a semana seguinte). `pulada: ambiente=<preview|development|local>` (info) fora de produção; `pulada: pausa=1` (info) com `BLOB_SWEEP_PAUSE=1`. Até 2026-10-24 a linha tinha também `orfaosRetidos` e `antigosNaoRetidos` (retenção dos órfãos anteriores a 2026-09-19, removida no #635). |
| `[image-derivatives]` | `src/app/api/cron/image-derivatives/route.ts`, `src/server/images/derivatives-backfill.ts` | info/warn | passada do cron de derivados; `original ilegível: <nome do erro>`. |
| `[imagens]` | `src/server/images/image-derivatives.ts` | warn | `derivados não gerados (<etapa>): <motivo ou nome do erro>`. |
| `[image-scene]` | `src/server/images/image-scene.ts` | info/warn | diretor de arte: `diretor <ok\|prazo\|falhou>: registro=… fonte=… recipe=<id da Receita> modelo=… in=… out=… ms=…`; `diretor lançou, seguindo com as regras: erro=<nome> [codigo=…]`. |
| `[generations]` | `src/app/api/generations/route.ts` | error | geração ou lote de variações inválido (→ 502), com os motivos da classificação. |
| `[conversations/stream]` | `src/app/api/conversations/stream/route.ts` | error | `falha no stream: erro=<nome> [codigo=…]` (com ` provedor=indisponivel` quando o Claude recusou o stream antes do 1º evento sem cobrar, ADR-0055: aí `erro` é a classe do erro da Anthropic que o seam embrulhou, ex. `InternalServerError`, ou `AnthropicKeyMissingError`, seguida de `status=<HTTP>` quando houver); `destilação inválida:` + `{ reason }` (o motivo da classificação). |
| `[claude/*]` | `src/server/claude/client.ts`, `model-probe.ts`, `model-catalog.ts` | warn/error | `[claude/<método>] falha na chamada (→ parse_failed):` + `{ name, status, type, requestID, message }`; `[claude/<método>] parse_failed (<motivo>):` + `{ id, stopReason }`; `[claude/<método>] valores fora do vocabulário caíram no fallback:` + `{ total, descartes }`; `[claude/probe] chamada de teste indisponível:` + `{ name, status }`; `[claude/models] Models API indisponível (→ lista pinada):` + `{ name, status }`. Resíduo conhecido: o `message` da falha de chamada é o do provedor, com o texto entre aspas trocado por `"…"` e teto de 300 caracteres, e o `valor` de um descarte pode ecoar uma palavra curta do pedido (até 32 caracteres com cara de rótulo). |
| `[takedown]` | `src/server/legal/takedown-intake.ts`, `src/app/api/legal/takedown/route.ts` | info/warn | aviso ao Encarregado de um ticket novo do formulário de Seus direitos (#648, ADR-0057): `e-mail de chegada adiado para o resumo diário: motivo=<teto_por_hora\|teto_diario>` (info: estourou o teto de e-mails de chegada por hora ou a parte da chegada no teto diário; o ticket está gravado, no painel de SLA e entra no resumo do cron `dsar-sla`); `e-mail de chegada não confirmado: erro=<nome> [codigo=…]` (warn: o teto ou o carimbo falharam no banco; o resumo cobre); `limite=atingido bucket=takedown_global` (warn: o teto TOTAL do formulário barrou um envio; uma linha por janela de 1 h em cada instância: é o sinal de uma enxurrada que fechou o formulário para todos, e quem tentou recebeu o 429 que aponta o e-mail). Sem id do ticket, IP ou dado do titular (cabe no item 3.7 da política: só nome e código). Os outros 429 do limitador (por IP no formulário, busca, relato de erro) não escrevem linha: numa enxurrada, a linha seria a própria enxurrada. |
| `[cache-tags]` | `src/server/cache-tags.ts` | warn | `falha ao expirar a tag <tag>; o valor novo espera a revalidação por tempo: erro=<nome> [codigo=…]`. |
| `[notification]` | `src/server/notification.ts` | error | `emit falhou (engolido): erro=<nome> [codigo=…]`. Destinatário com a conta eliminada não recebe notificação (sem linha). |
| `[home]` | `src/app/[locale]/(com-carregamento)/page.tsx` | warn | `falha ao ler a config da descoberta na web; gatilhos escondidos: erro=<nome> [codigo=…]`. |
| `[e2e]` | `src/instrumentation.ts`, `src/server/e2e/fetch-guard.ts` | warn/error | só no harness do E2E: `MODO FAKE ATIVO` e `fetch RECUSADO para fora de loopback`. Em produção, nunca. |

`[cache-tags]`, `[notification]`, `[home]`, `[conversations/stream]` e `[image-scene]` passavam o objeto do erro inteiro (ou a mensagem) ao console; desde 2026-10-22 (#473) logam só nome e código, por `errorLogFields` (`src/domain/error-report.ts`): o erro do Drizzle leva os parâmetros da query, que podem ter e-mail ou ids.

No navegador (não chegam ao log da Vercel): `[criar]` (`src/components/recipe/create-drawer-lazy.tsx`, a gaveta não carregou) e `[conversation]` (`src/hooks/use-conversation-chat.ts`, linha NDJSON malformada).

## Linha nova

- Comece com a tag entre colchetes; prefira `chave=valor` com chaves ASCII.
- Do erro, só nome e código, por `errorLogFields(err)` (`src/domain/error-report.ts`: `erro=<nome> [codigo=…]`). Nunca mensagem de erro que possa ter dado de usuário, corpo, query, cookie, e-mail, nome, handle ou IP.
- Uma linha por desfecho. Registre a tag aqui.
