import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import type { ReactNode } from 'react'
import type { RecipeListItem } from '@/domain/recipe-list-read'

/**
 * Teste jsdom de "Minhas criações" — lista (#61). `fetch` mockado no shape REAL de
 * `GET /api/me/recipes` ({ recipes }). `useSession`/`next/link` mockados (sem AppRouter/Better
 * Auth no jsdom). LocaleProvider real. Asserções: renderiza os próprios cards (incl. private/
 * playful badges), estado vazio com CTA, guest CTA, en-US, e SEM âmbar (selos neutros).
 */

vi.mock('next/link', () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={typeof href === 'string' ? href : '#'} {...rest}>
      {children}
    </a>
  ),
}))

// #458: `usePathname` alimenta o `?returnTo=` do convite de entrar do guest.
vi.mock('next/navigation', () => ({
  usePathname: () => '/me/recipes',
  useRouter: () => ({ prefetch: vi.fn(), refresh: vi.fn() }),
}))

type SessionState = { data: unknown; error: unknown; isPending: boolean }
let sessionState: SessionState
vi.mock('@/lib/auth-client', () => ({
  useSession: () => sessionState,
}))

import { LocaleProvider } from '@/i18n/provider'
import { ptBR } from '@/i18n/messages/pt-BR'
import { enUS } from '@/i18n/messages/en-US'
import type { Locale } from '@/i18n/locale'
import { MyRecipesList } from '@/components/recipe/my-recipes-list'

const M = ptBR.minhasCriacoes

function authed(): SessionState {
  return { data: { user: { id: 'u-1' } }, error: null, isPending: false }
}
function guest(): SessionState {
  return { data: null, error: null, isPending: false }
}

function item(over: Partial<RecipeListItem> = {}): RecipeListItem {
  return {
    id: 'r-1',
    name: 'Bolo de fubá',
    origin: 'ai_structured',
    visibility: 'private',
    resultKind: 'success',
    lineageKind: null,
    updatedAt: '2026-06-18T00:00:00.000Z',
    moderationRemovida: false,
    ...over,
  }
}

function mockRecipes(recipes: RecipeListItem[]) {
  const impl = vi.fn(async (input: Parameters<typeof fetch>[0]) => {
    if (!String(input).includes('/api/me/recipes')) throw new Error(`fetch não mockado: ${String(input)}`)
    return { ok: true, status: 200, json: async () => ({ recipes }) } as Response
  })
  vi.stubGlobal('fetch', impl)
  return impl
}

function mockError() {
  const impl = vi.fn(async (input: Parameters<typeof fetch>[0]) => {
    void input
    return { ok: false, status: 500, json: async () => ({}) } as Response
  })
  vi.stubGlobal('fetch', impl)
  return impl
}

function renderList(locale: Locale = 'pt-BR') {
  return render(
    <LocaleProvider initialLocale={locale}>
      <MyRecipesList />
    </LocaleProvider>,
  )
}

function semAmbar(container: HTMLElement) {
  expect(container.querySelector('[class*="aviso"]')).toBeNull()
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('MyRecipesList (#61)', () => {
  it('T1 — lista as próprias criações com selos NEUTROS (private/playful/derivada), sem âmbar', async () => {
    sessionState = authed()
    mockRecipes([
      item({ id: 'r-priv', name: 'Minha privada', visibility: 'private' }),
      item({ id: 'r-pub', name: 'Minha pública', visibility: 'public' }),
      item({ id: 'r-play', name: 'Brincadeira de cozinha', resultKind: 'playful' }),
      item({ id: 'r-der', name: 'Minha derivada', lineageKind: 'edited' }),
    ])
    const { container } = renderList()

    expect(await screen.findByText('Minha privada')).toBeInTheDocument()
    expect(screen.getByText('Minha pública')).toBeInTheDocument()
    expect(screen.getByText('Brincadeira de cozinha')).toBeInTheDocument()
    expect(screen.getByText('Minha derivada')).toBeInTheDocument()

    // Selos por estado.
    expect(screen.getAllByText(M.seloPrivada).length).toBeGreaterThan(0)
    expect(screen.getByText(M.seloPublica)).toBeInTheDocument()
    expect(screen.getByText(M.seloPlayful)).toBeInTheDocument()
    expect(screen.getByText(M.seloDerivada)).toBeInTheDocument()

    // Cada card linka pro detalhe canônico. #231 (ADR-0020): sem slug no DTO ⇒ fallback canônico
    // locale-no-caminho `/{locale}/recipes/<uuid>` (pt-BR), NUNCA o link nu sem locale.
    const links = screen.getAllByRole('link')
    expect(links.some((a) => a.getAttribute('href') === '/pt-BR/recipes/r-priv')).toBe(true)
    // Regressão #231: nunca o link nu.
    expect(links.some((a) => a.getAttribute('href') === '/recipes/r-priv')).toBe(false)
    semAmbar(container)
  })

  it('T1b — #231: com slug no DTO, o card linka o canônico /{locale}/recipes/<slug>', async () => {
    mockRecipes([item({ id: 'r-slug', name: 'Bolo com slug', slug: 'bolo-com-slug' })])
    renderList()
    const card = await screen.findByRole('link', { name: /Bolo com slug/ })
    expect(card).toHaveAttribute('href', '/pt-BR/recipes/bolo-com-slug')
  })

  it('T2 — estado vazio: mensagem + CTA criar primeira receita', async () => {
    sessionState = authed()
    mockRecipes([])
    renderList()
    expect(await screen.findByText(M.vazio)).toBeInTheDocument()
    const cta = screen.getByRole('link', { name: M.criarPrimeira })
    expect(cta).toHaveAttribute('href', '/pt-BR/create')
  })

  it('T3 — Visitante: convite de entrar (sem fetch)', async () => {
    sessionState = guest()
    const fetchMock = mockRecipes([])
    renderList()
    expect(screen.getByText(M.precisaEntrar)).toBeInTheDocument()
    // #458: propaga returnTo = pathname atual (/me/recipes).
    expect(screen.getByRole('link', { name: ptBR.nav.signIn })).toHaveAttribute(
      'href',
      '/pt-BR/sign-in?returnTo=%2Fme%2Frecipes',
    )
    // Guest NÃO chama o endpoint.
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('T4 — erro 500: alerta neutro', async () => {
    sessionState = authed()
    mockError()
    const { container } = renderList()
    const alerta = await screen.findByRole('alert')
    expect(alerta).toHaveTextContent(M.erro)
    semAmbar(container)
  })

  it('T4b — "Tentar de novo" refaz a carga e mostra a lista (R22)', async () => {
    sessionState = authed()
    mockError()
    renderList()
    const botao = await screen.findByRole('button', { name: ptBR.system.retry })
    const fetchMock = mockRecipes([item({ name: 'Voltou' })])
    await userEvent.setup().click(botao)
    expect(await screen.findByText('Voltou')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('T6 — selo "fora do acervo" numa receita removida-do-pool (moderationRemovida)', async () => {
    sessionState = authed()
    mockRecipes([
      item({ id: 'r-rem', name: 'Minha removida', visibility: 'public', moderationRemovida: true }),
      item({ id: 'r-ok', name: 'Minha no acervo', visibility: 'public', moderationRemovida: false }),
    ])
    renderList()
    expect(await screen.findByText('Minha removida')).toBeInTheDocument()
    // O selo aparece exatamente uma vez (só na receita removida).
    const selos = screen.getAllByText(M.seloRemovida)
    expect(selos).toHaveLength(1)
  })

  it('T7 — #169/ADR-0019: selo "importada da web" na receita web_imported (e só nela)', async () => {
    sessionState = authed()
    mockRecipes([
      item({ id: 'r-imp', name: 'Feijoada importada', origin: 'web_imported', visibility: 'private' }),
      item({ id: 'r-gen', name: 'Receita gerada', origin: 'ai_structured', visibility: 'private' }),
    ])
    renderList()
    expect(await screen.findByText('Feijoada importada')).toBeInTheDocument()
    // O selo aparece exatamente uma vez (só na importada).
    const selos = screen.getAllByText(M.seloImportada)
    expect(selos).toHaveLength(1)
  })

  it('T8 — #206: receita com imageUrl renderiza <img> (src/alt); sem imageUrl cai no placeholder', async () => {
    sessionState = authed()
    mockRecipes([
      item({ id: 'r-img', name: 'Com foto', imageUrl: 'https://blob.example/foto.jpg' }),
      item({ id: 'r-noimg', name: 'Sem foto', imageUrl: undefined }),
    ])
    const { container } = renderList()
    expect(await screen.findByText('Com foto')).toBeInTheDocument()

    // A foto é decorativa para o leitor de tela: o nome já está no texto do mesmo link.
    const img = container.querySelector('img')
    expect(img).toHaveAttribute('alt', '')
    expect(img).toHaveAttribute('src', 'https://blob.example/foto.jpg')
    expect(img).toHaveAttribute('loading', 'lazy') // #462: lista longa — thumb lazy

    // Exatamente UMA <img> (a "Sem foto" cai no placeholder, sem <img>).
    expect(container.querySelectorAll('img')).toHaveLength(1)
  })

  it('T9 — #216: selo "gerada por IA" sobreposto na thumbnail com imageAiGenerated (e só nela)', async () => {
    sessionState = authed()
    mockRecipes([
      item({ id: 'r-ai', name: 'Foto por IA', imageUrl: 'https://blob.example/ai.jpg', imageAiGenerated: true }),
      item({ id: 'r-photo', name: 'Foto do dono', imageUrl: 'https://blob.example/photo.jpg' }),
    ])
    renderList()
    expect(await screen.findByText('Foto por IA')).toBeInTheDocument()
    // O selo aparece exatamente uma vez (só na receita com imagem gerada por IA).
    const selos = screen.getAllByText(ptBR.busca.imagemSeloIa)
    expect(selos).toHaveLength(1)
  })

  it('T10 — #618: selo "texto gerado por IA" na receita com textAiGenerated (e só nela)', async () => {
    sessionState = authed()
    mockRecipes([
      item({ id: 'r-ia', name: 'Texto da IA', textAiGenerated: true }),
      item({ id: 'r-pessoa', name: 'Reescrita', origin: 'user_edited', lineageKind: 'edited' }),
    ])
    renderList()
    expect(await screen.findByText('Texto da IA')).toBeInTheDocument()
    expect(screen.getAllByText(ptBR.busca.textoSeloIa)).toHaveLength(1)
  })

  it('T5 — en-US: título de selo traduzido + link no segmento [locale] en-US (#231)', async () => {
    sessionState = authed()
    mockRecipes([item({ name: 'My recipe', visibility: 'public' })])
    renderList('en-US')
    await waitFor(() => expect(screen.getByText('My recipe')).toBeInTheDocument())
    expect(screen.getByText(enUS.minhasCriacoes.seloPublica)).toBeInTheDocument()
    // #231 (ADR-0020): o link canônico usa o locale CORRENTE (en-US) no segmento — prova que o
    // segmento não é um hardcode de pt-BR (sem slug ⇒ fallback por UUID, mas SEMPRE locale-prefixado).
    const card = screen.getByText('My recipe').closest('a')
    expect(card?.getAttribute('href')).toMatch(/^\/en-US\/recipes\//)
  })
})

describe('MyRecipesList: sessão que não deu para ler', () => {
  it('oferece tentar de novo, nunca "entre na sua conta"', () => {
    sessionState = { data: null, error: { status: 500 }, isPending: false }
    render(
      <LocaleProvider initialLocale="pt-BR">
        <MyRecipesList />
      </LocaleProvider>,
    )
    expect(screen.getByRole('button', { name: ptBR.system.retry })).toBeInTheDocument()
    expect(screen.queryByText(ptBR.minhasCriacoes.precisaEntrar)).not.toBeInTheDocument()
  })
})
