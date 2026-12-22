import { beforeEach, describe, expect, it, vi } from 'vitest'
import { eq, sql } from 'drizzle-orm'
import { POST } from '@/app/api/recipes/[id]/image/generate/route'
import { POST as selectRoute } from '@/app/api/recipes/[id]/images/[imageId]/select/route'
import { getDb, setClaudeClient, setImageStore, setImageGenerator } from '@/server/deps'
import { FakeClaudeClient } from '@/server/claude/client'
import { SCENE_LIBRARY } from '@/domain/image-scene'
import type { ImageSceneDirectorOutput } from '@/domain/image-scene-schema'
import { vocabularyTerm } from '@/db/schema'
import { FakeImageStore, ThrowingImageStore } from '@/server/images/image-store'
import { FakeImageGenerator, ThrowingImageGenerator, FAKE_IMAGE_USAGE } from '@/server/images/image-generator'
import { recipe, recipeImage, imageGeneration, appConfig, users } from '@/db/schema'
import { computeImageCost } from '@/domain/image-cost'
import { DEFAULT_IMAGE_MODEL, NANO_BANANA_2_MODEL, type ImageGenCapByRole } from '@/domain/image-gen-config'
import { seedRecipe, seedTranslation, seedRecipeIngredient } from '../helpers/recipes'
import { seedSessionHeaders, seedUser } from '../helpers/users'

/**
 * Geração de imagem por IA = PREVIEW (#132/#222, ADR-0017/0022) — `/api/recipes/[id]/image/generate`.
 * Owner-only; FakeImageGenerator/FakeImageStore (NUNCA tocam Gemini/Blob). #222: a geração ACRESCENTA
 * uma `recipe_image` DESELECIONADA à galeria da linhagem e devolve `{ image }` — NÃO troca a face
 * (`image_id` intacto), NÃO reapa a anterior (a galeria mantém todas). O ledger conta os EVENTOS
 * (teto inalterado, ADR-0017). Anon/não-dono barrados; degradação → 503.
 */

let store: FakeImageStore
let gen: FakeImageGenerator
beforeEach(() => {
  store = new FakeImageStore()
  gen = new FakeImageGenerator()
  setImageStore(store)
  setImageGenerator(gen)
})

const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
function genReq(id: string, headers?: Headers, prompt?: string, sourceImageId?: string): Request {
  const body: Record<string, unknown> = {}
  if (prompt !== undefined) body.prompt = prompt
  // #285 (image-to-image): id opcional da imagem-base.
  if (sourceImageId !== undefined) body.sourceImageId = sourceImageId
  const hasBody = prompt !== undefined || sourceImageId !== undefined
  return new Request(`http://localhost/api/recipes/${id}/image/generate`, {
    method: 'POST',
    headers: { ...(headers ? Object.fromEntries(headers) : {}), 'content-type': 'application/json' },
    body: hasBody ? JSON.stringify(body) : undefined,
  })
}
async function imageState(recipeId: string): Promise<{ imageId: string | null }> {
  const [r] = await getDb().select({ imageId: recipe.imageId }).from(recipe).where(eq(recipe.id, recipeId))
  return { imageId: r?.imageId ?? null }
}
async function countAiGen(): Promise<number> {
  const [r] = await getDb().select({ n: sql<number>`count(*)::int` }).from(recipeImage).where(eq(recipeImage.provenance, 'ai_generated'))
  return r?.n ?? 0
}
/** #227: lê o flag review_required de uma recipe_image (a fila proativa do Curador). */
async function reviewRequiredOf(imageId: string): Promise<boolean> {
  const [r] = await getDb().select({ rr: recipeImage.reviewRequired }).from(recipeImage).where(eq(recipeImage.id, imageId))
  return r?.rr ?? false
}
/** Receita ai própria com título + 1 ingrediente (pro prompt). */
async function seedOwned(ownerId: string, titulo = 'Bolo de fubá'): Promise<string> {
  const id = await seedRecipe({ origin: 'ai_chat', originalLocale: 'pt-BR', ownerId, visibility: 'private', cozinha: 'brasileira' })
  await seedTranslation({ recipeId: id, locale: 'pt-BR', titulo, provenance: 'automatica_nao_revisada' })
  await seedRecipeIngredient({ recipeId: id, ingredientId: null, ordem: 0, rawText: 'fubá', quantidade: null })
  return id
}
/** Insere N EVENTOS de geração no ledger do usuário (a fonte do teto — não recipe_image). */
async function seedAiGenForUser(userId: string, n: number): Promise<void> {
  for (let i = 0; i < n; i++) {
    await getDb().insert(imageGeneration).values({ userId })
  }
}
/** Conta os eventos no ledger (prova que o teto conta EVENTOS, não imagens sobreviventes). */
async function countGenEvents(userId: string): Promise<number> {
  const [r] = await getDb().select({ n: sql<number>`count(*)::int` }).from(imageGeneration).where(eq(imageGeneration.userId, userId))
  return r?.n ?? 0
}
/** #224: a ÚNICA linha do ledger do usuário (com as colunas de custo). */
async function genLedgerRow(userId: string): Promise<{
  model: string | null
  promptTokens: number | null
  outputTokens: number | null
  thinkingTokens: number | null
  totalTokens: number | null
  costUsd: string | null
} | null> {
  const [r] = await getDb()
    .select({
      model: imageGeneration.model,
      promptTokens: imageGeneration.promptTokens,
      outputTokens: imageGeneration.outputTokens,
      thinkingTokens: imageGeneration.thinkingTokens,
      totalTokens: imageGeneration.totalTokens,
      costUsd: imageGeneration.costUsd,
    })
    .from(imageGeneration)
    .where(eq(imageGeneration.userId, userId))
  return r ?? null
}
/** #226: marca o usuário como BLOQUEADO p/ geração-por-IA (espelha o efeito de setImageGenRestriction). */
async function blockUserImageGen(userId: string, blockerId: string): Promise<void> {
  await getDb()
    .update(users)
    .set({ imageGenBlockedAt: sql`now()`, imageGenBlockedBy: blockerId, imageGenBlockedReason: 'abuso' })
    .where(eq(users.id, userId))
}
/** #134: grava a config de geração no singleton app_config (campos omitidos caem nos DEFAULTs). */
async function setImageGenConfig(cfg: { enabled?: boolean; model?: string; capByRole?: ImageGenCapByRole }): Promise<void> {
  await getDb()
    .insert(appConfig)
    .values({
      id: true,
      ...(cfg.enabled !== undefined ? { imageGenEnabled: cfg.enabled } : {}),
      ...(cfg.model !== undefined ? { imageGenModel: cfg.model } : {}),
      ...(cfg.capByRole !== undefined ? { imageGenCapByRole: cfg.capByRole } : {}),
    })
    .onConflictDoUpdate({
      target: appConfig.id,
      set: {
        ...(cfg.enabled !== undefined ? { imageGenEnabled: cfg.enabled } : {}),
        ...(cfg.model !== undefined ? { imageGenModel: cfg.model } : {}),
        ...(cfg.capByRole !== undefined ? { imageGenCapByRole: cfg.capByRole } : {}),
      },
    })
}

describe('/api/recipes/[id]/image/generate — geração-como-preview (#132/#222)', () => {
  it('anon → 401; o gerador NÃO é tocado', async () => {
    const owner = await seedUser({ email: 'o@gen.test' })
    const id = await seedOwned(owner)
    setImageGenerator(new ThrowingImageGenerator())
    const res = await POST(genReq(id), ctx(id))
    expect(res.status).toBe(401)
  })

  it('não-dono → 404; o gerador (Throwing) NÃO foi chamado', async () => {
    const owner = await seedUser({ email: 'owner@gen.test' })
    const id = await seedOwned(owner)
    const throwing = new ThrowingImageGenerator()
    setImageGenerator(throwing)
    const { headers } = await seedSessionHeaders({ email: 'intruso@gen.test' })

    const res = await POST(genReq(id, headers), ctx(id))
    expect(res.status).toBe(404)
    expect(throwing.calls).toBe(0) // gate de dono ANTES do seam
  })

  it('#222 dono gera = PREVIEW: 200 com { image } (deselecionada); image_id NÃO muda; created_by/ai_generated/lineage', async () => {
    const { userId, headers } = await seedSessionHeaders({ email: 'gera@gen.test' })
    const id = await seedOwned(userId, 'Feijoada')
    const [r0] = await getDb().select({ lineageId: recipe.lineageId, imageId: recipe.imageId }).from(recipe).where(eq(recipe.id, id))

    const res = await POST(genReq(id, headers), ctx(id))
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      image?: { id: string; url: string; aiGenerated: boolean; selected: boolean }
      basePrompt?: string
    }
    expect(body.image).toBeDefined()
    expect(body.image!.aiGenerated).toBe(true)
    expect(body.image!.selected).toBe(false) // preview — NÃO é a face
    // #223: a resposta traz o prompt-base (pro modal mostrar read-only) — o base montado da receita.
    expect(body.basePrompt).toBeDefined()
    expect(body.basePrompt).toContain('Feijoada')
    expect(gen.calls).toBe(1)
    expect(gen.lastPrompt).toContain('Feijoada') // prompt montado da receita

    // A face NÃO mudou (preview não seleciona) — image_id segue o que era (null aqui).
    expect((await imageState(id)).imageId).toBe(r0.imageId)
    // A imagem nasceu na MESMA linhagem da Receita, ai_generated, created_by = dono.
    const [img] = await getDb()
      .select({ provenance: recipeImage.provenance, createdBy: recipeImage.createdBy, lineageId: recipeImage.lineageId })
      .from(recipeImage)
      .where(eq(recipeImage.id, body.image!.id))
    expect(img).toMatchObject({ provenance: 'ai_generated', createdBy: userId, lineageId: r0.lineageId })
    // O ledger contou o evento (custo gasto).
    expect(await countGenEvents(userId)).toBe(1)
  })

  it('prompt editado (refino) ANCORA no base da receita + vira nota de estilo no template estruturado (#214/#223)', async () => {
    const { userId, headers } = await seedSessionHeaders({ email: 'refino@gen.test' })
    const id = await seedOwned(userId)
    const res = await POST(genReq(id, headers, 'um prato futurista neon'), ctx(id))
    // #223: o servidor re-deriva o base (título da receita) E o refino, no template estruturado.
    expect(gen.lastPrompt).toContain('Bolo de fubá') // base re-derivado no servidor (#214)
    expect(gen.lastPrompt).toContain('sujeito fotográfico principal') // template estruturado (#223)
    expect(gen.lastPrompt).toContain('refinamento de estilo: um prato futurista neon')
    // #223: a resposta inclui o basePrompt (pro modal mostrar read-only); é só o base, SEM o refino.
    const body = (await res.json()) as { basePrompt?: string }
    expect(body.basePrompt).toBeDefined()
    expect(body.basePrompt).toContain('Bolo de fubá')
    expect(body.basePrompt).not.toContain('um prato futurista neon') // o refino NÃO faz parte do base
  })

  it('#222 gerar de novo APPENDA (NÃO reapa): ambas as imagens sobrevivem; image_id intacto; ledger=2', async () => {
    const { userId, headers } = await seedSessionHeaders({ email: 'regen@gen.test' })
    const id = await seedOwned(userId)

    const first = (await (await POST(genReq(id, headers), ctx(id))).json()) as { image: { id: string; url: string } }
    const second = (await (await POST(genReq(id, headers), ctx(id))).json()) as { image: { id: string; url: string } }

    expect(second.image.url).not.toBe(first.image.url)
    // #222: o reap-on-swap saiu de cena — AMBAS ficam na galeria (blobs preservados).
    expect(store.blobs.has(first.image.url)).toBe(true)
    expect(store.blobs.has(second.image.url)).toBe(true)
    expect(await countAiGen()).toBe(2) // as duas recipe_image sobrevivem (sem reap)
    // A face nunca mudou (preview não seleciona).
    expect((await imageState(id)).imageId).toBeNull()
    // O ledger contou as DUAS gerações (custo gasto — ADR-0017).
    expect(await countGenEvents(userId)).toBe(2)
  })

  it('#222 cap conta o ledger mesmo sem reap: 3 gerações consomem o teto; a 4ª estoura (429)', async () => {
    const { userId, headers } = await seedSessionHeaders({ email: 'burla@gen.test' }) // usuario, cap 3
    const id = await seedOwned(userId)

    expect((await POST(genReq(id, headers), ctx(id))).status).toBe(200)
    expect((await POST(genReq(id, headers), ctx(id))).status).toBe(200)
    expect((await POST(genReq(id, headers), ctx(id))).status).toBe(200)
    expect(await countAiGen()).toBe(3) // 3 na galeria (sem reap)
    expect(await countGenEvents(userId)).toBe(3)

    const fourth = await POST(genReq(id, headers), ctx(id))
    expect(fourth.status).toBe(429)
    await expect(fourth.json()).resolves.toMatchObject({ error: 'limite_geracao' })
  })

  it('teto estourado (usuario: 3 na janela) → 429 com retryAfterMs; gerador NÃO chamado', async () => {
    const { userId, headers } = await seedSessionHeaders({ email: 'teto@gen.test' }) // role usuario
    const id = await seedOwned(userId)
    await seedAiGenForUser(userId, 3) // já no teto

    const res = await POST(genReq(id, headers), ctx(id))
    expect(res.status).toBe(429)
    const body = (await res.json()) as { error: string; retryAfterMs: number }
    expect(body.error).toBe('limite_geracao')
    expect(body.retryAfterMs).toBeGreaterThan(0)
    expect(gen.calls).toBe(0) // o teto barra ANTES de gerar
  })

  it('admin não tem teto (∞): gera mesmo com muitas gerações recentes', async () => {
    const { userId, headers } = await seedSessionHeaders({ email: 'admin@gen.test', role: 'admin' })
    const id = await seedOwned(userId)
    await seedAiGenForUser(userId, 10)

    const res = await POST(genReq(id, headers), ctx(id))
    expect(res.status).toBe(200)
    expect(gen.calls).toBe(1)
  })

  it('gerador indisponível (Throwing) → 503; nenhuma recipe_image, image_id intacto', async () => {
    const { userId, headers } = await seedSessionHeaders({ email: 'down@gen.test' })
    const id = await seedOwned(userId)
    setImageGenerator(new ThrowingImageGenerator())

    const res = await POST(genReq(id, headers), ctx(id))
    expect(res.status).toBe(503)
    await expect(res.json()).resolves.toMatchObject({ error: 'geracao_indisponivel' })
    expect((await imageState(id)).imageId).toBeNull()
    expect(await countAiGen()).toBe(0)
  })

  // ── #134: a geração respeita a config do admin (enabled/model/teto) ───────────────
  it('#134 geração DESLIGADA na config → 403 geracao_desabilitada; o gerador NÃO é tocado', async () => {
    const { userId, headers } = await seedSessionHeaders({ email: 'off@gen.test' })
    const id = await seedOwned(userId)
    await setImageGenConfig({ enabled: false })
    const throwing = new ThrowingImageGenerator()
    setImageGenerator(throwing)

    const res = await POST(genReq(id, headers), ctx(id))
    expect(res.status).toBe(403)
    await expect(res.json()).resolves.toMatchObject({ error: 'geracao_desabilitada' })
    expect(throwing.calls).toBe(0) // bloqueio ANTES do seam
    expect((await imageState(id)).imageId).toBeNull()
    expect(await countGenEvents(userId)).toBe(0) // nada consumido
  })

  it('#134 teto vem da CONFIG: usuario cap=1 ⇒ 2ª geração estoura (429), não o default 3', async () => {
    const { userId, headers } = await seedSessionHeaders({ email: 'capcfg@gen.test' }) // role usuario
    const id = await seedOwned(userId)
    await setImageGenConfig({ capByRole: { usuario: 1, curador: 5, admin: null } })

    expect((await POST(genReq(id, headers), ctx(id))).status).toBe(200) // 1ª cabe
    const second = await POST(genReq(id, headers), ctx(id))
    expect(second.status).toBe(429) // teto da CONFIG (1), não o fixo (3)
    await expect(second.json()).resolves.toMatchObject({ error: 'limite_geracao' })
  })

  it('#134 teto da config pode AFROUXAR: usuario cap=5 ⇒ 4ª geração ainda cabe (default seria 3)', async () => {
    const { userId, headers } = await seedSessionHeaders({ email: 'caphi@gen.test' }) // role usuario
    const id = await seedOwned(userId)
    await setImageGenConfig({ capByRole: { usuario: 5, curador: 5, admin: null } })
    await seedAiGenForUser(userId, 3) // já passaria o default fixo (3)

    const res = await POST(genReq(id, headers), ctx(id))
    expect(res.status).toBe(200) // cap 5 da config ⇒ a 4ª cabe
  })

  it('#134 o MODELO da config é repassado ao gerador (antes era undefined)', async () => {
    const { userId, headers } = await seedSessionHeaders({ email: 'modelo@gen.test' })
    const id = await seedOwned(userId)
    expect((await POST(genReq(id, headers), ctx(id))).status).toBe(200)
    expect(gen.lastModel).toBe(DEFAULT_IMAGE_MODEL)
    // ADR-0064: sem ajuste salvo, os defaults do modelo.
    expect(gen.lastThinkingLevel).toBe('medium')
    expect(gen.lastImageSize).toBe('1K')
  })

  it('ADR-0064: thinking e tamanho salvos PARA O MODELO escolhido chegam ao gerador; os de outro modelo não', async () => {
    const { userId, headers } = await seedSessionHeaders({ email: 'ajustes@gen.test' })
    const id = await seedOwned(userId)
    await getDb()
      .insert(appConfig)
      .values({
        id: true,
        imageGenModel: NANO_BANANA_2_MODEL, // de propósito, um que NÃO é o default
        imageGenByModel: {
          'gemini-nano-banana-3': { thinking: 'minimal', size: '2K' },
          [NANO_BANANA_2_MODEL]: { thinking: 'high', size: '512' },
        },
      })
      .onConflictDoUpdate({
        target: appConfig.id,
        set: {
          imageGenModel: NANO_BANANA_2_MODEL,
          imageGenByModel: {
            'gemini-nano-banana-3': { thinking: 'minimal', size: '2K' },
            [NANO_BANANA_2_MODEL]: { thinking: 'high', size: '512' },
          },
        },
      })
    expect((await POST(genReq(id, headers), ctx(id))).status).toBe(200)
    expect(gen.lastModel).toBe(NANO_BANANA_2_MODEL)
    expect(gen.lastThinkingLevel).toBe('high')
    expect(gen.lastImageSize).toBe('512')
  })

  // ── #224: cost-tracking — a linha do ledger grava tokens + modelo + cost_usd snapshot ─────────
  describe('#224 cost-tracking (ADR-0022 dec.4)', () => {
    it('a geração grava model + tokens + cost_usd (do usageMetadata canned do Fake) no ledger', async () => {
      const { userId, headers } = await seedSessionHeaders({ email: 'custo@gen.test' })
      const id = await seedOwned(userId)

      expect((await POST(genReq(id, headers), ctx(id))).status).toBe(200)

      const row = await genLedgerRow(userId)
      expect(row).not.toBeNull()
      // Modelo = o da config (o Fake não força modelo no canned ⇒ cai no genConfig.model).
      expect(row!.model).toBe(DEFAULT_IMAGE_MODEL)
      // Tokens espelham o usageMetadata canned do Fake.
      expect(row!.promptTokens).toBe(FAKE_IMAGE_USAGE.promptTokens)
      expect(row!.outputTokens).toBe(FAKE_IMAGE_USAGE.outputTokens)
      expect(row!.thinkingTokens).toBe(FAKE_IMAGE_USAGE.thinkingTokens)
      expect(row!.totalTokens).toBe(FAKE_IMAGE_USAGE.totalTokens)
      // cost_usd = computeImageCost do usage canned (numeric trafega como string).
      const expected = computeImageCost(FAKE_IMAGE_USAGE, DEFAULT_IMAGE_MODEL)!
      expect(row!.costUsd).not.toBeNull()
      expect(Number(row!.costUsd)).toBeCloseTo(expected, 6)
    })

    it('usageMetadata AUSENTE (telemetria indisponível) ⇒ linha gravada com tokens/custo NULOS', async () => {
      const { userId, headers } = await seedSessionHeaders({ email: 'semtelem@gen.test' })
      const id = await seedOwned(userId)
      // Fake SEM usageMetadata (caminho ao vivo sem telemetria): a geração NÃO pode falhar.
      setImageGenerator(new FakeImageGenerator({ data: Buffer.from([9, 9]), contentType: 'image/png' }))

      expect((await POST(genReq(id, headers), ctx(id))).status).toBe(200)

      const row = await genLedgerRow(userId)
      expect(row).not.toBeNull()
      // O modelo (da config) é gravado mesmo sem usage; tokens/custo ficam nulos (best-effort honesto).
      expect(row!.model).toBe(DEFAULT_IMAGE_MODEL)
      expect(row!.promptTokens).toBeNull()
      expect(row!.outputTokens).toBeNull()
      expect(row!.thinkingTokens).toBeNull()
      expect(row!.totalTokens).toBeNull()
      expect(row!.costUsd).toBeNull()
      // O teto segue contando o EVENTO (por contagem, #167) mesmo sem custo.
      expect(await countGenEvents(userId)).toBe(1)
    })

    it('re-selecionar uma imagem da galeria NÃO grava nova linha no ledger (não chama IA)', async () => {
      const { userId, headers } = await seedSessionHeaders({ email: 'reselect@gen.test' })
      const id = await seedOwned(userId)

      const gen1 = (await (await POST(genReq(id, headers), ctx(id))).json()) as { image: { id: string } }
      expect(await countGenEvents(userId)).toBe(1) // 1 geração ⇒ 1 linha

      // Selecionar a imagem gerada como face — custo ZERO (sem IA ⇒ sem ledger).
      const selRes = await selectRoute(
        new Request(`http://localhost/api/recipes/${id}/images/${gen1.image.id}/select`, {
          method: 'POST',
          headers,
        }),
        { params: Promise.resolve({ id, imageId: gen1.image.id }) },
      )
      expect(selRes.status).toBe(200)
      expect(await countGenEvents(userId)).toBe(1) // re-selecionar NÃO adicionou linha
    })
  })

  // ── #226: restrição GRANULAR — o Curador bloqueou a geração-por-IA do usuário (ADR-0022 dec.3) ──
  describe('#226 restrição de conta (geração-por-IA bloqueada)', () => {
    it('dono BLOQUEADO → 403 geracao_bloqueada; o gerador NÃO é tocado; nenhuma imagem; ledger=0', async () => {
      const curator = await seedUser({ email: 'cur@block.test', role: 'curador' })
      const { userId, headers } = await seedSessionHeaders({ email: 'bloqueado@block.test' })
      const id = await seedOwned(userId)
      await blockUserImageGen(userId, curator)
      const throwing = new ThrowingImageGenerator()
      setImageGenerator(throwing)

      const res = await POST(genReq(id, headers), ctx(id))
      expect(res.status).toBe(403)
      await expect(res.json()).resolves.toMatchObject({ error: 'geracao_bloqueada' })
      expect(throwing.calls).toBe(0) // bloqueio ANTES do seam (como cap/disabled)
      expect(await countAiGen()).toBe(0) // nenhuma recipe_image criada
      expect(await countGenEvents(userId)).toBe(0) // nada no ledger
    })

    it('dono NÃO-bloqueado gera normalmente (o bloqueio é por-usuário, não global)', async () => {
      const { userId, headers } = await seedSessionHeaders({ email: 'livre@block.test' })
      const id = await seedOwned(userId)

      const res = await POST(genReq(id, headers), ctx(id))
      expect(res.status).toBe(200)
      expect(gen.calls).toBe(1)
      expect(await countGenEvents(userId)).toBe(1)
    })

    it('o bloqueio NÃO vaza antes do gate de dono: não-dono numa receita alheia segue 404', async () => {
      // O DONO está bloqueado; um INTRUSO (não-bloqueado) tenta gerar na receita dele.
      const curator = await seedUser({ email: 'cur2@block.test', role: 'curador' })
      const owner = await seedUser({ email: 'dono@block.test' })
      const id = await seedOwned(owner)
      await blockUserImageGen(owner, curator)
      const throwing = new ThrowingImageGenerator()
      setImageGenerator(throwing)
      const { headers } = await seedSessionHeaders({ email: 'intruso@block.test' })

      const res = await POST(genReq(id, headers), ctx(id))
      // Gate de dono ANTES do check de bloqueio ⇒ 404 (não 403): o intruso nunca aprende o bloqueio alheio.
      expect(res.status).toBe(404)
      expect(throwing.calls).toBe(0)
    })
  })

  // ── #227: geração COM refino marca review_required (sinal proativo, ADR-0022 dec.3) ──────────
  describe('#227 review_required (sinal proativo do Curador)', () => {
    it('geração COM refino (prompt não-vazio) marca a imagem review_required=true', async () => {
      const { userId, headers } = await seedSessionHeaders({ email: 'comrefino@rr.test' })
      const id = await seedOwned(userId)

      const res = await POST(genReq(id, headers, 'estilo neon futurista'), ctx(id))
      expect(res.status).toBe(200)
      const body = (await res.json()) as { image: { id: string } }
      expect(await reviewRequiredOf(body.image.id)).toBe(true)
    })

    it('geração SEM refino (um-clique, sem prompt) NÃO marca: review_required=false', async () => {
      const { userId, headers } = await seedSessionHeaders({ email: 'semrefino@rr.test' })
      const id = await seedOwned(userId)

      const res = await POST(genReq(id, headers), ctx(id)) // sem prompt
      expect(res.status).toBe(200)
      const body = (await res.json()) as { image: { id: string } }
      expect(await reviewRequiredOf(body.image.id)).toBe(false)
    })

    it('refino só de espaços em branco NÃO marca (trim ⇒ false)', async () => {
      const { userId, headers } = await seedSessionHeaders({ email: 'soespaco@rr.test' })
      const id = await seedOwned(userId)

      const res = await POST(genReq(id, headers, '   '), ctx(id))
      expect(res.status).toBe(200)
      const body = (await res.json()) as { image: { id: string } }
      expect(await reviewRequiredOf(body.image.id)).toBe(false)
    })

    it('review_required NÃO gateia a publicação: a imagem refinada pode virar a face pública (select 200)', async () => {
      const { userId, headers } = await seedSessionHeaders({ email: 'publica@rr.test' })
      const id = await seedOwned(userId)
      const gen = (await (await POST(genReq(id, headers, 'estilo aquarela'), ctx(id))).json()) as {
        image: { id: string }
      }
      expect(await reviewRequiredOf(gen.image.id)).toBe(true)

      // Default-open INTACTO (ADR-0020): review_required não bloqueia o select — a imagem vira a face.
      const selRes = await selectRoute(
        new Request(`http://localhost/api/recipes/${id}/images/${gen.image.id}/select`, {
          method: 'POST',
          headers,
        }),
        { params: Promise.resolve({ id, imageId: gen.image.id }) },
      )
      expect(selRes.status).toBe(200)
      const [r] = await getDb().select({ imageId: recipe.imageId }).from(recipe).where(eq(recipe.id, id))
      expect(r.imageId).toBe(gen.image.id) // a face pública é a imagem refinada
    })
  })
})

describe('#285 image-to-image (editar a partir de outra)', () => {
  /** Gera a imagem-FONTE via a rota (do zero) → cria recipe_image + guarda o blob no FakeImageStore. */
  async function seedSource(recipeId: string, headers: Headers): Promise<{ id: string; url: string }> {
    const res = await POST(genReq(recipeId, headers), ctx(recipeId))
    expect(res.status).toBe(200)
    const body = (await res.json()) as { image: { id: string; url: string } }
    return body.image
  }

  it('editar a partir de uma imagem da galeria: passa a base ao gerador; variante persiste source_image_id + review_required + editedFromId', async () => {
    const { userId, headers } = await seedSessionHeaders({ email: 'edit-ok@gen.test' })
    const id = await seedOwned(userId, 'Bolo de fubá')

    // 1. Gera a FONTE (do zero — nenhuma imagem-base passada ao gerador).
    const source = await seedSource(id, headers)
    expect(store.blobs.has(source.url)).toBe(true)
    expect(gen.lastSource).toBeUndefined()

    // 2. Edita a partir dela (com instrução).
    const res = await POST(genReq(id, headers, 'mais clara e bem iluminada', source.id), ctx(id))
    expect(res.status).toBe(200)
    const body = (await res.json()) as { image: { id: string; editedFromId: string | null } }
    expect(body.image.editedFromId).toBe(source.id)

    // O gerador recebeu a imagem-base (bytes do blob da fonte).
    expect(gen.lastSource).toBeDefined()
    expect(Buffer.isBuffer(gen.lastSource!.data)).toBe(true)

    // A variante persiste source_image_id + review_required + ai_generated.
    const [variant] = await getDb()
      .select({
        sourceImageId: recipeImage.sourceImageId,
        reviewRequired: recipeImage.reviewRequired,
        provenance: recipeImage.provenance,
      })
      .from(recipeImage)
      .where(eq(recipeImage.id, body.image.id))
    expect(variant.sourceImageId).toBe(source.id)
    expect(variant.reviewRequired).toBe(true)
    expect(variant.provenance).toBe('ai_generated')
  })

  it('imagem-base de OUTRA linhagem ⇒ 404 leak-safe (não edita imagem de linhagem alheia)', async () => {
    const { userId, headers } = await seedSessionHeaders({ email: 'edit-foreign@gen.test' })
    const idA = await seedOwned(userId, 'Receita A')
    const idB = await seedOwned(userId, 'Receita B') // linhagem distinta, MESMO dono
    const sourceB = await seedSource(idB, headers)

    // Editar A usando a fonte de B (outra linhagem) ⇒ 404 (a fonte não pertence à galeria de A).
    const res = await POST(genReq(idA, headers, 'mais clara', sourceB.id), ctx(idA))
    expect(res.status).toBe(404)
  })

  it('imagem-base MODERADA da MESMA linhagem ⇒ 200 (permitida; a variante re-entra na revisão)', async () => {
    const { userId, headers } = await seedSessionHeaders({ email: 'edit-moderada@gen.test' })
    const id = await seedOwned(userId, 'Bolo')
    const source = await seedSource(id, headers)
    // O Curador moderou a fonte (#133): segue na galeria do dono, não vira face — MAS pode ser editada.
    // A moderação é consistente (chk): moderated_at/by/reason juntos.
    await getDb()
      .update(recipeImage)
      .set({ moderatedAt: sql`now()`, moderatedBy: userId, moderatedReason: 'teste' })
      .where(eq(recipeImage.id, source.id))

    const res = await POST(genReq(id, headers, 'em aquarela', source.id), ctx(id))
    expect(res.status).toBe(200)
    const body = (await res.json()) as { image: { id: string; editedFromId: string | null } }
    expect(body.image.editedFromId).toBe(source.id)
    expect(await reviewRequiredOf(body.image.id)).toBe(true)
  })

  it('store.get falha na imagem-base ⇒ 503 storage; nenhuma variante criada', async () => {
    const { userId, headers } = await seedSessionHeaders({ email: 'edit-503@gen.test' })
    const id = await seedOwned(userId, 'Bolo')
    const source = await seedSource(id, headers) // fonte gerada com o FakeStore (o blob existe)
    const before = await countAiGen()

    // Troca o store por um que SEMPRE lança ⇒ o store.get da imagem-base estoura ⇒ 503 storage.
    setImageStore(new ThrowingImageStore())
    const res = await POST(genReq(id, headers, 'mais clara', source.id), ctx(id))
    expect(res.status).toBe(503)
    expect(await countAiGen()).toBe(before) // nada nasceu (falhou antes do insert)
  })
})

// ── ADR-0044: cenário da foto (diretor de arte + regras + escolha do usuário + nota visual) ───────────
describe('/api/recipes/[id]/image/generate — cenário (ADR-0044)', () => {
  const STREET: ImageSceneDirectorOutput = {
    kind: 'ok',
    scene: { registro: 'comida_de_rua', enquadramento: 'de_cima', regiao: 'Oaxaca', detalhes: 'limão\ne salsa verde' },
    usage: { inputTokens: 900, outputTokens: 40 },
  }
  function director(out?: ImageSceneDirectorOutput): FakeClaudeClient {
    const c = new FakeClaudeClient(undefined, undefined, undefined, undefined, undefined, undefined, out)
    setClaudeClient(c)
    return c
  }
  function genReqBody(id: string, headers: Headers, body: Record<string, unknown>): Request {
    return new Request(`http://localhost/api/recipes/${id}/image/generate`, {
      method: 'POST',
      headers: { ...Object.fromEntries(headers), 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  }
  const includesAny = (text: string | null | undefined, variants: readonly string[]) => variants.some((v) => text?.includes(v))

  it('diretor ok ⇒ a cena do registro dele, região e detalhes (sanitizados) entram no prompt e voltam na resposta', async () => {
    const claude = director(STREET)
    const { headers, userId } = await seedSessionHeaders({ email: 'cena-ok@gen.test' })
    const id = await seedOwned(userId, 'Tacos al pastor')

    const res = await POST(genReq(id, headers), ctx(id))
    expect(res.status).toBe(200)
    const body = (await res.json()) as { scene: { registro: string; fonte: string } | null; basePrompt: string }
    expect(body.scene).toEqual({ registro: 'comida_de_rua', fonte: 'diretor' })
    expect(includesAny(gen.lastPrompt, SCENE_LIBRARY.comida_de_rua)).toBe(true)
    expect(gen.lastPrompt).toContain('Região de origem do prato: Oaxaca.')
    expect(gen.lastPrompt).toContain('Detalhes de cena: limão e salsa verde.') // quebra de linha virou espaço
    expect(gen.lastPrompt).toContain('Prato: Tacos al pastor.')
    expect(body.basePrompt).toBe(gen.lastPrompt)
    // O diretor recebeu a receita delimitada e o modelo/ajuste da tarefa `imageScene` (defaults).
    expect(claude.sceneCalls).toBe(1)
    expect(claude.lastSceneInput?.userPrompt).toContain('Título: Tacos al pastor')
    expect(claude.lastSceneInput?.model).toBe('claude-sonnet-5-6')
    expect(claude.lastSceneInput?.settings).toEqual({ effort: 'low', thinking: 'default' })
  })

  it('diretor falha ⇒ regras (brasileira ⇒ caseiro) e a imagem sai normalmente', async () => {
    director({ kind: 'failed' })
    const { headers, userId } = await seedSessionHeaders({ email: 'cena-falha@gen.test' })
    const id = await seedOwned(userId)

    const res = await POST(genReq(id, headers), ctx(id))
    expect(res.status).toBe(200)
    const body = (await res.json()) as { scene: { registro: string; fonte: string } }
    expect(body.scene).toEqual({ registro: 'caseiro', fonte: 'regras' })
    expect(includesAny(gen.lastPrompt, SCENE_LIBRARY.caseiro)).toBe(true)
    expect(gen.calls).toBe(1)
  })

  it('cenário escolhido pelo usuário ⇒ pula o diretor e gera naquela cena', async () => {
    const claude = director(STREET)
    const { headers, userId } = await seedSessionHeaders({ email: 'cena-escolha@gen.test' })
    const id = await seedOwned(userId)

    const res = await POST(genReqBody(id, headers, { cena: 'alta_gastronomia' }), ctx(id))
    expect(res.status).toBe(200)
    expect(((await res.json()) as { scene: unknown }).scene).toEqual({ registro: 'alta_gastronomia', fonte: 'usuario' })
    expect(includesAny(gen.lastPrompt, SCENE_LIBRARY.alta_gastronomia)).toBe(true)
    expect(claude.sceneCalls).toBe(0)
  })

  it('diretor que lança ⇒ regras e a imagem sai mesmo assim (falha acessória nunca derruba a geração)', async () => {
    const claude = new FakeClaudeClient()
    claude.directImageScene = async () => {
      throw new Error('boom com o texto da receita')
    }
    setClaudeClient(claude)
    const { headers, userId } = await seedSessionHeaders({ email: 'cena-lanca@gen.test' })
    const id = await seedOwned(userId)

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const res = await POST(genReq(id, headers), ctx(id))
      expect(res.status).toBe(200)
      expect(((await res.json()) as { scene: unknown }).scene).toEqual({ registro: 'caseiro', fonte: 'regras' })
      expect(gen.calls).toBe(1)
      // Só nome + código (ADR-0048): a mensagem do erro não vai para o log.
      expect(warn).toHaveBeenCalledWith('[image-scene] diretor lançou, seguindo com as regras: erro=Error')
      // A linha de antes interpolava `err.message`; agora a mensagem não aparece em nenhum argumento.
      const logged = warn.mock.calls.flat().map((a) => (a instanceof Error ? `${a.message} ${a.stack}` : String(a)))
      expect(logged.join(' ')).not.toContain('texto da receita')
    } finally {
      warn.mockRestore()
    }
  })

  it('cenário inválido no corpo ⇒ ignorado (automático: o diretor decide)', async () => {
    const claude = director(STREET)
    const { headers, userId } = await seedSessionHeaders({ email: 'cena-lixo@gen.test' })
    const id = await seedOwned(userId)

    const res = await POST(genReqBody(id, headers, { cena: 'nave_espacial' }), ctx(id))
    expect(res.status).toBe(200)
    expect(claude.sceneCalls).toBe(1)
  })

  it('diretor desligado no admin ⇒ não é chamado; regras decidem', async () => {
    const claude = director(STREET)
    await getDb().insert(appConfig).values({ id: true, imageSceneDirectorEnabled: false })
    const { headers, userId } = await seedSessionHeaders({ email: 'cena-off@gen.test' })
    const id = await seedOwned(userId)

    const res = await POST(genReq(id, headers), ctx(id))
    expect(res.status).toBe(200)
    expect(claude.sceneCalls).toBe(0)
    expect(((await res.json()) as { scene: { fonte: string } }).scene.fonte).toBe('regras')
  })

  it('a nota visual da cozinha (vocabulary_term.visual_note) entra no prompt', async () => {
    director({ kind: 'failed' })
    await getDb()
      .update(vocabularyTerm)
      .set({ visualNote: 'prato rústico ou panela de barro' })
      .where(eq(vocabularyTerm.slug, 'brasileira'))
    const { headers, userId } = await seedSessionHeaders({ email: 'cena-nota@gen.test' })
    const id = await seedOwned(userId)

    expect((await POST(genReq(id, headers), ctx(id))).status).toBe(200)
    expect(gen.lastPrompt).toContain('Referências visuais da cozinha, só no que combinar com a cena: prato rústico ou panela de barro.')
  })

  it('edição imagem-a-imagem ⇒ sem diretor e sem cenário no prompt (a cena já está na foto-base)', async () => {
    const claude = director(STREET)
    const { headers, userId } = await seedSessionHeaders({ email: 'cena-edit@gen.test' })
    const id = await seedOwned(userId)
    const first = (await (await POST(genReq(id, headers), ctx(id))).json()) as { image: { id: string } }
    claude.sceneCalls = 0

    const res = await POST(genReqBody(id, headers, { prompt: 'mais luz', sourceImageId: first.image.id, cena: 'boteco' }), ctx(id))
    expect(res.status).toBe(200)
    expect(((await res.json()) as { scene: unknown }).scene).toBeNull()
    expect(claude.sceneCalls).toBe(0)
    expect(gen.lastPrompt).not.toContain('Cena:')
    expect(gen.lastPrompt).toContain('Prato: Bolo de fubá.')
  })
})
