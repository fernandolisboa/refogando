/**
 * Seam ÚNICO e mockável para o cliente do Claude (Anthropic).
 *
 * Na fundação (#2) a interface era mínima — só `echo` — o suficiente para provar
 * que toda chamada ao Claude passa por uma interface e que o teste pode trocá-la por
 * um dublê determinístico sem tocar a rede.
 *
 * A issue #8 (dona do kernel de geração) ESTENDE esta interface com `generateRecipe`,
 * já com a forma real: structured outputs via schema canônico (`RecipeGenSchema` +
 * `zodOutputFormat`), e o RESULTADO CRU DA FRONTEIRA (`GenerationOutput`) que o kernel
 * puro `classify` (em `@/domain/generation`) mapeia para a taxonomia. O comentário
 * consultivo (`advisory`) trafega FORA da Receita (ADR-0009).
 *
 * `GenerationOutput` vive no DOMÍNIO (`@/domain/generation`) e é importado AQUI (server
 * → domínio), nunca o contrário: mantém a fronteira sem cheiro de domínio→server.
 */

import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'

import { acceptsEffort } from '@/domain/claude-models'
import {
  defaultSettings,
  maxTokensFor,
  tuningParams,
  type ModelSettings,
} from '@/domain/ai-task-config'
import type { GenerationOutput } from '@/domain/generation'
import type { TextUsage } from '@/domain/text-cost'
import type { TranscriptMessage } from '@/domain/transcript'
import type { PromptAxes } from '@/domain/briefing'
import { parseStructured, structuredDeadline } from '@/server/claude/structured'
import { isConnectPhaseFailure } from '@/server/http/connect-phase'
import {
  buildRecipeGenSchema,
  buildRecipeGenListSchema,
  type CampoDescartado,
} from '@/domain/recipe-gen-schema'
import {
  IngredientExtractionSchema,
  EXTRACTION_MAX_TOKENS,
  type ExtractionOutput,
} from '@/domain/ingredient-extraction'
import {
  MENU_SUGGESTION_MAX_TOKENS,
  MenuSuggestionSchema,
  type MenuSuggestionOutput,
} from '@/domain/menu-suggestion'
import {
  IMAGE_SCENE_DIRECTOR_MAX_TOKENS,
  ImageSceneDirectorSchema,
  type ImageSceneDirectorOutput,
} from '@/domain/image-scene-schema'

/**
 * Forma da entrada da geração (em #8, mínima: o prompt já montado vive a montante).
 * #11/#12 montam o prompt; #8 só transporta. `model` é resolvido de
 * `app_config.default_model` na rota.
 */
export type GenerationInput = {
  systemPrompt: string
  userPrompt: string
  model: string
  // OPCIONAL (back-compat: todos os call sites de #8/#11/#88 seguem compilando). #12 passa
  // o `req.signal`: se o cliente HTTP desconecta antes da destilação, o abort propaga ao SDK
  // e a chamada (parse) é cancelada — não se queima quota gerando p/ um cliente que sumiu.
  signal?: AbortSignal
  // Conjunto ATIVO de slugs de cozinha (#318, ADR-0025 Decisão 4): constrange `cozinha` na saída
  // structured (`buildRecipeGenSchema` → zodOutputFormat) ao vocabulário VIVO: vai como dica ao modelo,
  // e uma cozinha fora dele vira null no parse. OPCIONAL (back-compat): ausente/vazio ⇒ `z.string()` (sem constraint). A
  // BORDA resolve o conjunto (loadActiveCozinhaSlugs); o FakeClaudeClient o ignora (devolve canned).
  cozinhaSlugs?: readonly string[]
  // Eixos de composição do prompt (#420, ADR-0029): resolvidos na BORDA e já EMBUTIDOS no
  // `systemPrompt` (via buildSystemPrompt). Trafegam aqui como PROVENIÊNCIA da geração (o que a
  // produziu), espelhando `cozinhaSlugs` como campo OPCIONAL/back-compat. O RealClaudeClient NÃO os
  // relê (o systemPrompt já os codifica); a BORDA carimba a versão separadamente via `promptStampFor`
  // no persist. OPCIONAL: ausente ⇒ eixos neutros. O FakeClaudeClient os ignora (devolve canned).
  axes?: PromptAxes
  // Quando a rota já gastou tempo antes desta chamada (a conversa: o stream vem antes da destilação), o
  // início dela (`Date.now()`): o prazo da Geração encolhe para caber no `maxDuration = 60`. Ausente ⇒ 50 s.
  routeStartedAt?: number
  // Ajustes do modelo p/ ESTA tarefa (ADR-0034): esforço e thinking escolhidos no admin. OPCIONAL
  // (back-compat): ausente ⇒ esforço medium nas famílias selecionáveis e thinking no default do modelo.
  settings?: ModelSettings
}

/**
 * Entrada do streaming da conversa (#12, ADR-0009 — DUAS chamadas distintas ao Claude). A
 * 1ª (esta) STREAMA texto token-a-token; a 2ª (DESTILAÇÃO) reusa `generateRecipe` VERBATIM
 * (single-shot, structured output). `transcript` é a Transcrição validada; `systemPrompt` é
 * o de conversa (NÃO o de destilação — esse vive na chamada `generateRecipe`).
 */
export type ConversationStreamInput = {
  systemPrompt: string
  transcript: ReadonlyArray<TranscriptMessage>
  model: string
  // OPCIONAL: o `req.signal` da rota. Em disconnect, o abort propaga ao SDK e o stream é
  // cancelado — o servidor para de consumir o stream do LLM (e a destilação é pulada).
  signal?: AbortSignal
  // Ajuste da tarefa Geração no admin (ADR-0034): a conversa com o chef usa o mesmo. Ausente ⇒ o
  // default da tarefa.
  settings?: ModelSettings
}

export interface ClaudeClient {
  echo(text: string): Promise<string>
  generateRecipe(input: GenerationInput): Promise<GenerationOutput>
  // "Gerar 2, o usuário escolhe" (#423, ADR-0029 dec.6): UMA chamada structured cujo schema devolve uma
  // LISTA de 2 variações (buildRecipeGenListSchema). Mapeia cada item de `variacoes` p/ um GenerationOutput
  // (mesmo branch de stop_reason/parse_failed do single). CAMINHO NOVO paralelo — `generateRecipe` fica
  // INTACTO. SEM temperature/seed (o Opus 4.8 rejeita — a variedade vem do PROMPT). Truncamento (max_tokens
  // no meio da 2ª) OU cardinalidade ≠ 2 ⇒ trata como parse_failed do LOTE (`[{kind:'parse_failed'}]`),
  // erro de geração — NÃO inventa/degrada. `axes` só é PROVENIÊNCIA (o systemPrompt já os codifica).
  generateRecipeVariants(input: GenerationInput): Promise<GenerationOutput[]>
  // Streaming conversacional: rende deltas de texto. A conclusão do iterável é o sinal
  // terminal (SEM sentinela). #12 só consome o texto; thinking NÃO é rendido.
  streamConversation(input: ConversationStreamInput): AsyncIterable<string>
  // Extração de ingredientes (#112): ORGANIZA o texto natural do Usuário em itens
  // estruturados (NÃO gera Receita). Mesma disciplina de structured output de
  // generateRecipe (messages.parse + reparo), mas no `IngredientExtractionSchema` e com
  // um teto de tokens próprio. Reusa `GenerationInput` (já carrega systemPrompt/userPrompt/
  // model/signal) — a rota passa o modelo da tarefa Extração (ADR-0034), não o default da Geração.
  extractIngredients(input: GenerationInput): Promise<ExtractionOutput>
  // Sugestão de cardápio (ADR-0036): ESCOLHE Receitas de uma lista fechada para os dias × refeições
  // pedidos (NÃO gera Receita). Mesma disciplina structured (messages.parse + reparo) no
  // `MenuSuggestionSchema`, com o modelo/ajuste da tarefa `menu`. Reusa `GenerationInput`.
  suggestMenu(input: GenerationInput): Promise<MenuSuggestionOutput>
  // Diretor de arte da imagem (ADR-0044): escolhe o CENÁRIO da foto do prato (registro, enquadramento,
  // região, detalhes) a partir da receita. Structured no `ImageSceneDirectorSchema`, modelo/ajuste da
  // tarefa `imageScene`. UMA tentativa, sem reparo (roda antes de toda imagem, com prazo curto): qualquer
  // não-sucesso é `failed` e a imagem segue com as regras de reserva. NUNCA lança.
  directImageScene(input: GenerationInput): Promise<ImageSceneDirectorOutput>
}

// Mapeia o `message.usage` cru da Anthropic → `TextUsage` normalizado (#463). DEFENSIVO e NULL-HONESTO:
// bloco de usage AUSENTE (o SDK mudou de forma) ⇒ `undefined` ⇒ custo/tokens NULL no ledger — NÃO finge
// 0 (espelha `mapGeminiUsage` do lado da imagem, que devolve undefined sem telemetria). Presente-mas-com-
// campo-faltando ⇒ default 0 nesse campo (telemetria presente, só aquele número ausente). NUNCA lança.
function mapTextUsage(usage: { input_tokens?: number; output_tokens?: number } | null | undefined): TextUsage | undefined {
  if (!usage) return undefined
  return {
    inputTokens: usage.input_tokens ?? 0,
    outputTokens: usage.output_tokens ?? 0,
  }
}

// Teto de tokens da geração. É TETO, não custo (cobra-se o que sai). Largo porque o thinking entra na
// conta: Opus 5.5+ e Sonnet 5.6 rodam com thinking SEMPRE ligado (não dá p/ desligar), e 4096 truncava a
// Receita no meio → stop_reason 'max_tokens'. Estourar → 'max_tokens'.
const MAX_TOKENS = 12_000

// Teto de tokens do lote de 2 variações (#423): 2 Receitas completas + thinking numa resposta. Fica
// ABAIXO de ~21.3k: acima disso o SDK exige streaming numa chamada não-streaming e lança antes de enviar.
const VARIANTS_MAX_TOKENS = 20_000

// Prazo da chamada de Geração (chamada + reparo; o SDK não tenta de novo depois do abort). Limita ESTA
// chamada, abaixo do `maxDuration = 60` das rotas: estourar vira `parse_failed` controlado em vez de a
// Vercel matar a função (504). Na conversa, o stream vem ANTES: `routeStartedAt` desconta o que ele gastou.
const GENERATION_DEADLINE_MS = 50_000
// Fim da chamada contado do início da rota: sobra tempo para persistir e fechar a resposta antes dos 60 s.
const ROUTE_DEADLINE_MS = 55_000

/** Prazo da Geração (chamada + nova tentativa): 50 s, ou o que resta da rota quando ela já gastou tempo. */
function generationDeadline(input: { signal?: AbortSignal; routeStartedAt?: number }) {
  const routeLeft =
    input.routeStartedAt === undefined ? Infinity : ROUTE_DEADLINE_MS - (Date.now() - input.routeStartedAt)
  return structuredDeadline(Math.min(GENERATION_DEADLINE_MS, routeLeft), input.signal)
}

/** Soma o uso de duas chamadas (a principal e a nova tentativa): as duas são cobradas. */
function sumUsage(a: TextUsage | undefined, b: TextUsage | undefined): TextUsage | undefined {
  if (!a || !b) return a ?? b
  return { inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens }
}

/**
 * Ajuste efetivo da Geração (e da conversa): o do admin (ADR-0034) ou o default da tarefa. `effort` só
 * vai para quem aceita (`acceptsEffort`): uma linha legada com outro modelo (ex.: Haiku 4.5, que dá 400
 * com `effort`) segue no default dele, mesmo quando a rota passa o ajuste default da tarefa.
 */
function generationSettings(input: { model: string; settings?: ModelSettings }): ModelSettings {
  return withoutUnsupportedEffort(input.model, input.settings ?? defaultSettings('generation', input.model))
}

/** `effort` só vai para quem aceita (`acceptsEffort`); nos outros modelos, o default deles. */
function withoutUnsupportedEffort(model: string, settings: ModelSettings): ModelSettings {
  return acceptsEffort(model) ? settings : { ...settings, effort: null }
}

/**
 * `thinking` no tipo do SDK. O SDK pinado (0.104) ainda não tipa `between_tools` (nível mais baixo do
 * Sonnet 5.5); a API aceita, e o SDK repassa o objeto como veio.
 */
function sdkThinking(settings: ModelSettings): { thinking?: Anthropic.ThinkingConfigParam } {
  const { thinking } = tuningParams(settings)
  return thinking ? { thinking: thinking as Anthropic.ThinkingConfigParam } : {}
}

/** `thinking` + `output_config` (formato + esforço) de uma chamada structured com o ajuste dado. */
function structuredTuning<F>(format: F, settings: ModelSettings) {
  const { effort } = tuningParams(settings)
  return {
    ...sdkThinking(settings),
    output_config: { format, ...(effort ? { effort } : {}) },
  }
}

/** `thinking` + `output_config.effort` de uma chamada de texto livre (stream da conversa). */
function streamTuning(settings: ModelSettings) {
  const { effort } = tuningParams(settings)
  return { ...sdkThinking(settings), ...(effort ? { output_config: { effort } } : {}) }
}

/**
 * Loga o erro engolido por um método do seam (que devolve `parse_failed` ao chamador). Abort do
 * cliente não é falha — não loga. Resumo compacto, não o erro cru: o SDK não põe a API key no erro,
 * mas o objeto cru arrasta headers da resposta e, em erro de parse, o `JSON.parse` do V8 cita um
 * trecho da saída do modelo (que pode ecoar conteúdo do Usuário). Por isso: aspas removidas da
 * mensagem e teto de tamanho.
 */
function logSeamError(method: string, err: unknown, signal?: AbortSignal): void {
  if (signal?.aborted) return
  const e = (err ?? {}) as {
    name?: string
    status?: number
    type?: string | null
    requestID?: string | null
    message?: string
  }
  const message = String(e.message ?? err)
    .replace(/"[^"]*"/g, '"…"')
    .slice(0, 300)
  // nosemgrep: javascript.lang.security.audit.unsafe-formatstring.unsafe-formatstring -- `method` é constante de código
  console.error(`[claude/${method}] falha na chamada (→ parse_failed):`, {
    name: e.name,
    status: e.status,
    type: e.type,
    requestID: e.requestID,
    message,
  })
}

/**
 * Loga um `parse_failed` que NÃO veio de exceção (saída nula após o reparo, cardinalidade errada).
 * Só metadados da resposta — nunca conteúdo.
 */
function logSeamParseFailed(
  method: string,
  reason: string,
  message: { id?: string; stop_reason?: string | null },
): void {
  // nosemgrep: javascript.lang.security.audit.unsafe-formatstring.unsafe-formatstring -- `method` é constante de código
  console.error(`[claude/${method}] parse_failed (${reason}):`, {
    id: message.id,
    stopReason: message.stop_reason,
  })
}

/**
 * Sem chave da Anthropic no ambiente (ADR-0055): lançado ANTES de construir o SDK, então nada foi enviado nem
 * cobrado e a reserva de cota volta. É erro de deploy, não do usuário; o log (`logSeamError`, ou a linha da
 * conversa) mostra este nome.
 */
export class AnthropicKeyMissingError extends Error {
  constructor() {
    super('ANTHROPIC_API_KEY não definido (geração por IA não configurada).')
    this.name = 'AnthropicKeyMissingError'
  }
}

/**
 * O que o `fetch` instrumentado viu nas tentativas de UMA chamada do SDK (que tenta de novo sozinho, até 3
 * vezes: `maxRetries` 2). `maybeBilled` liga quando alguma tentativa pode ter chegado ao modelo: rejeitou fora
 * da fase de conexão (ECONNRESET, "other side closed", "terminated", o timeout ou o abort do SDK) ou recebeu
 * resposta 2xx. Sem isso, a 1ª tentativa resetada no meio (talvez cobrada) seguida de um 529 na 3ª pareceria
 * "não cobrada". `lastRejection` é a última rejeição do `fetch`: o `APIConnectionTimeoutError` do SDK nasce sem
 * `cause`, e a falha dele é essa.
 */
export type ProviderAttempts = { maybeBilled: boolean; lastRejection: unknown }

function newProviderAttempts(): ProviderAttempts {
  return { maybeBilled: false, lastRejection: undefined }
}

/**
 * Cliente da Anthropic para UMA chamada paga de geração, com o `fetch` instrumentado que alimenta `attempts`.
 * Lazy: lê a chave do ambiente só aqui, NUNCA em teste de integração (que injeta o `FakeClaudeClient`). Sem
 * chave ⇒ `AnthropicKeyMissingError` antes de qualquer rede.
 */
function anthropicForPaidCall(attempts: ProviderAttempts): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY?.trim() && !process.env.ANTHROPIC_AUTH_TOKEN?.trim()) {
    throw new AnthropicKeyMissingError()
  }
  const trackedFetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    try {
      const res = await globalThis.fetch(input, init)
      if (res.ok) attempts.maybeBilled = true
      return res
    } catch (err) {
      attempts.lastRejection = err
      if (!isConnectPhaseFailure(err)) attempts.maybeBilled = true
      throw err
    }
  }
  return new Anthropic({ fetch: trackedFetch })
}

/**
 * O erro prova que a chamada NÃO foi cobrada (ADR-0055, regra estrita)? Nunca quando `attempts.maybeBilled`
 * (alguma tentativa do SDK pode ter chegado ao modelo). Fora isso, só três casos:
 *  1. `AnthropicKeyMissingError`: nada saiu;
 *  2. o provedor respondeu um erro HTTP (`APIError` com `status` numérico: 4xx/5xx/529, já depois das novas
 *     tentativas do SDK);
 *  3. `APIConnectionError` (inclusive o de timeout) cuja falha é da fase de CONEXÃO (`isConnectPhaseFailure`
 *     na `cause`, ou na última rejeição do `fetch` quando o SDK não pôs `cause`): DNS, recusa, rota, prazo de
 *     conectar, certificado. O SDK embrulha QUALQUER falha do `fetch` nessa classe, inclusive ECONNRESET e
 *     "terminated" com o corpo já enviado; essas ficam cobradas.
 * Também fica cobrado: abort do cliente ou do prazo de 50 s (`APIUserAbortError`, `status` undefined), erro de
 * parse/zod dentro do `messages.parse` (a resposta veio), saída truncada e o erro SSE no meio de um stream
 * (`APIError` com `status` undefined). Quem chama ainda exige que nenhuma chamada anterior do mesmo método tenha
 * voltado (o reparo pressupõe uma 1ª chamada paga).
 */
export function isUnpaidProviderError(err: unknown, attempts?: ProviderAttempts): boolean {
  if (err instanceof AnthropicKeyMissingError) return true
  if (attempts?.maybeBilled) return false
  if (err instanceof Anthropic.APIConnectionError) {
    return isConnectPhaseFailure(err.cause ?? attempts?.lastRejection)
  }
  return err instanceof Anthropic.APIError && typeof err.status === 'number'
}

/**
 * O stream da conversa falhou ANTES de qualquer evento, com um erro que prova que a chamada não foi cobrada
 * (`isUnpaidProviderError`). Lançado por `streamConversation` no lugar do erro do SDK (que vai em `cause`):
 * é o ÚNICO caso em que a rota da conversa devolve a reserva de cota (ADR-0055). Depois do 1º evento (o
 * thinking é pago antes de qualquer texto), todo erro sobe como veio e a reserva fica cobrada.
 */
export class ClaudeProviderUnavailableError extends Error {
  constructor(options?: { cause?: unknown }) {
    super('provedor do Claude indisponível antes do stream', options)
    this.name = 'ClaudeProviderUnavailableError'
  }
}

/**
 * Loga quantos valores da saída não casaram o vocabulário e caíram no fallback (campo null, restrição
 * descartada, `kind` inferido, parte da quantidade perdida), e em quais campos. A geração segue.
 * NUNCA o valor: ele é conteúdo de receita gerado pela IA (e pode ecoar texto do Usuário via prompt),
 * e a Política de Privacidade (item 3.7) diz que as nossas linhas não trazem conteúdo de receita.
 * Só o campo e o tamanho.
 */
export function logDescartes(method: string, descartes: readonly CampoDescartado[]): void {
  if (descartes.length === 0) return
  // nosemgrep: javascript.lang.security.audit.unsafe-formatstring.unsafe-formatstring -- `method` é constante de código
  console.warn(`[claude/${method}] valores fora do vocabulário caíram no fallback:`, {
    total: descartes.length,
    descartes: descartes.slice(0, 20).map((d) => ({ campo: d.campo, tamanho: d.valor.length })),
  })
}

/**
 * Implementação real. `echo` segue puro (sem rede). `generateRecipe` usa structured
 * outputs (`messages.parse` + `zodOutputFormat(RecipeGenSchema)`).
 */
export class RealClaudeClient implements ClaudeClient {
  async echo(text: string): Promise<string> {
    return text
  }

  async generateRecipe(input: GenerationInput): Promise<GenerationOutput> {
    // Valores fora do vocabulário que o parse normalizou para o fallback (log, não falha).
    const descartes: CampoDescartado[] = []
    // ADR-0055: quantas chamadas `messages.parse` já VOLTARAM (pagas). Com alguma, um erro depois não prova
    // que nada foi cobrado (o reparo vem depois de uma 1ª resposta), então o `parse_failed` vai sem `cause`.
    let returned = 0
    // ADR-0055: o que as tentativas do SDK viram no `fetch` (alguma pode ter chegado ao modelo?).
    const attempts = newProviderAttempts()

    try {
      // Lazy: lê ANTHROPIC_API_KEY do ambiente só na chamada — NUNCA em teste (o teste injeta
      // FakeClaudeClient via setClaudeClient). Sem chave ⇒ lança aqui, DENTRO do `try` (devolve a reserva).
      const client = anthropicForPaidCall(attempts)
      // #318: schema constrito ao conjunto ATIVO de cozinhas (data-driven, ADR-0025). Vazio ⇒
      // z.string() (sem constraint). Mesmo schema p/ a chamada inicial E o reparo abaixo.
      const schema = buildRecipeGenSchema(input.cozinhaSlugs ?? [], (d) => descartes.push(d))
      const params = {
        model: input.model,
        max_tokens: MAX_TOKENS,
        system: input.systemPrompt,
        messages: [{ role: 'user' as const, content: input.userPrompt }],
        // Esforço/thinking do admin (ADR-0034). SEM prefill, SEM temperature custom: os modelos 4.7+
        // os rejeitam (landmine §11). Thinking `default` ⇒ o parâmetro não vai e cada modelo roda no
        // seu default (Opus/Sonnet 5.6: adaptive, sempre ligado).
        ...structuredTuning(zodOutputFormat(schema), generationSettings(input)),
      }

      // O `signal` (opcional) propaga o abort do cliente HTTP ao SDK: se a requisição
      // já foi abortada, a chamada estoura e cai no catch (parse_failed) sem queimar quota.
      // Um prazo só p/ chamada + reparo (`generationDeadline`).
      const { signal, canRetry } = generationDeadline(input)
      let message = await parseStructured(client, params, { signal })
      returned++

      // Branch por stop_reason (NÃO stop_details — esse é só metadado de categoria).
      if (message.stop_reason === 'refusal') return { kind: 'refusal' }
      // Uma resposta de saída estruturada TRUNCADA lança dentro de messages.parse e é
      // pega no catch como parse_failed; este branch só trata o sinal max_tokens
      // SEM truncamento do structured output.
      if (message.stop_reason === 'max_tokens') return { kind: 'max_tokens' }

      // Repair mínimo: se o parser não produziu saída (inclusive `schema_enforcement_failed` da 5.6,
      // ver `parseStructured`), re-chama UMA vez com a mesma entrada. Ainda null → parse_failed.
      let usage = mapTextUsage(message.usage)
      if (message.parsed_output === null && canRetry()) {
        descartes.length = 0 // só os da tentativa que vale
        message = await parseStructured(client, params, { signal })
        returned++
        usage = sumUsage(usage, mapTextUsage(message.usage))
        if (message.stop_reason === 'refusal') return { kind: 'refusal' }
        if (message.stop_reason === 'max_tokens') return { kind: 'max_tokens' }
      }
      if (message.parsed_output === null) {
        logSeamParseFailed('generateRecipe', 'sem saída', message)
        return { kind: 'parse_failed' }
      }

      const parsed = message.parsed_output
      logDescartes('generateRecipe', descartes)
      // `receita` já é null para impossible (regra de app no schema flat); sem ternário.
      return {
        kind: 'object',
        recipe: parsed.receita,
        advisory: parsed.advisory,
        modelKind: parsed.kind,
        // #463: telemetria de custo da chamada (input/output tokens). A borda a passa ao persist, que
        // deriva o `cost_usd` snapshot. Só o branch 'object' persiste linha de generation ⇒ só ele carrega.
        usage,
      }
    } catch (err) {
      // Qualquer erro de rede/SDK/validação → parse_failed. Nunca vaza stack pro cliente;
      // nunca vira Receita parcial. Loga no servidor: sem isso a causa (crédito, chave,
      // modelo recusado) fica invisível em produção.
      logSeamError('generateRecipe', err, input.signal)
      logDescartes('generateRecipe', descartes)
      // ADR-0055: só o erro que prova "não cobrado" (e nenhuma chamada paga antes) devolve a reserva de cota.
      return returned === 0 && isUnpaidProviderError(err, attempts)
        ? { kind: 'parse_failed', cause: 'provider' }
        : { kind: 'parse_failed' }
    }
  }

  async generateRecipeVariants(input: GenerationInput): Promise<GenerationOutput[]> {
    // Espelha `generateRecipe` (messages.parse + zodOutputFormat + reparo de UMA tentativa), mas no
    // schema-LISTA (`buildRecipeGenListSchema`) e com o teto 2×. Caminho paralelo — não toca o single.
    const descartes: CampoDescartado[] = []
    // ADR-0055: mesma regra do single — erro depois de uma chamada que voltou não devolve a reserva.
    let returned = 0
    const attempts = newProviderAttempts()

    try {
      const client = anthropicForPaidCall(attempts)
      const schema = buildRecipeGenListSchema(input.cozinhaSlugs ?? [], (d) => descartes.push(d))
      const params = {
        model: input.model,
        max_tokens: VARIANTS_MAX_TOKENS,
        system: input.systemPrompt,
        messages: [{ role: 'user' as const, content: input.userPrompt }],
        ...structuredTuning(zodOutputFormat(schema), generationSettings(input)),
        // SEM temperature/top_p/seed: os modelos 4.7+ os rejeitam (400). A variedade vem do PROMPT
        // (o fragmento de eixo `variacaoDivergente` já embutido no systemPrompt).
      }

      const { signal, canRetry } = generationDeadline(input)
      let message = await parseStructured(client, params, { signal })
      returned++
      if (message.stop_reason === 'refusal') return [{ kind: 'refusal' }]
      // Saída structured TRUNCADA lança dentro de messages.parse (→ catch, parse_failed do lote); este
      // branch só trata o sinal max_tokens SEM truncamento do structured.
      if (message.stop_reason === 'max_tokens') return [{ kind: 'max_tokens' }]

      let batchUsage = mapTextUsage(message.usage)
      if (message.parsed_output === null && canRetry()) {
        descartes.length = 0 // só os da tentativa que vale
        message = await parseStructured(client, params, { signal })
        returned++
        batchUsage = sumUsage(batchUsage, mapTextUsage(message.usage))
        if (message.stop_reason === 'refusal') return [{ kind: 'refusal' }]
        if (message.stop_reason === 'max_tokens') return [{ kind: 'max_tokens' }]
      }
      if (message.parsed_output === null) {
        logSeamParseFailed('generateRecipeVariants', 'sem saída', message)
        return [{ kind: 'parse_failed' }]
      }

      const variacoes = message.parsed_output.variacoes
      logDescartes('generateRecipeVariants', descartes)
      // EXATO-2: o schema-array é PLANO (sem bound — evita `$defs`, ver recipe-gen-schema.ts); a
      // cardinalidade é exigida AQUI. ≠2 ⇒ parse_failed do LOTE (erro de geração; NÃO degrada — ADR-0029).
      if (variacoes.length !== 2) {
        logSeamParseFailed('generateRecipeVariants', `cardinalidade ${variacoes.length} ≠ 2`, message)
        return [{ kind: 'parse_failed' }]
      }

      // #463: o `batchUsage` cobre o LOTE INTEIRO (uma chamada structured produz as 2 receitas).
      // Anexamos a telemetria SÓ à 1ª variação — anexar às 2 dobraria o custo na soma do ledger. A 2ª
      // fica sem `usage` ⇒ custo NULL honesto (a linha existe, o custo do lote não é contado 2×).
      return variacoes.map((v, i) => ({
        kind: 'object' as const,
        recipe: v.receita,
        advisory: v.advisory,
        modelKind: v.kind,
        variacao: v.variacao,
        usage: i === 0 ? batchUsage : undefined,
      }))
    } catch (err) {
      // Truncamento no meio da 2ª receita OU qualquer erro de rede/SDK/validação → parse_failed do lote.
      logSeamError('generateRecipeVariants', err, input.signal)
      logDescartes('generateRecipeVariants', descartes)
      return returned === 0 && isUnpaidProviderError(err, attempts)
        ? [{ kind: 'parse_failed', cause: 'provider' }]
        : [{ kind: 'parse_failed' }]
    }
  }

  async extractIngredients(input: GenerationInput): Promise<ExtractionOutput> {
    // #463: a Extração NÃO gera linha em `generation` (só organiza uma lista de ingredientes, ADR-0009),
    // então não há onde carimbar `cost_usd` — o ledger de texto cobre as gerações de Receita. O custo
    // da Extração (modelo da sua tarefa, ADR-0034) fica fora do ledger de propósito (não distorce o
    // custo da Geração). O `message.usage` aqui é descartado conscientemente (não por esquecimento).
    // Espelha generateRecipe (mesma disciplina ADR-0009: messages.parse + zodOutputFormat +
    // reparo de UMA tentativa), mas no IngredientExtractionSchema e com o teto de tokens da
    // Extração. Lazy: lê ANTHROPIC_API_KEY só na chamada — NUNCA em teste (o teste injeta o
    // FakeClaudeClient). QUALQUER throw/null após o reparo → parse_failed (nunca vaza stack
    // nem item parcial). NÃO ramifica por stop_reason em refusal/max_tokens: para a Extração,
    // qualquer não-sucesso é simplesmente parse_failed (a rota mapeia para 502).
    const client = new Anthropic()
    const extractionSettings = input.settings ?? defaultSettings('extraction', input.model)

    try {
      const params = {
        model: input.model,
        // Ajuste do admin (ADR-0034); sem ele, o default da tarefa (`defaultSettings`). Com thinking
        // possivelmente ligado, o teto ganha folga (os tokens de raciocínio contam no max_tokens).
        max_tokens: maxTokensFor(EXTRACTION_MAX_TOKENS, extractionSettings),
        system: input.systemPrompt,
        messages: [{ role: 'user' as const, content: input.userPrompt }],
        ...structuredTuning(zodOutputFormat(IngredientExtractionSchema), extractionSettings),
      }

      // Mesmo prazo da Geração: com o modelo/thinking do admin a chamada pode demorar, e a rota tem
      // `maxDuration = 60` — melhor `parse_failed` limpo que a função morta no meio.
      const { signal, canRetry } = generationDeadline(input)
      let message = await parseStructured(client, params, { signal })

      // Reparo mínimo: se o parser não produziu saída, re-chama UMA vez. Ainda null →
      // parse_failed.
      if (message.parsed_output === null && canRetry()) {
        message = await parseStructured(client, params, { signal })
      }
      if (message.parsed_output === null) {
        logSeamParseFailed('extractIngredients', 'sem saída', message)
        return { kind: 'parse_failed' }
      }

      return { kind: 'ok', items: message.parsed_output.items }
    } catch (err) {
      logSeamError('extractIngredients', err, input.signal)
      return { kind: 'parse_failed' }
    }
  }

  async suggestMenu(input: GenerationInput): Promise<MenuSuggestionOutput> {
    // Espelha a Extração (messages.parse + zodOutputFormat + reparo de UMA tentativa, prazo de 50s), mas
    // distingue `refusal` (a rota mostra o mesmo erro; o log diz a causa). O `usage` volta pra rota em
    // todo desfecho, que grava tokens e custo na linha do ledger da cota (ADR-0036).
    const client = new Anthropic()
    const settings = withoutUnsupportedEffort(input.model, input.settings ?? defaultSettings('menu', input.model))

    // Uso SOMADO das chamadas feitas (a principal + o reparo): toda chamada custa, mesmo a que termina em
    // recusa ou parse_failed — o ledger da cota registra o custo de todos os desfechos.
    let usage: TextUsage | undefined

    try {
      const params = {
        model: input.model,
        // Com thinking possivelmente ligado, o teto ganha folga (os tokens de raciocínio contam aqui).
        max_tokens: maxTokensFor(MENU_SUGGESTION_MAX_TOKENS, settings),
        system: input.systemPrompt,
        messages: [{ role: 'user' as const, content: input.userPrompt }],
        ...structuredTuning(zodOutputFormat(MenuSuggestionSchema), settings),
      }

      const { signal, canRetry } = generationDeadline(input)
      let message = await parseStructured(client, params, { signal })
      usage = sumUsage(usage, mapTextUsage(message.usage))
      if (message.stop_reason === 'refusal') {
        logSeamParseFailed('suggestMenu', 'recusa', message)
        return { kind: 'refusal', usage }
      }

      if (message.parsed_output === null && canRetry()) {
        message = await parseStructured(client, params, { signal })
        usage = sumUsage(usage, mapTextUsage(message.usage))
        if (message.stop_reason === 'refusal') {
          logSeamParseFailed('suggestMenu', 'recusa', message)
          return { kind: 'refusal', usage }
        }
      }
      if (message.parsed_output === null) {
        logSeamParseFailed('suggestMenu', 'sem saída', message)
        return { kind: 'parse_failed', usage }
      }

      return { kind: 'ok', suggestion: message.parsed_output, usage }
    } catch (err) {
      logSeamError('suggestMenu', err, input.signal)
      return { kind: 'parse_failed', usage }
    }
  }

  async directImageScene(input: GenerationInput): Promise<ImageSceneDirectorOutput> {
    // Mesma disciplina structured da Sugestão de cardápio, sem o reparo: o diretor roda antes de cada
    // imagem e uma 2ª chamada dobraria a espera; falhou, as regras de reserva decidem o cenário. O prazo
    // vem no `signal` do chamador (8s). O `usage` volta pro log do chamador (fora do ledger, ADR-0044).
    let usage: TextUsage | undefined
    try {
      const client = new Anthropic()
      const settings = withoutUnsupportedEffort(input.model, input.settings ?? defaultSettings('imageScene', input.model))
      const message = await parseStructured(
        client,
        {
          model: input.model,
          max_tokens: maxTokensFor(IMAGE_SCENE_DIRECTOR_MAX_TOKENS, settings),
          system: input.systemPrompt,
          messages: [{ role: 'user' as const, content: input.userPrompt }],
          ...structuredTuning(zodOutputFormat(ImageSceneDirectorSchema), settings),
        },
        { signal: input.signal },
      )
      usage = mapTextUsage(message.usage)
      if (message.stop_reason === 'refusal' || message.parsed_output === null) {
        logSeamParseFailed('directImageScene', message.stop_reason === 'refusal' ? 'recusa' : 'saída nula', message)
        return { kind: 'failed', usage }
      }
      return { kind: 'ok', scene: message.parsed_output, usage }
    } catch (err) {
      logSeamError('directImageScene', err, input.signal)
      return { kind: 'failed', usage }
    }
  }

  async *streamConversation(input: ConversationStreamInput): AsyncIterable<string> {
    // #463: o STREAM da conversa rende só TEXTO (sem canal de retorno de usage nesta interface). O custo
    // desse turno de chat NÃO tem linha própria em `generation` — a linha da conversa nasce da DESTILAÇÃO
    // (2ª chamada, `generateRecipe` verbatim em stream/route.ts), que JÁ carimba o `cost_usd` da destilação.
    // Medir o texto do stream exigiria uma coluna/tabela nova (fora do escopo do ledger da geração). Gap
    // conhecido e consciente (não esquecimento).
    // Lazy: lê ANTHROPIC_API_KEY do ambiente só na chamada — NUNCA em teste. Sem chave, nada saiu: sobe como
    // `ClaudeProviderUnavailableError` (ADR-0055) e a rota devolve a reserva do turno.
    const attempts = newProviderAttempts()
    let client: Anthropic
    try {
      client = anthropicForPaidCall(attempts)
    } catch (err) {
      throw new ClaudeProviderUnavailableError({ cause: err })
    }

    const stream = client.messages.stream(
      {
        model: input.model,
        max_tokens: MAX_TOKENS,
        system: input.systemPrompt,
        messages: input.transcript.map((m) => ({ role: m.role, content: m.content })),
        // Thinking/esforço do admin (ADR-0034, tarefa Geração); só rendemos TEXTO (thinking_delta é
        // ignorado abaixo).
        ...streamTuning(generationSettings(input)),
      },
      // `signal` (opcional): em disconnect do cliente HTTP, o abort cancela o stream do SDK.
      { signal: input.signal },
    )

    // Rende SÓ os deltas de TEXTO (content_block_delta / text_delta). A conclusão do
    // iterável é o sinal terminal — sem sentinela.
    // ADR-0055: um erro ANTES do 1º evento do SDK que prova "não cobrado" (HTTP de erro, falha na fase de
    // conexão, nenhuma tentativa do SDK que possa ter chegado ao modelo) sobe como
    // `ClaudeProviderUnavailableError` — a rota devolve a reserva de cota só nesse caso. Depois do 1º evento
    // (mesmo só thinking, que já é pago), o erro sobe como veio.
    let sawEvent = false
    try {
      for await (const event of stream) {
        sawEvent = true
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          yield event.delta.text
        }
      }
    } catch (err) {
      if (!sawEvent && !input.signal?.aborted && isUnpaidProviderError(err, attempts)) {
        throw new ClaudeProviderUnavailableError({ cause: err })
      }
      throw err
    }
  }
}

/**
 * Dublê determinístico para testes. `echo` ecoa (ou aplica `reply`); `generateRecipe`
 * devolve o `GenerationOutput` enlatado no construtor — cada teste injeta UMA classe.
 */
export class FakeClaudeClient implements ClaudeClient {
  // `cannedTokens` é o TERCEIRO arg OPCIONAL (após reply, canned) — NUNCA reordenar: o 3º
  // arg é OPCIONAL e vem DEPOIS de (reply, canned) para que os call sites de 2 args
  // existentes continuem compilando. Os tokens são rendidos por `streamConversation`; a
  // destilação que segue usa `canned` via `generateRecipe`.
  // `cannedExtraction` (#112) é o QUARTO arg OPCIONAL — vem DEPOIS dos três para que TODOS os
  // call sites existentes (`new FakeClaudeClient(reply, canned, cannedTokens)`) compilem sem
  // mudança. `extractIngredients` o devolve, ou estoura se ausente.
  // `cannedVariants` (#423) é o QUINTO arg OPCIONAL — vem DEPOIS dos quatro para que TODOS os call
  // sites existentes compilem sem mudança. `generateRecipeVariants` o devolve (ignora axes/cozinhaSlugs,
  // como os demais), ou estoura se ausente.
  // `cannedMenu` (ADR-0036) é o SEXTO arg OPCIONAL, pela mesma razão. `suggestMenu` o devolve, ou estoura.
  // `cannedScene` (ADR-0044) é o SÉTIMO arg OPCIONAL, pela mesma razão. `directImageScene` o devolve; sem
  // ele devolve `failed` (NÃO estoura: a imagem nunca depende do diretor, e as rotas de imagem que não
  // configuram o diretor caem nas regras, como em produção quando ele falha).
  /** Última entrada recebida por `directImageScene` (asserções: prompt, modelo, ajuste). */
  lastSceneInput: GenerationInput | null = null
  /** Quantas vezes `directImageScene` foi chamado (provar que o diretor rodou ou não). */
  sceneCalls = 0
  /**
   * ADR-0055: quantas chamadas PAGAS chegaram ao seam — `generateRecipe`, `generateRecipeVariants` e
   * `streamConversation` (conta ao abrir o stream). Os testes de concorrência provam com elas que os pedidos
   * acima do teto param na reserva, ANTES do provedor.
   */
  generateCalls = 0
  variantsCalls = 0
  streamCalls = 0
  /**
   * ADR-0055: erro que `streamConversation` lança ANTES do 1º token (simula o provedor fora do ar, com
   * `ClaudeProviderUnavailableError`, ou uma falha cobrada, com qualquer outro erro). Ausente ⇒ rende os tokens.
   */
  streamError?: unknown

  constructor(
    private readonly reply: (text: string) => string = (text) => text,
    private readonly canned?: GenerationOutput,
    private readonly cannedTokens?: string[],
    private readonly cannedExtraction?: ExtractionOutput,
    private readonly cannedVariants?: GenerationOutput[],
    private readonly cannedMenu?: MenuSuggestionOutput,
    private readonly cannedScene?: ImageSceneDirectorOutput,
  ) {}

  async echo(text: string): Promise<string> {
    return this.reply(text)
  }

  async generateRecipe(): Promise<GenerationOutput> {
    this.generateCalls++
    if (!this.canned) {
      throw new Error('FakeClaudeClient: nenhum GenerationOutput enlatado (passe-o no construtor).')
    }
    return this.canned
  }

  async generateRecipeVariants(): Promise<GenerationOutput[]> {
    this.variantsCalls++
    if (!this.cannedVariants) {
      throw new Error(
        'FakeClaudeClient: nenhum lote de variações enlatado (passe-o como 5º arg do construtor).',
      )
    }
    return this.cannedVariants
  }

  async extractIngredients(): Promise<ExtractionOutput> {
    if (!this.cannedExtraction) {
      throw new Error(
        'FakeClaudeClient: nenhum ExtractionOutput enlatado (passe-o como 4º arg do construtor).',
      )
    }
    return this.cannedExtraction
  }

  async suggestMenu(): Promise<MenuSuggestionOutput> {
    if (!this.cannedMenu) {
      throw new Error('FakeClaudeClient: nenhuma sugestão de cardápio enlatada (passe-a como 6º arg do construtor).')
    }
    return this.cannedMenu
  }

  async directImageScene(input: GenerationInput): Promise<ImageSceneDirectorOutput> {
    this.sceneCalls++
    this.lastSceneInput = input
    return this.cannedScene ?? { kind: 'failed' }
  }

  async *streamConversation(input?: ConversationStreamInput): AsyncIterable<string> {
    // Rende cada token enlatado e RETORNA (conclusão = terminal, sem sentinela). Entre
    // os yields, checa o `signal?.aborted` para ser abortável (o teste de disconnect aborta
    // após o 1º token e espera que o loop pare aqui, pulando a destilação).
    this.streamCalls++
    if (this.streamError !== undefined) throw this.streamError
    for (const token of this.cannedTokens ?? []) {
      if (input?.signal?.aborted) return
      yield token
    }
  }
}
