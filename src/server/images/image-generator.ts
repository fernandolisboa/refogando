/**
 * Seam ÚNICO e mockável para a GERAÇÃO de imagem por IA (issue #132, ADR-0017). Espelha a forma dos
 * outros seams (`image-store.ts`/`embedder.ts`/`translator.ts`): interface + impl Real + Fake +
 * Throwing, resolvidos por DI em `@/server/deps`. O resultado (bytes) vai pro `ImageStore` e vira
 * uma linha `recipe_image` com `provenance = ai_generated`.
 *
 * Real = **Nano Banana** (`gemini-nano-banana-3` = NB3, default desde a ADR-0065; `gemini-3.1-flash-image` = NB2;
 * o admin escolhe na aba IA) via **REST PURO, sem SDK** — `fetch`
 * direto no endpoint `:generateContent` com a API key. Driblar o SDK mata o problema crônico de
 * cutoff de npm (ADR-0017) e deixa o provedor trocável. O modelo DEVOLVE OS BYTES (base64
 * `inlineData`) → vão direto pro blob, sem 2º fetch nem corrida de URL expirável.
 *
 * Como o `ImageStore` real, a API key é lida PREGUIÇOSAMENTE no uso (não no import): build/typecheck
 * e os testes (que injetam `FakeImageGenerator`) nunca a exigem. O wire-format do `generateContent`
 * (contents→parts→inlineData) é estável entre os modelos de imagem do Gemini. Os testes de rota usam o Fake; o
 * pedido e a leitura da resposta do Real são testados com `fetch` dublado (`image-generator-request.test.ts`),
 * e a chamada de verdade só roda ao vivo quando a key estiver no ambiente (gate humano).
 */

// Modelo default (Nano Banana 3) — fonte ÚNICA no DOMÍNIO (`image-gen-config.ts`), de onde o teto/
// allowlist/config também saem (direção de camada: server depende de domínio). Re-exportado pra
// conveniência dos consumidores históricos do seam.
import { DEFAULT_IMAGE_MODEL, type ImageSize, type ImageThinkingLevel } from '@/domain/image-gen-config'
import type { ImageUsage } from '@/domain/image-cost'
import { isConnectPhaseFailure } from '@/server/http/connect-phase'
export { DEFAULT_IMAGE_MODEL }
export type { ImageUsage }

/** Entrada da geração: o prompt já montado (de `buildDishImagePrompt` ou editado pelo usuário). */
export type GenerateImageInput = {
  prompt: string
  /** Modelo a usar (default Nano Banana 3). #134 passa o modelo da config; #132 usa o default. */
  model?: string
  /**
   * #285 (image-to-image): imagem-base OPCIONAL. Quando presente, vira uma part `inlineData` ao lado do
   * texto na chamada multimodal do Gemini (editar a partir dela). Ausente ⇒ geração do zero (texto-só).
   */
  source?: { data: Buffer; contentType: string }
  /**
   * ADR-0064: nível de raciocínio e tamanho da imagem, já resolvidos para o modelo (o admin escolhe por modelo).
   * Ausentes ⇒ thinking no default do Google e tamanho 1K.
   */
  thinkingLevel?: ImageThinkingLevel
  imageSize?: ImageSize
}

/**
 * Bytes da imagem gerada + content-type + telemetria de custo (#224, ADR-0022 dec.4). O `usageMetadata`
 * (tokens) + `model` alimentam `computeImageCost` e viram o snapshot `cost_usd` no ledger. Ambos são
 * OPCIONAIS e BEST-EFFORT: o caminho Real só popula se o Gemini mandou `usageMetadata`; sem ele a
 * geração NÃO falha (a linha nasce com usage/custo nulos). O Fake devolve um usage canned.
 */
export type GeneratedImage = {
  data: Buffer
  contentType: string
  /** Tokens da geração (prompt/output-imagem/thinking/total) — ausente ⇒ telemetria indisponível. */
  usageMetadata?: ImageUsage
  /** Modelo efetivamente usado (pro snapshot de preço); ausente ⇒ o caller usa o modelo da config. */
  model?: string
}

export interface ImageGenerator {
  generateDishImage(input: GenerateImageInput): Promise<GeneratedImage>
}

/**
 * O Gemini provadamente NÃO cobrou (ADR-0055): respondeu erro HTTP (`!res.ok`), o `fetch` falhou na fase de
 * CONEXÃO (`isConnectPhaseFailure`: DNS, recusa, rota, prazo de conectar, certificado; o pedido nunca saiu) ou
 * falta a chave no ambiente. É o ÚNICO erro do gerador que devolve a reserva de cota de imagem; qualquer outra
 * falha (ECONNRESET ou "terminated" com o corpo talvez já enviado, resposta 200 sem bytes, ex. bloqueio de
 * segurança; corpo ilegível) pode vir depois de uma chamada paga e deixa a reserva cobrada. A mensagem é
 * SERVER-ONLY (a rota responde um 503 genérico).
 */
export class ImageProviderUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'ImageProviderUnavailableError'
  }
}


/** Forma mínima da resposta do `:generateContent` que consumimos (parts com inlineData base64 +
 * usageMetadata de tokens). TODOS os campos opcionais — o caminho Real mapeia defensivamente. */
type GeminiResponse = {
  candidates?: Array<{
    content?: { parts?: Array<{ thought?: boolean; inlineData?: { mimeType?: string; data?: string } }> }
  }>
  usageMetadata?: {
    promptTokenCount?: number
    candidatesTokenCount?: number
    thoughtsTokenCount?: number
    totalTokenCount?: number
  }
}

/**
 * Mapeia o `usageMetadata` cru do Gemini → `ImageUsage` normalizado. DEFENSIVO: cada campo é opcional
 * (default 0), NUNCA lança. Se o bloco `usageMetadata` está ausente, devolve `undefined` (telemetria
 * indisponível — a geração segue, a linha do ledger nasce com usage/custo nulos). Caminho Real não
 * exercitado por teste (roda ao vivo só com a key).
 */
function mapGeminiUsage(raw: GeminiResponse['usageMetadata']): ImageUsage | undefined {
  if (!raw) return undefined
  return {
    promptTokens: raw.promptTokenCount ?? 0,
    outputTokens: raw.candidatesTokenCount ?? 0,
    thinkingTokens: raw.thoughtsTokenCount ?? 0,
    totalTokens: raw.totalTokenCount ?? 0,
  }
}

/**
 * Impl REAL — Gemini REST sem SDK. POST em `:generateContent` com a API key; lê a 1ª part com
 * `inlineData` (base64) que não é pensamento (`thought: true`, ADR-0063) → Buffer. Key exigida no USO (lazy): sem ela, lança ANTES de qualquer rede —
 * `ImageProviderUnavailableError` (ADR-0055: nada saiu, a reserva de cota volta).
 */
export class RealGeminiImageGenerator implements ImageGenerator {
  private requireKey(): string {
    const key = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_AI_API_KEY
    if (!key) {
      throw new ImageProviderUnavailableError(
        'GEMINI_API_KEY não definido (geração de imagem por IA não configurada).',
      )
    }
    return key
  }

  async generateDishImage(input: GenerateImageInput): Promise<GeneratedImage> {
    const key = this.requireKey()
    const model = input.model ?? DEFAULT_IMAGE_MODEL
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`

    // #285: parts multimodais — o texto (sempre) + (se edição) a imagem-base como `inlineData` base64.
    const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [
      { text: input.prompt },
    ]
    if (input.source) {
      parts.push({
        inlineData: {
          mimeType: input.source.contentType,
          data: input.source.data.toString('base64'),
        },
      })
    }
    // ADR-0055: falha do `fetch` na fase de CONEXÃO (o pedido nunca saiu) e erro HTTP viram
    // `ImageProviderUnavailableError` — o Gemini não cobrou, e a reserva de cota volta. Qualquer outra falha do
    // `fetch` (ECONNRESET, "terminated": o corpo pode ter chegado ao Gemini) e tudo depois de uma resposta 200
    // ficam cobrados.
    let res: Response
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        // ADR-0063: `responseModalities` explícito (a forma documentada para todos os Nano Banana) e tamanho sempre
        // explícito (o do admin, ADR-0064; 1K quando o chamador não passa): assim uma mudança no default do Google
        // não sobe o custo. Nada de temperature/topP/topK/seed: o Nano Banana 3 responde 400 a eles.
        // ADR-0064: `thinkingConfig` vai sempre que o chamador passa um nível (a geração de receita sempre passa: o
        // do admin ou o default do modelo; só a bancada `compare.ts` não passa). Níveis aceitos por modelo em
        // `IMAGE_MODEL_CAPABILITIES`. `includeThoughts: false`: o NB2 no nível alto devolveria imagens de rascunho.
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseModalities: ['TEXT', 'IMAGE'],
            imageConfig: { imageSize: input.imageSize ?? '1K' },
            ...(input.thinkingLevel
              ? { thinkingConfig: { thinkingLevel: input.thinkingLevel.toUpperCase(), includeThoughts: false } }
              : {}),
          },
        }),
      })
    } catch (err) {
      if (isConnectPhaseFailure(err)) {
        throw new ImageProviderUnavailableError('geração de imagem falhou: conexão', { cause: err })
      }
      throw new Error('geração de imagem falhou: rede depois de conectar', { cause: err })
    }
    if (!res.ok) {
      // Inclui o corpo do erro do Gemini na mensagem (SERVER-ONLY — nunca volta ao cliente; a rota
      // mapeia para um 503 genérico). Diagnóstico do caminho ao vivo (não exercitado por teste).
      const detail = await res.text().catch(() => '')
      throw new ImageProviderUnavailableError(`geração de imagem falhou: HTTP ${res.status} ${detail.slice(0, 500)}`)
    }
    const body = (await res.json()) as GeminiResponse
    // ADR-0063: o Nano Banana 3 pensa com "imagens de rascunho"; se alguma vier (`thought: true`, só com
    // `includeThoughts`, que não pedimos), ela não é a resposta. Pega a 1ª imagem que não é pensamento.
    const part = body.candidates?.[0]?.content?.parts?.find((p) => p.thought !== true && p.inlineData?.data)
    const b64 = part?.inlineData?.data
    if (!b64) {
      throw new Error('resposta da geração de imagem sem bytes (inlineData ausente)')
    }
    return {
      data: Buffer.from(b64, 'base64'),
      contentType: part?.inlineData?.mimeType ?? 'image/png',
      // #224: telemetria de custo (best-effort). `usageMetadata` ausente ⇒ undefined (não falha).
      usageMetadata: mapGeminiUsage(body.usageMetadata),
      model,
    }
  }
}

/** Usage canned default do Fake (#224) — números plausíveis (output ≈ 1 imagem) p/ exercitar o custo. */
export const FAKE_IMAGE_USAGE: ImageUsage = {
  promptTokens: 25,
  outputTokens: 1290,
  thinkingTokens: 0,
  totalTokens: 1315,
}

/** Dublê determinístico para testes — NUNCA toca o Gemini. Devolve bytes canned (PNG 1x1 fake) +
 * `usageMetadata`/`model` canned (#224) — o custo grava no ledger. O `model` do canned é null por
 * default: o caller cai no modelo da config (genConfig.model), espelhando o caminho Real. */
export class FakeImageGenerator implements ImageGenerator {
  /** Conta chamadas (provar que a geração disparou) e guarda o último prompt/modelo (asserções). */
  public calls = 0
  public lastPrompt: string | null = null
  /** #134: o modelo recebido (da config do admin) — `undefined` quando o chamador não passou modelo. */
  public lastModel: string | undefined = undefined
  /** #285: a imagem-base recebida (image-to-image) — `undefined` na geração do zero. */
  public lastSource: { data: Buffer; contentType: string } | undefined = undefined
  /** ADR-0064: thinking e tamanho recebidos (resolvidos da config por modelo). */
  public lastThinkingLevel: ImageThinkingLevel | undefined = undefined
  public lastImageSize: ImageSize | undefined = undefined
  constructor(
    private readonly canned: GeneratedImage = {
      data: Buffer.from([1, 2, 3, 4]),
      contentType: 'image/png',
      usageMetadata: FAKE_IMAGE_USAGE,
    },
  ) {}

  async generateDishImage(input: GenerateImageInput): Promise<GeneratedImage> {
    this.calls++
    this.lastPrompt = input.prompt
    this.lastModel = input.model
    this.lastSource = input.source
    this.lastThinkingLevel = input.thinkingLevel
    this.lastImageSize = input.imageSize
    return this.canned
  }
}

/** Dublê que SEMPRE falha — exercita a degradação (rota deve responder erro) E prova, em casos de
 * autorização negada (anon/não-dono), que o seam NUNCA foi tocado (calls fica em 0).
 * ADR-0055: `failure` escolhe o tipo da falha — `'unavailable'` (default: o Gemini fora do ar, NÃO cobrado ⇒ a
 * reserva de cota volta) ou `'paid'` (falha depois de uma resposta 200, ex. sem bytes ⇒ a reserva fica cobrada). */
export class ThrowingImageGenerator implements ImageGenerator {
  public calls = 0
  constructor(private readonly failure: 'unavailable' | 'paid' = 'unavailable') {}
  async generateDishImage(): Promise<GeneratedImage> {
    this.calls++
    if (this.failure === 'paid') throw new Error('resposta da geração de imagem sem bytes (dublê de falha paga)')
    throw new ImageProviderUnavailableError('geração de imagem indisponível (dublê de degradação)')
  }
}
