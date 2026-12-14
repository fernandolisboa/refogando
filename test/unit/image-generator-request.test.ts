import { afterEach, describe, expect, it, vi } from 'vitest'
import { RealGeminiImageGenerator } from '@/server/images/image-generator'

/**
 * O pedido e a leitura da resposta do `RealGeminiImageGenerator` (ADR-0063), com o `fetch` dublado: o modelo vai
 * na URL, o corpo pede TEXT+IMAGE em 1K e nunca leva parâmetro de amostragem (o Nano Banana 3 responde 400 a eles), e
 * uma "imagem de rascunho" do raciocínio (`thought: true`) nunca vira a imagem da receita.
 */

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const b64 = (bytes: number[]) => Buffer.from(bytes).toString('base64')

function stubFetch(body: unknown) {
  vi.stubEnv('GEMINI_API_KEY', 'gemini-teste')
  const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => Response.json(body))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

describe('RealGeminiImageGenerator — pedido e resposta', () => {
  it('Nano Banana 3: modelo na URL, TEXT+IMAGE em 1K, sem temperature/topP/topK/seed', async () => {
    const fetch = stubFetch({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: b64([9]) } }] } }] })
    const out = await new RealGeminiImageGenerator().generateDishImage({ prompt: 'moqueca', model: 'gemini-nano-banana-3' })

    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent')
    const sent = JSON.parse(String(init?.body))
    expect(sent.generationConfig).toEqual({ responseModalities: ['TEXT', 'IMAGE'], imageConfig: { imageSize: '1K' } })
    expect(sent.contents[0].parts[0]).toEqual({ text: 'moqueca' })
    expect(out.model).toBe('gemini-nano-banana-3')
    expect([...out.data]).toEqual([9])
  })

  it('pula a imagem de rascunho (thought: true) e devolve a imagem final', async () => {
    stubFetch({
      candidates: [
        {
          content: {
            parts: [
              { thought: true, inlineData: { mimeType: 'image/png', data: b64([1]) } },
              { text: 'pronto' },
              { inlineData: { mimeType: 'image/jpeg', data: b64([2, 3]) } },
            ],
          },
        },
      ],
      usageMetadata: { promptTokenCount: 30, candidatesTokenCount: 1120, thoughtsTokenCount: 200, totalTokenCount: 1350 },
    })
    const out = await new RealGeminiImageGenerator().generateDishImage({ prompt: 'x', model: 'gemini-nano-banana-3' })
    expect([...out.data]).toEqual([2, 3])
    expect(out.contentType).toBe('image/jpeg')
    expect(out.usageMetadata).toEqual({ promptTokens: 30, outputTokens: 1120, thinkingTokens: 200, totalTokens: 1350 })
  })

  it('só rascunho, nenhuma imagem final ⇒ erro (sem bytes)', async () => {
    stubFetch({ candidates: [{ content: { parts: [{ thought: true, inlineData: { mimeType: 'image/png', data: b64([1]) } }] } }] })
    await expect(new RealGeminiImageGenerator().generateDishImage({ prompt: 'x' })).rejects.toThrow(/sem bytes/)
  })

  it('ADR-0064: thinking e tamanho escolhidos vão no pedido (nível em maiúsculas, sem rascunhos)', async () => {
    const fetch = stubFetch({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: b64([5]) } }] } }] })
    await new RealGeminiImageGenerator().generateDishImage({
      prompt: 'x',
      model: 'gemini-nano-banana-3',
      thinkingLevel: 'minimal',
      imageSize: '2K',
    })
    const sent = JSON.parse(String(fetch.mock.calls[0][1]?.body))
    expect(sent.generationConfig).toEqual({
      responseModalities: ['TEXT', 'IMAGE'],
      imageConfig: { imageSize: '2K' },
      thinkingConfig: { thinkingLevel: 'MINIMAL', includeThoughts: false },
    })
  })
})
