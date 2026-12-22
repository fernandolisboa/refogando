import type Anthropic from '@anthropic-ai/sdk'

const SCHEMA_ENFORCEMENT_FAILED = 'schema_enforcement_failed'

/**
 * `messages.parse` ciente do `stop_reason: 'schema_enforcement_failed'` (ADR-0065). Na 5.6, quando a saída nunca
 * casa com o schema, a Anthropic responde 200 com esse motivo, cobra, e o SDK não trata: o JSON pode vir cortado
 * (o parse lança e o `stop_reason` se perde), vazio, ou até casar por acaso. A resposta tem de ser DESCARTADA, e
 * repetir o mesmo pedido pode dar certo. Aqui ela vira `parsed_output: null`, que é a entrada do reparo dos
 * chamadores (uma nova tentativa; sem saída de novo ⇒ falha). O Cenário não repete: cai nas regras.
 *
 * Qualquer outro parse que falha lança como antes, SEM nova chamada: JSON cortado por `max_tokens` ou valor fora
 * do zod não melhora repetindo, e cada tentativa é paga.
 */
export async function parseStructured<Params extends Anthropic.MessageCreateParamsNonStreaming>(
  client: Anthropic,
  params: Params,
  options?: Anthropic.RequestOptions,
) {
  let parseError: unknown
  const format = params.output_config?.format as { parse?: (content: string) => unknown } | undefined
  const parse = format?.parse
  // Segura o erro do parse até saber o `stop_reason` (o SDK parseia DENTRO da chamada).
  const deferred = parse && {
    ...format,
    parse: (content: string) => {
      try {
        return parse(content)
      } catch (err) {
        parseError ??= err
        return null
      }
    },
  }
  const request = deferred ? { ...params, output_config: { ...params.output_config, format: deferred } } : params
  const message = await client.messages.parse(request as Params, options)
  // Fora dos tipos do SDK pinado (0.104).
  if ((message.stop_reason as string | null) === SCHEMA_ENFORCEMENT_FAILED) return { ...message, parsed_output: null }
  if (parseError !== undefined) throw parseError
  return message
}

// Uma nova tentativa que começa com menos que isto quase sempre morre no prazo, e é paga do mesmo jeito.
const MIN_RETRY_MS = 15_000

/**
 * Prazo ÚNICO de uma chamada structured + a nova tentativa dela. `signal` aborta no abort do cliente HTTP ou no
 * prazo; `canRetry` diz se ainda sobra tempo para repetir.
 */
export function structuredDeadline(ms: number, clientSignal?: AbortSignal) {
  const budget = Math.max(0, ms)
  const endsAt = Date.now() + budget
  const deadline = AbortSignal.timeout(budget)
  return {
    signal: clientSignal ? AbortSignal.any([clientSignal, deadline]) : deadline,
    canRetry: () => endsAt - Date.now() >= MIN_RETRY_MS,
  }
}
