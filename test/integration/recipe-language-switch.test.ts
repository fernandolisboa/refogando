import { describe, it, expect, vi, beforeEach } from 'vitest'
import { eq } from 'drizzle-orm'

/**
 * Troca de idioma na receita (review geral R4/R5). O slug é por idioma (ADR-0020 dec. 4): o slug de um idioma
 * aberto no outro tem de levar ao endereço certo, sem revelar receita que a pessoa não pode ler. E a aba do
 * caminho do dono tem título, continuando noindex.
 */

class Outcome extends Error {
  constructor(
    public kind: 'redirect' | 'permanent' | 'notFound',
    public to?: string,
  ) {
    super(`${kind}:${to ?? ''}`)
  }
}
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  redirect: (to: string) => {
    throw new Outcome('redirect', to)
  },
  permanentRedirect: (to: string) => {
    throw new Outcome('permanent', to)
  },
  notFound: () => {
    throw new Outcome('notFound')
  },
}))

let requestHeaders = new Headers()
vi.mock('next/headers', () => ({ headers: async () => requestHeaders }))

import RecipeDetailPage, { generateMetadata } from '@/app/[locale]/recipes/[id]/page'
import { getDb } from '@/server/deps'
import { recipe } from '@/db/schema'
import { seedRecipe, seedTranslation } from '../helpers/recipes'
import { seedSessionHeaders } from '../helpers/users'

beforeEach(() => {
  requestHeaders = new Headers()
})

async function open(locale: string, id: string): Promise<Outcome | 'rendered'> {
  try {
    await RecipeDetailPage({
      params: Promise.resolve({ locale, id }),
      searchParams: Promise.resolve({}),
    })
    return 'rendered'
  } catch (e) {
    if (e instanceof Outcome) return e
    throw e
  }
}

function meta(locale: string, id: string) {
  return generateMetadata({
    params: Promise.resolve({ locale, id }),
    searchParams: Promise.resolve({}),
  })
}

/** Receita com um slug por idioma, únicos por chamada (o índice é global no banco do teste). */
async function seed(over: Partial<Parameters<typeof seedRecipe>[0]> = {}, { english = true } = {}) {
  const tag = crypto.randomUUID().slice(0, 8)
  const id = await seedRecipe({
    origin: 'ai_chat',
    originalLocale: 'pt-BR',
    visibility: 'public',
    resultKind: 'success',
    ...over,
  })
  const pt = `bruschetta-de-tomate-${tag}`
  const en = `tomato-bruschetta-${tag}`
  await seedTranslation({
    recipeId: id,
    locale: 'pt-BR',
    titulo: 'Bruschetta de tomate',
    provenance: 'escrita_por_pessoa',
    slug: pt,
  })
  if (english) {
    await seedTranslation({
      recipeId: id,
      locale: 'en-US',
      titulo: 'Tomato bruschetta',
      provenance: 'escrita_por_pessoa',
      slug: en,
    })
  }
  return { id, pt, en }
}

async function user(label: string) {
  return seedSessionHeaders({ email: `lang-${label}-${crypto.randomUUID()}@ex.com` })
}

describe('slug de outro idioma (R4)', () => {
  it('receita pública: redireciona para o slug do idioma da URL, nos dois sentidos', async () => {
    const r = await seed()
    expect(await open('en-US', r.pt)).toMatchObject({ kind: 'redirect', to: `/en-US/recipes/${r.en}` })
    expect(await open('pt-BR', r.en)).toMatchObject({ kind: 'redirect', to: `/pt-BR/recipes/${r.pt}` })
  })

  it('sem slug no idioma da URL: vai pelo id, que renderiza', async () => {
    const r = await seed({}, { english: false })
    expect(await open('en-US', r.pt)).toMatchObject({ kind: 'redirect', to: `/en-US/recipes/${r.id}` })
    expect(await open('en-US', r.id)).toBe('rendered')
  })

  it('receita privada: 404 para visitante e para outra conta; o dono vai para o slug certo', async () => {
    const owner = await user('dono')
    const r = await seed({ visibility: 'private', ownerId: owner.userId })

    expect(await open('en-US', r.pt)).toMatchObject({ kind: 'notFound' })
    requestHeaders = (await user('outra')).headers
    expect(await open('en-US', r.pt)).toMatchObject({ kind: 'notFound' })
    requestHeaders = owner.headers
    expect(await open('en-US', r.pt)).toMatchObject({ kind: 'redirect', to: `/en-US/recipes/${r.en}` })
  })

  it('removida pela moderação: 404 para quem não é o dono', async () => {
    const owner = await user('removida')
    const r = await seed({ ownerId: owner.userId })
    await getDb()
      .update(recipe)
      .set({ moderationRemovedAt: new Date(), moderatedBy: owner.userId })
      .where(eq(recipe.id, r.id))

    expect(await open('en-US', r.pt)).toMatchObject({ kind: 'notFound' })
  })

  it('rascunho do catálogo ainda não aprovado: 404', async () => {
    const r = await seed({ origin: 'catalog', visibility: 'private', curationStatus: 'pending' })

    expect(await open('en-US', r.pt)).toMatchObject({ kind: 'notFound' })
  })

  it('slug que neste idioma é de receita privada alheia responde como se não existisse', async () => {
    const r = await seed()
    const owner = await user('colisao')
    const hidden = await seedRecipe({
      origin: 'ai_chat',
      originalLocale: 'en-US',
      visibility: 'private',
      ownerId: owner.userId,
    })
    await seedTranslation({
      recipeId: hidden,
      locale: 'en-US',
      titulo: 'Hidden',
      provenance: 'escrita_por_pessoa',
      slug: r.pt,
    })

    expect(await open('en-US', r.pt)).toMatchObject({ kind: 'redirect', to: `/en-US/recipes/${r.en}` })
  })

  it('slug que não existe em idioma nenhum: 404', async () => {
    expect(await open('en-US', 'nao-existe-em-lugar-nenhum')).toMatchObject({ kind: 'notFound' })
  })
})

describe('título da aba no caminho do dono (R5)', () => {
  it('o dono vê o nome da receita, e a página segue noindex', async () => {
    const owner = await user('titulo')
    const r = await seed({ visibility: 'private', ownerId: owner.userId })
    requestHeaders = owner.headers

    for (const id of [r.pt, r.id]) {
      const m = await meta('pt-BR', id)
      expect(m.title).toBe('Bruschetta de tomate')
      expect(m.robots).toEqual({ index: false, follow: false })
    }
  })

  it('quem não pode ler não recebe título', async () => {
    const owner = await user('sem-titulo')
    const r = await seed({ visibility: 'private', ownerId: owner.userId })

    expect((await meta('pt-BR', r.pt)).title).toBeUndefined()
    requestHeaders = (await user('curiosa')).headers
    expect((await meta('pt-BR', r.id)).title).toBeUndefined()
  })
})
