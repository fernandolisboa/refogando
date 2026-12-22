import { eq, sql } from 'drizzle-orm'
import { requireSession } from '@/server/auth/guard'
import { pgCode } from '@/server/recipe/visibility'
import { getDb, getClaudeClient } from '@/server/deps'
import { ClaudeProviderUnavailableError } from '@/server/claude/client'
import { embedTranslation } from '@/server/embedding/recompute'
import { DEFAULT_TEXT_MODEL } from '@/domain/claude-models'
import { errorLogFields, providerErrorLogFields } from '@/domain/error-report'
import { settingsForModel } from '@/domain/ai-task-config'
import { appConfig, creationSession, transcriptMessage, users } from '@/db/schema'
import { classifyWithReason } from '@/domain/generation'
import { parseTranscript, type TranscriptMessage } from '@/domain/transcript'
import {
  buildSystemPrompt,
  buildConversationPrompt,
  comRestricoesPedidas,
  promptStampFor,
  resolveNivelChefAxis,
  isNivelChef,
  type NivelChef,
  type PromptAxes,
} from '@/domain/briefing'
import { decidePostGenerationRestrictionNotices } from '@/domain/recipe-restrictions'
import { renderAvisos } from '@/domain/recipe-read'
import { parseListaRestricoes } from '@/domain/restricoes-perfil-parse'
import type { Restricao } from '@/domain/vocabulary'
import { parseRequestLocale, isUuid } from '@/server/http/params'
import { persistGeneration } from '@/server/generation/persist'
import { loadRecentRecipeGenAt } from '@/server/generation/quota'
import { loadActiveCozinhaSlugs } from '@/server/vocabulary/active-set'
import {
  capFromRecipeGenConfig,
  DEFAULT_RECIPE_GEN_CAP_BY_ROLE,
} from '@/domain/recipe-gen-config'
import { parseProCaps } from '@/domain/pro-caps'
import { decideRecipeGenQuota } from '@/domain/recipe-gen-quota'
import { QuotaExceededError, releaseQuotaHold, tryReserveQuotaHold } from '@/server/quota/atomic'

/**
 * Modo CONVERSA — streaming + destilação (issue #12, ADR-0009/0010).
 *
 * POST abre um ReadableStream NDJSON. Por que streaming (e não o 201/502 de
 * /api/generations): a UI mostra a conversa token-a-token e a Receita só nasce DEPOIS, da
 * destilação. Fluxo:
 *  1. requireSession → 401 JSON ANTES de abrir o stream (Anônimo-efêmero é #22, fora de
 *     escopo: a conversa exige Usuário logado, creation_session.user_id NOT NULL).
 *  2. parseTranscript(body.transcript) → 400 JSON ANTES de abrir o stream. O seam NUNCA é
 *     tocado com entrada inválida.
 *  3. body.sessionId (#15): se VEM, RETOMA a Session (a Transcrição cresce nela e a Receita
 *     se anexa por UPDATE); se NÃO vem, a Session é criada PREGUIÇOSAMENTE (back-compat com o
 *     contrato stateless de #12). Cada chamada persiste EXATAMENTE 2 falas novas — a última do
 *     Usuário (o turno) + a resposta acumulada do Assistente — com `seq` monotônico atribuído
 *     pelo servidor (coalesce(max(seq),-1)+1 na mesma tx) e bumpa `updated_at`. Os turnos
 *     anteriores JÁ foram persistidos em chamadas passadas — NÃO se re-grava.
 *  4. resolve `model` de app_config.default_model (default em código quando ausente).
 *  5. abre o stream: streamConversation() → frames {type:'token'} (ADR-0009, 1ª chamada);
 *     na conclusão do iterável, PERSISTE as 2 falas novas, depois roda a DESTILAÇÃO
 *     (generateRecipe, 2ª chamada, VERBATIM) → classify → UM frame terminal. A Receita
 *     destilada se anexa à Session via `existingSessionId` (UPDATE de recipe_id).
 *
 * DUAS chamadas distintas ao Claude (ADR-0009): streamConversation (texto) e generateRecipe
 * (single-shot, structured output). A destilação reusa buildConversationPrompt(transcript).
 *
 * WIRE = NDJSON (Content-Type application/x-ndjson), uma união discriminada por linha:
 *  - zero-ou-mais {type:'token',text}
 *  - EXATAMENTE UM terminal:
 *      {type:'recipe',outcome,recipeId,advisory,avisos?}  (SUCCESS/DEGRADED/PLAYFUL — espelha
 *        o 201 de /api/generations; devolve recipeId, NÃO o corpo da Receita)
 *      {type:'impossible',advisory}                        (hard-stop honesto, sem Receita)
 *      {type:'error',error:'geracao_invalida'}             (INVALID)
 *      {type:'error',error:'conflito_concorrente'}         (corrida de append na MESMA Session
 *        bateu no UNIQUE(creation_session_id, seq) → 23505; frame limpo em vez de close mudo)
 *
 * ASSIMETRIA DE TRANSPORTE (NÃO "consertar"): o caminho structured devolve HTTP 502 para
 * INVALID, mas aqui a destilação SEMPRE roda DEPOIS do stream abrir → os headers JÁ foram
 * enviados → INVALID NÃO pode usar status HTTP → é SEMPRE o frame in-band {type:'error'}.
 * Só as falhas PRÉ-stream (auth 401, shape 400) usam Response JSON normal.
 *
 * Aviso pós-geração (ADR-0004): só decidePostGenerationRestrictionNotices(receita destilada)
 * roda — NÃO há scan pré-geração de Briefing (a conversa não tem Briefing).
 *
 * RESERVA de cota (#640/#641, ADR-0055): logo antes de abrir o stream, a rota RESERVA o slot do turno
 * (`tryReserveQuotaHold`) sob a advisory lock do gate; estourou ⇒ o MESMO 429 JSON, sem tocar o Claude; o
 * cliente já abortado não reserva. A reserva nasce cobrada: a destilação persistida a consome (a `generation`
 * conta no lugar dela) e ela só volta quando o próprio `streamConversation` falha ANTES de qualquer evento com
 * um erro que prova "não cobrado" (`ClaudeProviderUnavailableError`). Depois que o stream começou, toda saída
 * fica cobrada: abort do cliente (inclusive durante a destilação), destilação inválida, 23505,
 * `controller.error`. Um turno = um slot.
 */

export const runtime = 'nodejs' // SDK Anthropic + postgres-js exigem Node, não Edge.

// #191 (ADR-0021): o stream de conversa + a destilação podem durar mais que o default de 10s do
// Vercel Hobby (kill → erro neutro ambíguo). 60s dá folga. Reversível (dica de plataforma).
export const maxDuration = 60

// Frames do contrato NDJSON. O {type:'recipe'} espelha o 201 de /api/generations.
type TerminalFrame =
  | {
      type: 'recipe'
      outcome: 'success' | 'degraded' | 'playful'
      recipeId: string | null
      advisory: string | null
      avisos?: ReturnType<typeof renderAvisos>
    }
  | { type: 'impossible'; advisory: string | null }
  | { type: 'error'; error: 'geracao_invalida' | 'conflito_concorrente' }
  // #446: cota estourada detectada ATOMICAMENTE na destilação (corrida perdida sob a advisory lock,
  // DEPOIS do stream abrir — headers já enviados, então in-band, não 429 HTTP). Carrega o countdown.
  | { type: 'error'; error: 'limite_geracao'; retryAfterMs: number }

const encoder = new TextEncoder()

// Cada linha é UM frame JSON, terminada por '\n'.
function ndjsonLine(frame: { type: 'token'; text: string } | TerminalFrame): Uint8Array {
  return encoder.encode(JSON.stringify(frame) + '\n')
}

/**
 * #15 — resolve a Session do turno e PERSISTE as 2 falas novas, tudo numa ÚNICA transação:
 *  1. Resolve a Session: `incomingSessionId` só é REUSADO se existir E for do `ownerId`
 *     (posse fail-closed — não se escreve na Session de outro Usuário); caso contrário (ou
 *     ausente) cria uma nova (lazy-create, back-compat com o contrato stateless de #12).
 *  2. Anexa EXATAMENTE 2 falas: a ÚLTIMA do Usuário (o turno novo) + a resposta acumulada do
 *     Assistente — com `seq` monotônico do servidor (coalesce(max(seq),-1)+1 NA tx) e bumpa
 *     `updated_at` (last-activity, ADR-0006). Os turnos anteriores já foram gravados antes.
 *
 * O índice UNIQUE(creation_session_id, seq) é a rede contra dupla atribuição (23505).
 * Devolve o `sessionId` resolvido (threado em persistGeneration como existingSessionId).
 *
 * CONTRATO: roda numa ÚNICA transação (resolve a Session + anexa as 2 falas + bumpa
 * updated_at, tudo ou nada). O CHAMADOR detém o contrato de abort/posse — esta função NÃO
 * checa `signal.aborted` (o `start` faz isso antes de chamá-la) nem (re)autentica o caller.
 * Dois appends concorrentes na MESMA Session colidem no UNIQUE(creation_session_id, seq):
 * o perdedor estoura 23505, que o `start` traduz no frame terminal {type:'error',
 * error:'conflito_concorrente'} (sem auto-retry — fora de escopo).
 */
async function ensureSessionAndAppendTurn(input: {
  ownerId: string
  incomingSessionId: string | null
  userTurn: TranscriptMessage
  assistantText: string
}): Promise<string> {
  const { ownerId, incomingSessionId, userTurn, assistantText } = input
  const db = getDb()

  return db.transaction(async (tx) => {
    let sessionId: string
    if (incomingSessionId) {
      const [existing] = await tx
        .select({ id: creationSession.id, userId: creationSession.userId })
        .from(creationSession)
        .where(eq(creationSession.id, incomingSessionId))
      // Reusa só se for do próprio Usuário; senão lazy-create (não escreve em sessão alheia).
      sessionId = existing && existing.userId === ownerId ? existing.id : ''
    } else {
      sessionId = ''
    }

    if (sessionId === '') {
      const [created] = await tx
        .insert(creationSession)
        .values({ userId: ownerId, mode: 'conversation', recipeId: null })
        .returning({ id: creationSession.id })
      sessionId = created.id
    }

    // seq monotônico atribuído NA tx (nunca do cliente). 2 falas → seq base e base+1.
    const [{ next }] = await tx
      .select({ next: sql<number>`coalesce(max(${transcriptMessage.seq}), -1) + 1` })
      .from(transcriptMessage)
      .where(eq(transcriptMessage.creationSessionId, sessionId))

    await tx.insert(transcriptMessage).values([
      { creationSessionId: sessionId, role: userTurn.role, content: userTurn.content, seq: next },
      { creationSessionId: sessionId, role: 'assistant', content: assistantText, seq: next + 1 },
    ])

    // Bumpa updated_at na MESMA tx (last-activity p/ TTL futuro — ADR-0006:7), mesmo que a
    // destilação ainda vá rodar depois (que tocará updated_at de novo no caminho de sucesso).
    await tx
      .update(creationSession)
      .set({ updatedAt: sql`now()` })
      .where(eq(creationSession.id, sessionId))

    return sessionId
  })
}

export async function POST(req: Request): Promise<Response> {
  const routeStartedAt = Date.now()
  // 1. AUTH FAIL-CLOSED: 401 JSON ANTES de abrir o stream.
  const g = await requireSession(req)
  if (!g.ok) return g.response
  const ownerId = g.session.user.id

  const body = (await req.json().catch(() => ({}))) as {
    transcript?: unknown
    sessionId?: unknown // #15: retoma a Session quando presente (uuid); lazy-create quando ausente.
    // ADR-0041: Restrições pedidas na conversa (pré-marcadas do perfil; a pessoa pode tirar a cada turno).
    restricoes?: unknown
  }

  // 2. Shape da Transcrição: 400 JSON ANTES de abrir o stream (seam NUNCA tocado).
  const parsed = parseTranscript(body.transcript)
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 })
  const transcript = parsed.transcript

  // 2b. ADR-0041: Restrições pedidas — ausente/null ⇒ nenhuma (back-compat). Fora do vocabulário ⇒ 400
  // restricao_invalida ANTES do stream. Entram no systemPrompt das duas chamadas; NÃO são gravadas na
  // Session nem no carimbo (minimização — dado sensível; a Receita destilada declara as suas).
  let restricoesPedidas: Restricao[] = []
  if (body.restricoes != null) {
    const r = parseListaRestricoes(body.restricoes)
    if (!r.ok) return Response.json({ error: 'restricao_invalida' }, { status: 400 })
    restricoesPedidas = r.restricoes
  }

  // #15: sessionId só é honrado se for uuid válido; qualquer outra coisa cai no lazy-create
  // (a posse é re-checada na persistência — só o dono retoma a própria Session).
  const incomingSessionId = typeof body.sessionId === 'string' && isUuid(body.sessionId)
    ? body.sessionId
    : null

  // 4. Modelo de app_config (default em código quando a linha singleton está ausente). UM toque de DB
  // serve ao modelo (#5) E ao teto de geração de receita (#167) — a linha singleton carrega ambos.
  const [cfg] = await getDb().select().from(appConfig)
  const model = cfg?.defaultModel ?? DEFAULT_TEXT_MODEL
  // ADR-0034: esforço/thinking do admin p/ a DESTILAÇÃO (o turno de chat em stream segue adaptive).
  const settings = settingsForModel('generation', cfg?.aiTasks, model)

  // 4b. Teto de geração de RECEITA por papel (#167), janela 24h deslizante — ANTES de ABRIR o stream
  // (e portanto ANTES de QUALQUER chamada paga: streamConversation E a destilação generateRecipe). A
  // conversa persiste uma `generation` na destilação que CONTA pro teto, então sem este gate o usuário
  // burlaria o teto pelo modo conversa (estourava no structured/free_text e continuava gerando aqui). O
  // 429 é JSON normal (os headers AINDA não foram enviados — diferente de geracao_invalida, que é
  // in-band) com `retryAfterMs` (countdown); a UI mapeia limite_geracao p/ mensagem amigável. cap ∞
  // (admin/papel ilimitado) pula a contagem. Espelha o gate de POST /api/generations.
  const capByRole = cfg?.recipeGenCapByRole ?? DEFAULT_RECIPE_GEN_CAP_BY_ROLE
  // Fase 2 (#466): tabela pro (re-validada) da MESMA linha singleton. `plan='pro'` + bundle ⇒ teto pro;
  // `free` OU sem tabela ⇒ `null` ⇒ teto de hoje (byte-idêntico). O gate atômico da destilação herda o cap.
  const proCaps = parseProCaps(cfg?.proCaps)
  const cap = capFromRecipeGenConfig(
    capByRole,
    g.session.user.role,
    g.session.user.plan,
    proCaps?.recipeGen ?? null,
  )
  // Pré-check BARATO (otimização, NÃO-atômico): early-reject ANTES de abrir o stream (429 JSON limpo). Quem
  // barra é a RESERVA do turno abaixo (ADR-0055: advisory lock + recontagem de eventos e reservas, ANTES do
  // Claude); o gate ATÔMICO DENTRO da tx de persistGeneration na destilação (via `quotaGate`) é a CONFIRMAÇÃO,
  // que consome a reserva — se a corrida for perdida lá, sai um frame terminal in-band.
  if (Number.isFinite(cap)) {
    const now = new Date()
    const recentAt = await loadRecentRecipeGenAt(getDb(), ownerId, now)
    const quota = decideRecipeGenQuota({ cap, recentAt, now })
    if (!quota.allowed) {
      return Response.json(
        { error: 'limite_geracao', retryAfterMs: quota.retryAfterMs },
        { status: 429 },
      )
    }
  }

  // Sinal de abort do request: em disconnect do cliente HTTP, o loop de tokens para e a
  // destilação é PULADA (não se paga uma 2ª chamada ao Claude p/ um cliente que sumiu; o slot do turno, esse,
  // fica COBRADO desde a reserva, ADR-0055). Passa também ao seam, para cancelar a chamada do SDK em voo.
  // Backpressure: o stream de tokens é limitado por max_tokens → não há buffering ilimitado p/ um cliente lento
  // conectado; só o disconnect importa, e o abort acima é o conserto correto e suficiente.
  const signal = req.signal

  // requestLocale é lido AGORA (Request ainda disponível) — o Aviso é renderizado no locale.
  const requestLocale = parseRequestLocale(req)

  // Eixos de composição do prompt (#420/#421, ADR-0029) — RESOLVIDOS na borda. `axes` molda AMBOS os
  // systemPrompts da conversa (a resposta breve na tela E a destilação), e `promptStamp` carimba a
  // versão na persist. Nível de habilidade (#421 dec.2): o modo conversa NÃO tem seletor (é identidade
  // do modo — uma conversa fluida, não um formulário) ⇒ só o DEFAULT do Perfil do ownerId vale aqui.
  // SPREAD ADITIVO (Regra C): resolveNivelChefAxis devolvendo {} colapsa p/ NEUTRAL_AXES byte-a-byte.
  const [meRow] = await getDb()
    .select({ nivelPadrao: users.nivelPadrao })
    .from(users)
    .where(eq(users.id, ownerId))
  const nivelPadrao: NivelChef | null =
    meRow?.nivelPadrao != null && isNivelChef(meRow.nivelPadrao) ? meRow.nivelPadrao : null
  const axes: PromptAxes = { ...resolveNivelChefAxis(null, nivelPadrao) }
  const promptStamp = promptStampFor(axes)

  // 4c. #640/#641 (ADR-0055): RESERVA o slot do turno IMEDIATAMENTE antes de abrir o stream — depois de tudo
  // que pode lançar ou devolver 4xx (nada entre aqui e o `new ReadableStream` lança). Sob a advisory lock do
  // gate: só `cap - contagem` pedidos paralelos passam; os demais levam o MESMO 429 JSON, sem tocar o Claude.
  // cap ∞ ⇒ `null` (sem lock, sem linha).
  // O cliente já foi embora antes da reserva? Não reserva (nada vai ser chamado) e devolve a mesma resposta de
  // um abort no stream: NDJSON vazio, sem frame terminal (ninguém está lendo).
  if (signal.aborted) return ndjsonResponse(null)
  const hold = await tryReserveQuotaHold(getDb(), { userId: ownerId, kind: 'recipe_gen', cap })
  if (!hold.allowed) {
    return Response.json({ error: 'limite_geracao', retryAfterMs: hold.retryAfterMs }, { status: 429 })
  }
  const holdId = hold.holdId
  // #446: gate ATÔMICO threado na destilação (persistGeneration). Estourou na corrida ⇒ QuotaExceededError,
  // capturado no `catch` do stream → frame terminal {type:'error',error:'limite_geracao'} (in-band).
  // ADR-0055: o gate CONSOME a reserva deste turno (`consumeHoldId`) antes da recontagem.
  const quotaGate = Number.isFinite(cap) ? { userId: ownerId, cap, consumeHoldId: holdId } : undefined

  // 5. Abre o stream NDJSON: tokens primeiro, depois UM frame terminal, depois fecha.
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // ADR-0055: o `streamConversation` ainda não rendeu nem terminou? Só nessa fase uma falha pode devolver
      // a reserva do turno.
      let streamPending = true
      try {
        // 1ª chamada (ADR-0009): streama texto token-a-token. Acumula a resposta do
        // Assistente p/ persistir como UMA fala (#15) depois que o stream completar.
        let assistantText = ''
        const tokens = getClaudeClient().streamConversation({
          // #420 (ADR-0029): systemPrompt composto pelo SEAM (base 'conversation_stream' + os fragmentos
          // dos eixos dos `axes`), e ADR-0041: + o fragmento das Restrições pedidas neste turno. Sem
          // restrições pedidas, `comRestricoesPedidas` é a identidade (o prompt é byte-a-byte o de antes).
          systemPrompt: comRestricoesPedidas(buildSystemPrompt('conversation_stream', axes), restricoesPedidas),
          transcript,
          model,
          signal,
          settings,
        })
        for await (const text of tokens) {
          streamPending = false
          // Disconnect do cliente: para o loop ANTES de enfileirar. Sem cliente p/ receber, o
          // stream do seam é cancelado (via `signal`) e a destilação é pulada — nada persiste.
          // ADR-0055: a reserva do turno fica COBRADA (o stream já começou a ser pago).
          if (signal.aborted) return
          assistantText += text
          controller.enqueue(ndjsonLine({ type: 'token', text }))
        }

        streamPending = false

        // Aborts MID-stream já foram tratados pelo early-return DENTRO do loop de tokens
        // acima. Este check pós-loop guarda o que vem DEPOIS: o append da Transcrição, a
        // destilação (2ª chamada ao Claude) e a persistência — nada disso roda se o cliente
        // sumiu (sem cliente p/ receber o frame terminal; nada de Transcrição persiste).
        if (signal.aborted) return

        // #15: PERSISTE as 2 falas novas (turno do Usuário + resposta do Assistente) e resolve
        // a Session (retoma a `incomingSessionId` do dono, ou cria preguiçosamente). A última
        // fala do transcript é GARANTIDAMENTE do Usuário (parseTranscript). Daqui pra frente,
        // `sessionId` é threado na destilação como existingSessionId (anexa a Receita por UPDATE).
        const sessionId = await ensureSessionAndAppendTurn({
          ownerId,
          incomingSessionId,
          userTurn: transcript[transcript.length - 1],
          assistantText,
        })

        // Abortado DURANTE o append (cliente sumiu enquanto a tx rodava): não queima a 2ª
        // chamada ao Claude (destilação). As 2 falas já commitadas são o turno real e ficam
        // — a retomada re-destila a partir delas. (Espelha o pre-append abort acima.)
        if (signal.aborted) return

        // 2ª chamada (ADR-0009): DESTILAÇÃO single-shot a partir da Transcrição (VERBATIM
        // o generateRecipe de #8). A estrutura nasce da SAÍDA do RecipeGenSchema.
        // #318: constrange a cozinha destilada ao vocabulário VIVO (data-driven, ADR-0025). Conjunto
        // ATIVO do DB DIRETO, carregado aqui (já passamos do gate de abort/quota acima).
        const cozinhaSlugs = [...(await loadActiveCozinhaSlugs(getDb()))]
        const prompt = buildConversationPrompt(transcript, axes, restricoesPedidas)
        const out = await getClaudeClient().generateRecipe({
          systemPrompt: prompt.systemPrompt,
          userPrompt: prompt.userPrompt,
          model,
          settings,
          signal,
          // O stream já gastou parte dos 60 s da rota: a destilação só usa o que resta (ADR-0065).
          routeStartedAt,
          cozinhaSlugs,
          // #420 (ADR-0029): eixos que produziram esta destilação (já embutidos no systemPrompt).
          axes,
        })
        const { result, reason: invalidReason } = classifyWithReason(out)
        // #463: telemetria de custo da DESTILAÇÃO (só o branch 'object' a carrega). O custo do STREAM da
        // conversa em si não tem linha própria (ver nota em client.ts.streamConversation) — esta linha
        // carimba o custo da destilação, que é o episódio de criação da conversa.
        const usage = out.kind === 'object' ? out.usage : undefined

        let terminal: TerminalFrame
        if (result.outcome === 'invalid') {
          console.error('[conversations/stream] destilação inválida:', { reason: invalidReason })
          // INVALID in-band (headers já enviados — NUNCA 502). NENHUMA generation/Receita é
          // persistida (erro de sistema puro não é episódio de criação — ADR-0006); a Session
          // e a Transcrição do turno JÁ foram gravadas acima (a conversa aconteceu — só a
          // destilação falhou; o Usuário pode tentar de novo na mesma Session).
          terminal = { type: 'error', error: 'geracao_invalida' }
        } else if (result.outcome === 'impossible') {
          // Sem Receita, mas HÁ episódio de criação. RETOMA a Session (#15): só bumpa
          // updated_at (recipe_id segue NULL) + insere a generation — NÃO cria 2ª Session.
          await persistGeneration({
            result,
            mode: 'conversation',
            origin: 'ai_chat',
            ownerId,
            model,
            existingSessionId: sessionId,
            promptStamp,
            quota: quotaGate,
            usage,
          })
          terminal = { type: 'impossible', advisory: result.advisory }
        } else {
          // success | degraded | playful → Receita privada (origin ai_chat). RETOMA a Session
          // (#15): anexa a Receita por UPDATE de recipe_id + insere a generation.
          const p = await persistGeneration({
            result,
            mode: 'conversation',
            origin: 'ai_chat',
            ownerId,
            model,
            existingSessionId: sessionId,
            promptStamp,
            quota: quotaGate,
            usage,
          })
          // #119: embeda a Receita destilada (best-effort, ASSISTIVO) p/ a Busca semântica. Falha
          // (sem key / 429 / rede) NÃO derruba o turno — a Receita já está persistida; a Busca degrada
          // pra FTS+trigram. Await (não fire-and-forget): a function serverless pode encerrar no return.
          if (p?.recipeId) {
            await embedTranslation(getDb(), p.recipeId, result.recipe.originalLocale).catch(() => {})
          }
          // Aviso pós-geração (#87/ADR-0004): só pós-geração (sem Briefing). Não-bloqueante.
          const postAvisos = decidePostGenerationRestrictionNotices({
            restricoes: result.recipe.restricoes,
            // gen schema emite `nome` (sem medida); o motor de aviso escaneia o TEXTO por alérgeno.
            ingredientes: result.recipe.ingredientes.map((i) => ({ rawText: i.nome })),
          }).avisos
          const avisos = renderAvisos(postAvisos, requestLocale)
          const frame: TerminalFrame = {
            type: 'recipe',
            outcome: result.outcome,
            recipeId: p?.recipeId ?? null,
            advisory: result.advisory,
          }
          // Anexa `avisos` SÓ quando há contradição (ausente ≠ vazio — espelha o 201).
          if (avisos.length > 0) frame.avisos = avisos
          terminal = frame
        }

        controller.enqueue(ndjsonLine(terminal))
        controller.close()
      } catch (err) {
        // Abort do cliente em voo (o seam estoura com AbortError): não é falha real, é
        // disconnect — não loga como erro nem tenta sinalizar um cliente que já sumiu. ADR-0055: cobrado.
        if (signal.aborted) return
        // ADR-0055: o provedor recusou o stream ANTES de qualquer evento, provadamente sem cobrar (HTTP de erro,
        // falha na fase de conexão ou sem chave — o seam já classificou). ÚNICO caso que devolve a reserva do
        // turno; o resto do `catch` (23505, cota, destilação, erro depois do 1º evento) deixa o slot cobrado.
        if (streamPending && err instanceof ClaudeProviderUnavailableError) {
          await releaseQuotaHold(getDb(), holdId)
        }
        // Corrida de append na MESMA Session: dois requests concorrentes batem no UNIQUE
        // (creation_session_id, seq) → 23505. Em vez de um close MUDO (que o cliente lê como
        // queda de stream ambígua), emite um frame terminal LIMPO e determinístico e fecha.
        // NÃO há auto-retry (fora de escopo — o cliente decide se reenvia o turno).
        if (pgCode(err) === '23505') {
          controller.enqueue(ndjsonLine({ type: 'error', error: 'conflito_concorrente' }))
          controller.close()
          return
        }
        // #446: cota estourada ATOMICAMENTE na destilação (corrida perdida sob a advisory lock, após o
        // stream abrir). Frame terminal limpo in-band (headers já enviados — não dá pra 429 HTTP), com
        // o countdown. NADA persistiu (a tx reverteu). A Session/Transcrição do turno já ficaram gravadas.
        if (err instanceof QuotaExceededError) {
          controller.enqueue(
            ndjsonLine({ type: 'error', error: 'limite_geracao', retryAfterMs: err.retryAfterMs }),
          )
          controller.close()
          return
        }
        // Erro durante o stream (ex.: seam estourou). Loga no servidor ANTES de errar o
        // stream — sem isso a falha é invisível em produção. Só tag + nome + código (ADR-0048,
        // `errorLogFields`): a mensagem e a stack de um erro do SDK ou do driver podem trazer
        // o conteúdo da Transcrição; nada delas vai para o log. O provedor indisponível loga o erro
        // do SDK que o seam embrulhou, não o embrulho: os erros do SDK 0.104 não definem `name`
        // (todos dizem `Error`), então vai a classe (`constructor.name`, ex. `InternalServerError`)
        // e o status HTTP, e marca `provedor=indisponivel` (a reserva do turno foi devolvida).
        console.error(
          err instanceof ClaudeProviderUnavailableError
            ? `[conversations/stream] falha no stream: ${providerErrorLogFields(err.cause)} provedor=indisponivel`
            : `[conversations/stream] falha no stream: ${errorLogFields(err)}`,
        )
        // Não há terminal: o cliente trata a ausência de frame terminal como aviso/retomada
        // (queda de stream). Erra o stream.
        controller.error(err)
      }
    },
    cancel() {
      // Cliente desconectou (cancelou a leitura do stream). `req.signal` já está abortado; o
      // loop em `start` checa `signal.aborted` e o seam recebe o `signal`, então o trabalho do
      // LLM para e a destilação é pulada. Nada a fazer aqui além de honrar o cancelamento.
    },
  })

  return ndjsonResponse(stream)
}

/** A resposta 200 NDJSON da conversa (o stream do turno, ou vazia quando o cliente já abortou). */
function ndjsonResponse(body: ReadableStream<Uint8Array> | null): Response {
  return new Response(body, {
    status: 200,
    headers: { 'content-type': 'application/x-ndjson; charset=utf-8' },
  })
}
