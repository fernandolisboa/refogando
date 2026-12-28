import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, renderHook, act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import type { ReactNode } from 'react'
import type { SearchResult } from '@/domain/recipe-search-read'

/**
 * Voltar para a lista como estava e filtros relidos da URL (ADR-0066).
 *
 * "Voltar" aqui = desmontar e montar de novo SEM criar entrada no histórico (o `history.state` guarda a
 * marca da caixa); "abrir pelo logo/aba" = `pushState` antes de montar. O comportamento real do Next
 * (ordem de push × render × rolagem) é coberto no navegador pelo `e2e/specs/voltar-lista.spec.ts`.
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
import { SearchExperience } from '@/components/recipe/search-experience'
import { HomeSearchProvider } from '@/components/recipe/home-search-context'
import { HomeSearchBar } from '@/components/recipe/home-search-bar'
import { FollowingFeed } from '@/components/recipe/following-feed'
import { CooksDiscovery } from '@/components/recipe/cooks-discovery'
import { forgetReturnBoxes, RETURN_MARK } from '@/lib/use-return-box'
import { useFollowToggle } from '@/hooks/use-follow-toggle'
import {
  RestricoesPerfilProvider,
  useAtualizarRestricoesPerfil,
} from '@/components/profile/restricoes-perfil-provider'

const item = (recipeId: string, displayedTitle: string): SearchResult => ({
  recipeId,
  displayedTitle,
  origin: 'catalog',
  autoTranslationSignal: false,
  isOwn: false,
})

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

function stubFetch(handler: (url: URL, init?: RequestInit) => Response) {
  const spy = vi.fn(async (input: unknown, init?: RequestInit) =>
    handler(new URL(String(input), window.location.origin), init),
  )
  vi.stubGlobal('fetch', spy)
  return spy
}
const calls = (spy: ReturnType<typeof stubFetch>, path: string) =>
  spy.mock.calls.filter(([u]) => new URL(String(u), window.location.origin).pathname === path)

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

function withProviders(children: ReactNode) {
  return (
    <LocaleProvider initialLocale="pt-BR">
      <CozinhaVocabProvider value={[{ value: 'italiana', label: 'Italiana' }]}>{children}</CozinhaVocabProvider>
    </LocaleProvider>
  )
}

/** O provider do termo fica FORA da página (como no layout): sobrevive a sair e voltar. */
function Shell({ page }: { page: boolean }) {
  return (
    <HomeSearchProvider>
      <HomeSearchBar />
      {page ? (
        <SearchExperience home initialFeed={[item('r1', 'Arroz')]} initialNextCursor="C1" />
      ) : (
        <p>receita aberta</p>
      )}
    </HomeSearchProvider>
  )
}

function scrollPageTo(y: number) {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: y })
  window.dispatchEvent(new Event('scroll'))
}

beforeEach(() => {
  forgetReturnBoxes()
  window.sessionStorage.clear()
  window.history.replaceState(null, '', '/')
  session.current = anon
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('voltar à home', () => {
  const feedOk = () =>
    stubFetch(() => json({ feed: [item('r2', 'Bolo')], nextCursor: null }))

  async function loadTwoPages() {
    const view = render(withProviders(<Shell page />))
    await userEvent.click(screen.getByRole('button', { name: ptBR.feed.carregarMais }))
    await screen.findByText('Bolo')
    return view
  }

  it('devolve os itens carregados e a rolagem, sem buscar de novo', async () => {
    const fetchSpy = feedOk()
    const view = await loadTwoPages()
    scrollPageTo(900)

    view.rerender(withProviders(<Shell page={false} />))
    const scrollTo = vi.spyOn(window, 'scrollTo')
    view.rerender(withProviders(<Shell page />))

    expect(screen.getByText('Arroz')).toBeInTheDocument()
    expect(screen.getByText('Bolo')).toBeInTheDocument()
    expect(scrollTo).toHaveBeenCalledWith({ top: 900, behavior: 'instant' })
    expect(calls(fetchSpy, '/api/feed')).toHaveLength(1)
  })

  it('entrada NOVA no histórico (logo, aba) começa do zero', async () => {
    feedOk()
    const view = await loadTwoPages()
    view.rerender(withProviders(<Shell page={false} />))
    window.history.pushState(null, '', '/')
    const scrollTo = vi.spyOn(window, 'scrollTo')
    view.rerender(withProviders(<Shell page />))

    expect(screen.queryByText('Bolo')).not.toBeInTheDocument()
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('a rolagem da página para onde a pessoa foi não sobrescreve a da lista', async () => {
    feedOk()
    const view = await loadTwoPages()
    scrollPageTo(900)
    // O histórico já aponta para o destino enquanto a lista ainda está montada.
    window.history.pushState(null, '', '/pt-BR/recipes/x')
    scrollPageTo(0)
    view.rerender(withProviders(<Shell page={false} />))
    window.history.back()
    await wait(20)
    const scrollTo = vi.spyOn(window, 'scrollTo')
    view.rerender(withProviders(<Shell page />))
    expect(scrollTo).toHaveBeenCalledWith({ top: 900, behavior: 'instant' })
  })

  it('devolve a busca (termo e resultados) sem refazer o pedido', async () => {
    const fetchSpy = stubFetch((url) =>
      url.pathname === '/api/search'
        ? json({ minhas: [], catalogo: [item('s1', 'Pudim')], comunidade: [] })
        : json({ cooks: [], results: [] }),
    )
    const view = render(withProviders(<Shell page />))
    await userEvent.type(screen.getByRole('searchbox'), 'pudim')
    await screen.findByText('Pudim', {}, { timeout: 2000 })
    const before = calls(fetchSpy, '/api/search').length

    view.rerender(withProviders(<Shell page={false} />))
    view.rerender(withProviders(<Shell page />))

    expect(screen.getByText('Pudim')).toBeInTheDocument()
    expect(screen.getByRole('searchbox')).toHaveValue('pudim')
    await wait(450) // passa o debounce
    expect(calls(fetchSpy, '/api/search')).toHaveLength(before)
    expect(window.location.search).toBe('?q=pudim')
  })

  it('limpar a busca devolve o feed com o que já estava carregado', async () => {
    stubFetch((url) =>
      url.pathname === '/api/feed'
        ? json({ feed: [item('r2', 'Bolo')], nextCursor: null })
        : json({ minhas: [], catalogo: [item('s1', 'Pudim')], comunidade: [], cooks: [], results: [] }),
    )
    await loadTwoPages()
    await userEvent.type(screen.getByRole('searchbox'), 'pudim')
    await screen.findByText('Pudim', {}, { timeout: 2000 })
    await userEvent.clear(screen.getByRole('searchbox'))
    await screen.findByText('Bolo', {}, { timeout: 2000 })
  })
})

describe('filtros relidos da URL', () => {
  it('cozinha, categoria, restrição e ordem voltam e vão na busca; valor desconhecido é ignorado', async () => {
    const fetchSpy = stubFetch(() =>
      json({ minhas: [], catalogo: [item('s1', 'Pudim')], comunidade: [], cooks: [], results: [] }),
    )
    window.history.replaceState(
      null,
      '',
      '/?cozinha=italiana,marciana&categoria=sobremesa&restricao=vegano&sort=popularidade',
    )
    render(withProviders(<Shell page />))

    await screen.findByText('Pudim', {}, { timeout: 2000 })
    const sent = new URL(String(calls(fetchSpy, '/api/search').at(-1)?.[0]))
    expect(sent.searchParams.get('cozinha')).toBe('italiana')
    expect(sent.searchParams.get('categoria')).toBe('sobremesa')
    expect(sent.searchParams.get('restricao')).toBe('vegano')
    expect(sent.searchParams.get('sort')).toBe('popularidade')
    expect(screen.getByRole('checkbox', { name: 'Italiana' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: ptBR.categoriaLabel.sobremesa })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: ptBR.restricaoLabel.vegano })).toBeChecked()
    expect(window.location.search).toContain('categoria=sobremesa')
  })
})

describe('voltar em Seguindo e Cozinheiros', () => {
  it('Seguindo: volta com as páginas carregadas, sem refazer a 1ª', async () => {
    session.current = logged
    const fetchSpy = stubFetch((url) =>
      url.searchParams.has('cursor')
        ? json({ feed: [item('r2', 'Bolo')], nextCursor: null })
        : json({ feed: [item('r1', 'Arroz')], nextCursor: 'C1' }),
    )
    const view = render(withProviders(<FollowingFeed />))
    await userEvent.click(await screen.findByRole('button', { name: ptBR.feed.carregarMais }))
    await screen.findByText('Bolo')

    view.unmount()
    render(withProviders(<FollowingFeed />))

    expect(screen.getByText('Arroz')).toBeInTheDocument()
    expect(screen.getByText('Bolo')).toBeInTheDocument()
    await wait(30)
    expect(calls(fetchSpy, '/api/feed/following')).toHaveLength(2)
  })

  it('Cozinheiros: volta com o termo e os cartões; logado, só pergunta de novo quem segue', async () => {
    session.current = logged
    let follows = false
    const fetchSpy = stubFetch((url) => {
      if (url.pathname === '/api/search/cooks') {
        return json({ cooks: [{ name: 'Ana', handle: 'ana', image: null }], nextCursor: null })
      }
      if (url.pathname === '/api/me/following/status') return json({ following: follows ? ['ana'] : [], self: null })
      return json({ cooks: [], nextCursor: null })
    })
    const cooks = withProviders(<CooksDiscovery initialCooks={[]} initialNextCursor={null} locale="pt-BR" />)
    const view = render(cooks)
    await userEvent.type(screen.getByLabelText(ptBR.descobrirCozinheiros.buscarLabel), 'ana')
    await screen.findByText('Ana', {}, { timeout: 2000 })
    await userEvent.click(screen.getByRole('button', { name: ptBR.busca.filtros }))
    const before = calls(fetchSpy, '/api/search/cooks').length

    view.unmount()
    follows = true // seguiu no perfil que abriu
    render(cooks)

    expect(screen.getByLabelText(ptBR.descobrirCozinheiros.buscarLabel)).toHaveValue('ana')
    expect(screen.getByRole('button', { name: ptBR.busca.filtros })).toHaveAttribute('aria-expanded', 'true')
    const card = screen.getByText('Ana').closest('li')!
    await within(card).findByRole('button', { name: ptBR.cozinheirosSugeridos.seguindo })
    await wait(400)
    expect(calls(fetchSpy, '/api/search/cooks')).toHaveLength(before)
  })
})

describe('o que a volta não reaproveita', () => {
  const nothingElse = { cooks: [], results: [] }
  const found = (title: string) => ({ minhas: [], catalogo: [item('s1', title)], comunidade: [], ...nothingElse })

  async function loadSecondPage() {
    await userEvent.click(screen.getByRole('button', { name: ptBR.feed.carregarMais }))
    await screen.findByText('Bolo')
  }
  const feed = () => stubFetch(() => json({ feed: [item('r2', 'Bolo')], nextCursor: null }))

  it('lista esquecida começa do zero, e a marca órfã não impede a próxima volta', async () => {
    feed()
    const view = render(withProviders(<Shell page />))
    await loadSecondPage()
    view.rerender(withProviders(<Shell page={false} />))
    forgetReturnBoxes('home:')
    view.rerender(withProviders(<Shell page />))
    expect(screen.queryByText('Bolo')).not.toBeInTheDocument()

    await loadSecondPage()
    view.rerender(withProviders(<Shell page={false} />))
    view.rerender(withProviders(<Shell page />))
    expect(screen.getByText('Bolo')).toBeInTheDocument()
  })

  it('entrada criada por `#âncora` fica com o state nulo (senão o Next recarrega no voltar)', () => {
    feed()
    window.history.pushState(null, '', '/#conteudo')
    render(withProviders(<Shell page />))
    scrollPageTo(300)
    expect(window.history.state?.[RETURN_MARK]).toBeUndefined()
    expect(window.history.state).toBeNull()
  })

  it('salvar as restrições do perfil esquece a busca guardada', async () => {
    session.current = logged
    const fetchSpy = stubFetch((url) =>
      url.pathname === '/api/me/restricoes'
        ? json({ restricoes: [] })
        : url.pathname === '/api/search'
          ? json(found('Pudim'))
          : json(nothingElse),
    )
    function Perfil() {
      const save = useAtualizarRestricoesPerfil()
      return <button onClick={() => save([])}>salvar perfil</button>
    }
    const tree = (page: boolean) =>
      withProviders(
        <RestricoesPerfilProvider>
          <Shell page={page} />
          {!page && <Perfil />}
        </RestricoesPerfilProvider>,
      )
    const view = render(tree(true))
    await userEvent.type(screen.getByRole('searchbox'), 'pudim')
    await screen.findByText('Pudim', {}, { timeout: 2000 })
    const before = calls(fetchSpy, '/api/search').length

    view.rerender(tree(false))
    await userEvent.click(screen.getByRole('button', { name: 'salvar perfil' }))
    view.rerender(tree(true))

    await wait(450)
    expect(calls(fetchSpy, '/api/search').length).toBeGreaterThan(before)
  })

  it('"Mostrar tudo" escolhido depois vale também na busca devolvida', async () => {
    session.current = logged
    const fetchSpy = stubFetch((url) =>
      url.pathname === '/api/me/restricoes'
        ? json({ restricoes: ['vegano'] })
        : url.pathname === '/api/search'
          ? json(found('Pudim'))
          : json(nothingElse),
    )
    const tree = (page: boolean) =>
      withProviders(
        <RestricoesPerfilProvider>
          <Shell page={page} />
        </RestricoesPerfilProvider>,
      )
    const lastSearch = () => new URL(String(calls(fetchSpy, '/api/search').at(-1)?.[0]))
    const view = render(tree(true))
    await userEvent.type(screen.getByRole('searchbox'), 'pudim')
    await screen.findByText('Pudim', {}, { timeout: 2000 })
    await wait(450)
    expect(lastSearch().searchParams.get('restricaoPerfil')).toBe('1')

    view.rerender(tree(false))
    window.sessionStorage.setItem('refogando.busca.semRestricoesPerfil', '1')
    view.rerender(tree(true))

    await wait(450)
    expect(lastSearch().searchParams.has('restricaoPerfil')).toBe(false)
  })

  it('busca devolvida para outra conta é refeita', async () => {
    session.current = logged
    const fetchSpy = stubFetch((url) => (url.pathname === '/api/search' ? json(found('Pudim')) : json(nothingElse)))
    const view = render(withProviders(<Shell page />))
    await userEvent.type(screen.getByRole('searchbox'), 'pudim')
    await screen.findByText('Pudim', {}, { timeout: 2000 })
    const before = calls(fetchSpy, '/api/search').length

    view.rerender(withProviders(<Shell page={false} />))
    session.current = { ...logged, data: { user: { id: 'u2' } } }
    view.rerender(withProviders(<Shell page />))

    await wait(450)
    expect(calls(fetchSpy, '/api/search').length).toBeGreaterThan(before)
  })

  it('busca na web cortada pela saída: na volta o gatilho manual aparece, sem gastar outra', async () => {
    session.current = logged
    const fetchSpy = vi.fn(async (input: unknown) => {
      const url = String(input)
      if (url.includes('/api/discovery/web')) return new Promise<Response>(() => {})
      return json(url.includes('/api/search') ? found('Pudim') : nothingElse)
    })
    vi.stubGlobal('fetch', fetchSpy)
    const webCalls = () => fetchSpy.mock.calls.filter(([u]) => String(u).includes('/api/discovery/web'))
    const view = render(withProviders(<Shell page />))
    await userEvent.type(screen.getByRole('searchbox'), 'pudim')
    await screen.findByText('Pudim', {}, { timeout: 2000 })
    await wait(450)
    const before = webCalls().length
    expect(before).toBeGreaterThan(0)

    view.rerender(withProviders(<Shell page={false} />))
    view.rerender(withProviders(<Shell page />))

    expect(await screen.findByRole('button', { name: ptBR.busca.webManualCta })).toBeEnabled()
    expect(webCalls()).toHaveLength(before)
  })

  it('busca vazia devolvida oferece a web uma vez só', async () => {
    session.current = logged
    stubFetch((url) => json(url.pathname === '/api/search' ? { minhas: [], catalogo: [], comunidade: [] } : nothingElse))
    const view = render(withProviders(<Shell page />))
    await userEvent.type(screen.getByRole('searchbox'), 'xyzzy')
    await screen.findByText(ptBR.busca.vazioWebTitulo, {}, { timeout: 2000 })

    view.rerender(withProviders(<Shell page={false} />))
    view.rerender(withProviders(<Shell page />))

    expect(screen.getByText(ptBR.busca.vazioWebTitulo)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: ptBR.busca.webManualCta })).not.toBeInTheDocument()
  })

  it('os links da web que já estavam na tela voltam sem gastar outra busca na web', async () => {
    session.current = logged
    const fetchSpy = stubFetch((url) =>
      url.pathname === '/api/discovery/web'
        ? json({ results: [{ title: 'Pudim da web', url: 'https://x.test/p', sourceName: 'X' }] })
        : url.pathname === '/api/search'
          ? json(found('Pudim'))
          : json(nothingElse),
    )
    const view = render(withProviders(<Shell page />))
    await userEvent.type(screen.getByRole('searchbox'), 'pudim')
    await screen.findByText('Pudim da web', {}, { timeout: 2000 })
    const before = calls(fetchSpy, '/api/discovery/web').length

    view.rerender(withProviders(<Shell page={false} />))
    view.rerender(withProviders(<Shell page />))

    await wait(450)
    expect(screen.getByText('Pudim da web')).toBeInTheDocument()
    expect(calls(fetchSpy, '/api/discovery/web')).toHaveLength(before)
  })

  it('seguir alguém faz o Seguindo buscar de novo', async () => {
    session.current = logged
    const fetchSpy = stubFetch((url) =>
      url.pathname === '/api/feed/following'
        ? json({ feed: [item('r1', 'Arroz')], nextCursor: null })
        : json({ isFollowing: true, followerCount: 1 }),
    )
    const view = render(withProviders(<FollowingFeed />))
    await screen.findByText('Arroz')
    view.unmount()

    const { result } = renderHook(() => useFollowToggle({ handle: 'ana' }))
    await act(async () => {
      await result.current.toggle()
    })
    render(withProviders(<FollowingFeed />))

    await screen.findByText('Arroz')
    expect(calls(fetchSpy, '/api/feed/following')).toHaveLength(2)
  })
})
