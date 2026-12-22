import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { parseStructured } from '@/server/claude/structured'
import { RealClaudeClient } from '@/server/claude/client'
import { RealTranslator, UnusableTranslationError } from '@/server/translation/translator'

/**
 * `stop_reason: 'schema_enforcement_failed'` da 5.6 (ADR-0065), com o SDK REAL e o `fetch` global dublado: é o
 * parse interno do SDK que perderia o motivo da parada.
 */
const text = (t: string) => [{ type: 'text', text: t }]
const reply = (stop_reason: string, content: unknown[]) =>
  new Response(
    JSON.stringify({
      id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason, content,
      usage: { input_tokens: 10, output_tokens: 5 },
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  )

const fetchMock = vi.fn<(url: unknown, init?: RequestInit) => Promise<Response>>()

beforeEach(() => {
  vi.stubEnv('ANTHROPIC_API_KEY', 'sk-ant-teste')
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  fetchMock.mockReset()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('parseStructured', () => {
  const call = () =>
    parseStructured(new Anthropic(), {
      model: 'claude-opus-5-6',
      max_tokens: 100,
      messages: [{ role: 'user', content: 'oi' }],
      output_config: { effort: 'low', format: zodOutputFormat(z.object({ n: z.number() })) },
    })

  it('saída válida: devolve o objeto e manda schema e esforço no pedido', async () => {
    fetchMock.mockResolvedValueOnce(reply('end_turn', text('{"n":1}')))
    expect((await call()).parsed_output).toEqual({ n: 1 })
    const body = JSON.parse(String(fetchMock.mock.lastCall![1]!.body))
    expect(body.output_config.effort).toBe('low')
    expect(body.output_config.format.type).toBe('json_schema')
    expect(body.output_config.format.schema.properties).toHaveProperty('n')
  })

  it('schema_enforcement_failed ⇒ parsed_output null: JSON cortado, vazio ou que casa por acaso', async () => {
    for (const content of [text('{"n":'), [], text('{"n":1}')]) {
      fetchMock.mockResolvedValueOnce(reply('schema_enforcement_failed', content))
      const message = await call()
      expect(message.parsed_output).toBeNull()
      expect(message.stop_reason).toBe('schema_enforcement_failed')
    }
  })

  it('outro parse que falha continua lançando o erro do SDK, sem nova chamada', async () => {
    fetchMock.mockResolvedValueOnce(reply('max_tokens', text('{"n":')))
    await expect(call()).rejects.toThrow(/^Failed to parse structured output/)
    fetchMock.mockResolvedValueOnce(reply('end_turn', text('{"n":"x"}')))
    await expect(call()).rejects.toBeInstanceOf(Anthropic.AnthropicError)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

describe('chamadores tratam schema_enforcement_failed com UMA nova tentativa', () => {
  const input = { model: 'claude-opus-5-6', systemPrompt: 's', userPrompt: 'u' }
  const failed = async () => reply('schema_enforcement_failed', text('{"items":['))

  it('a 2ª tentativa vale quando dá certo', async () => {
    fetchMock.mockImplementationOnce(failed)
    fetchMock.mockResolvedValueOnce(reply('end_turn', text('{"items":[]}')))
    await expect(new RealClaudeClient().extractIngredients(input)).resolves.toEqual({ kind: 'ok', items: [] })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('duas falhas ⇒ parse_failed cobrado (sem `cause: provider`), nunca uma receita parcial', async () => {
    fetchMock.mockImplementation(failed)
    await expect(new RealClaudeClient().generateRecipe(input)).resolves.toEqual({ kind: 'parse_failed' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('tradução: duas falhas ⇒ falha DA LINHA (circuit-breaker), não de infraestrutura', async () => {
    fetchMock.mockImplementation(failed)
    const translator = new RealTranslator(async () => ({
      model: 'claude-sonnet-5-6',
      settings: { effort: 'low', thinking: 'default' },
    }))
    await expect(
      translator.translate({ sourceLocale: 'pt-BR', targetLocale: 'en-US', fields: { titulo: 'Bolo' } }),
    ).rejects.toBeInstanceOf(UnusableTranslationError)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  const receita = { titulo: 'Bolo' }
  const ok = () => reply('end_turn', text(JSON.stringify({ kind: 'impossible', receita: null, advisory: null })))

  it('custo: o uso da tentativa descartada soma com o da que valeu (as duas são cobradas)', async () => {
    fetchMock.mockImplementationOnce(failed)
    fetchMock.mockResolvedValueOnce(ok())
    await expect(new RealClaudeClient().generateRecipe(input)).resolves.toMatchObject({
      kind: 'object',
      usage: { inputTokens: 20, outputTokens: 10 },
    })
  })

  it('sem tempo na rota (conversa: o stream já gastou os 60 s) não paga nova tentativa', async () => {
    fetchMock.mockImplementation(failed)
    const routeStartedAt = Date.now() - 45_000 // restam 10 s dos 55
    await expect(new RealClaudeClient().generateRecipe({ ...input, routeStartedAt })).resolves.toEqual({ kind: 'parse_failed' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('tradução: erro HTTP na nova tentativa segue infraestrutura; prazo estourado é falha da linha', async () => {
    const translate = () =>
      new RealTranslator(async () => ({ model: 'claude-sonnet-5-6', settings: { effort: 'low', thinking: 'default' } })).translate({
        sourceLocale: 'pt-BR', targetLocale: 'en-US', fields: receita,
      })
    fetchMock.mockImplementationOnce(failed)
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 401 }))
    await expect(translate()).rejects.toBeInstanceOf(Anthropic.APIError)

    const deadline = new AbortController()
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
    fetchMock.mockImplementationOnce(failed)
    fetchMock.mockImplementationOnce(async () => {
      deadline.abort()
      throw new DOMException('aborted', 'AbortError')
    })
    await expect(translate()).rejects.toBeInstanceOf(UnusableTranslationError)
  })
})
