import { describe, it, expect, vi, afterEach, beforeEach, beforeAll, afterAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import type { ReactNode } from 'react'
import type { SearchResult } from '@/domain/recipe-search-read'

/**
 * Falhas nas listas e na busca e o convite de criar conta no vazio (#661).
 *
 * O `IntersectionObserver` daqui imita o navegador no que importa para o scroll infinito: `observe()` entrega um
 * callback com o sentinela na tela. Antes, cada falha re-observava e disparava outra chamada, em loop.
 */

vi.mock('next/link', () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={typeof href === 'string' ? href : '#'} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/',
}))

const session = vi.hoisted(() => ({ current: null as unknown }))
vi.mock('@/lib/auth-client', () => ({ useSession: () => session.current, signOut: vi.fn() }))

const anon = { data: null, error: null, isPending: false, isRefetching: false, refetch: () => {} }
const logged = { ...anon, data: { user: { id: 'u1' } } }

import { LocaleProvider } from '@/i18n/provider'
import { CozinhaVocabProvider } from '@/components/i18n/cozinha-vocab-provider'
import { ptBR } from '@/i18n/messages/pt-BR'
import { DiscoveryFeed } from '@/components/recipe/discovery-feed'
import { FollowingFeed } from '@/components/recipe/following-feed'
import { CooksDiscovery } from '@/components/recipe/cooks-discovery'
import { SearchExperience } from '@/components/recipe/search-experience'
import { HomeSearchProvider } from '@/components/recipe/home-search-context'
import { HomeSearchBar } from '@/components/recipe/home-search-bar'

const realIO = global.IntersectionObserver
beforeAll(() => {
  class VisibleIO {
    private on = true
    constructor(private cb: (entries: { isIntersecting: boolean }[]) => void) {}
    observe() {
      setTimeout(() => this.on && this.cb([{ isIntersecting: true }]), 0)
    }
    unobserve() {}
    disconnect() {
      this.on = false
    }
  }
  // @ts-expect-error stub de teste
  global.IntersectionObserver = VisibleIO
})
afterAll(() => {
  global.IntersectionObserver = realIO
})

beforeEach(() => {
  session.current = anon
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const item = (recipeId: string, displayedTitle: string): SearchResult => ({
  recipeId,
  displayedTitle,
  origin: 'catalog',
  autoTranslationSignal: false,
  isOwn: false,
})
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const wrap = (children: ReactNode) => (
  <LocaleProvider initialLocale="pt-BR">
    <CozinhaVocabProvider value={[{ value: 'italiana', label: 'Italiana' }]}>{children}</CozinhaVocabProvider>
  </LocaleProvider>
)
const retry = () => screen.findByRole('button', { name: ptBR.system.retry })

describe('scroll infinito para no erro', () => {
  it('feed da home: uma chamada só; "Tentar de novo" traz a página', async () => {
    let fail = true
    const fetchSpy = vi.fn(async () => (fail ? json({}, 500) : json({ feed: [item('r2', 'Bolo')], nextCursor: null })))
    vi.stubGlobal('fetch', fetchSpy)
    render(wrap(<DiscoveryFeed initialItems={[item('r1', 'Arroz')]} initialNextCursor="C1" />))

    const button = await retry()
    await wait(100)
    expect(fetchSpy).toHaveBeenCalledTimes(1)

    fail = false
    await userEvent.click(button)
    expect(await screen.findByText('Bolo')).toBeInTheDocument()
  })

  it('Seguindo: uma chamada por tentativa', async () => {
    session.current = logged
    const fetchSpy = vi.fn(async (input: unknown) =>
      String(input).includes('cursor=') ? json({}, 500) : json({ feed: [item('r1', 'Arroz')], nextCursor: 'C1' }),
    )
    vi.stubGlobal('fetch', fetchSpy)
    render(wrap(<FollowingFeed />))

    await retry()
    await wait(100)
    expect(fetchSpy).toHaveBeenCalledTimes(2) // página 1 + uma falha
  })

  it('Cozinheiros: falha no load-more para e oferece tentar de novo', async () => {
    let fail = true
    const fetchSpy = vi.fn(async () =>
      fail ? json({}, 500) : json({ cooks: [{ name: 'Bia', handle: 'bia', image: null }], nextCursor: null }),
    )
    vi.stubGlobal('fetch', fetchSpy)
    render(
      wrap(<CooksDiscovery initialCooks={[{ name: 'Ana', handle: 'ana', image: null, recipeCount: 1, recipes: [] }]} initialNextCursor="C1" locale="pt-BR" />),
    )

    const button = await retry()
    await wait(100)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Ana')).toBeInTheDocument()

    fail = false
    await userEvent.click(button)
    expect(await screen.findByText('Bia')).toBeInTheDocument()
    // O botão sumiu: o foco não pode cair no <body>.
    expect(document.activeElement).not.toBe(document.body)
  })

  it('Cozinheiros: falha na 1ª página mostra erro (não "ninguém por aqui") e tenta de novo', async () => {
    let fail = true
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        fail ? json({}, 500) : json({ cooks: [{ name: 'Bia', handle: 'bia', image: null }], nextCursor: null }),
      ),
    )
    render(wrap(<CooksDiscovery initialCooks={[]} initialNextCursor={null} locale="pt-BR" />))

    const button = await retry()
    expect(screen.queryByText(ptBR.descobrirCozinheiros.vazioLista)).not.toBeInTheDocument()
    fail = false
    await userEvent.click(button)
    expect(await screen.findByText('Bia')).toBeInTheDocument()
  })

  it('Cozinheiros: no celular os filtros abrem por um botão', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ cooks: [], nextCursor: null })))
    render(wrap(<CooksDiscovery initialCooks={[]} initialNextCursor={null} locale="pt-BR" />))

    const toggle = screen.getByRole('button', { name: ptBR.busca.filtros })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Italiana' }))
    expect(
      screen.getByRole('button', { name: ptBR.busca.filtrosContagem.replace('{count}', '1') }),
    ).toBeInTheDocument()
  })
})

function renderSearch() {
  return render(
    wrap(
      <HomeSearchProvider>
        <HomeSearchBar />
        <SearchExperience />
      </HomeSearchProvider>,
    ),
  )
}
const empty = { minhas: [], catalogo: [], comunidade: [] }

describe('busca manual na web que falha', () => {
  for (const [name, failure] of [
    ['resposta não ok', async () => json({}, 500)],
    ['rede caída', async () => Promise.reject(new TypeError('offline'))],
  ] as const) {
    it(`${name}: avisa e deixa tentar de novo (não fica em "Buscando…")`, async () => {
      session.current = logged
      let fail = true
      vi.stubGlobal(
        'fetch',
        vi.fn(async (input: unknown) => {
          const url = String(input)
          if (url.includes('/api/discovery/web')) {
            return fail
              ? failure()
              : json({ results: [{ title: 'Pudim da web', url: 'https://x.test/p', sourceName: 'X' }] })
          }
          return json({ ...empty, cooks: [] })
        }),
      )
      window.history.replaceState(null, '', '/?q=pudim')
      renderSearch()

      await userEvent.click(
        await screen.findByRole('button', { name: ptBR.busca.buscar }, { timeout: 2000 }),
      )
      expect(await screen.findByText(ptBR.busca.webManualErro)).toBeInTheDocument()
      expect(screen.queryByText(ptBR.busca.webManualBuscando)).not.toBeInTheDocument()

      fail = false
      await userEvent.click(await retry())
      expect(await screen.findByText('Pudim da web')).toBeInTheDocument()
    })
  }
})

describe('#661 — vazio para visitante', () => {
  it('oferece criar conta (e entrar) nos dois cartões, voltando ao que a pessoa queria', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ ...empty, cooks: [] })))
    window.history.replaceState(null, '', '/?q=pudim')
    renderSearch()

    const region = await screen.findByRole('region', { name: ptBR.busca.vazioTitulo }, { timeout: 2000 })
    const href = (name: string) => within(region).getByRole('link', { name }).getAttribute('href')
    await waitFor(() => expect(href(ptBR.auth.criarConta)).toBe(`/pt-BR/sign-up?returnTo=${encodeURIComponent('/create?q=pudim')}`))
    expect(href(ptBR.nav.signIn)).toBe(`/pt-BR/sign-in?returnTo=${encodeURIComponent('/create?q=pudim')}`)
    expect(href(ptBR.busca.webCriarContaBotao)).toBe(`/pt-BR/sign-up?returnTo=${encodeURIComponent('/?q=pudim')}`)
    expect(href(ptBR.busca.webEntrarBotao)).toBe(`/pt-BR/sign-in?returnTo=${encodeURIComponent('/?q=pudim')}`)
  })
})
