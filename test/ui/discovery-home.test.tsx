import { describe, it, expect, vi, afterEach, beforeEach, type MockInstance } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import type { ReactNode } from 'react'
import type { SearchResponse, SearchResult } from '@/domain/recipe-search-read'

/**
 * Home-Descoberta inline (#236, ADR-0020) — "a Descoberta é a home": o `SearchExperience` em REPOUSO
 * mostra o feed SSR SEEDADO (o crawler já o viu; o cliente o reflete) e a Busca refina INLINE a MESMA
 * superfície (não é tela separada). Ao buscar/filtrar, o estado vai pra URL (`history.replaceState`) →
 * recarregar com `?q=`/faceta cai no `noindex` do `generateMetadata`. Sem critério, a URL volta a
 * `/{locale}` (repouso) e o feed seeded reaparece.
 *
 * Seam jsdom (sem browser/Postgres). `fetch` mockado no shape REAL de `SearchResponse`; spy em
 * `window.history.replaceState` pra capturar a reflexão da URL.
 */

vi.mock('next/link', () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={typeof href === 'string' ? href : '#'} {...rest}>
      {children}
    </a>
  ),
}))

let historyReplace: MockInstance<History['replaceState']>
const routerPush = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: routerPush, replace: vi.fn() }),
  usePathname: () => '/',
}))

type SessionState = {
  data: unknown
  error: unknown
  isPending: boolean
  isRefetching: boolean
  refetch: () => void
}
let sessionState: SessionState
vi.mock('@/lib/auth-client', () => ({
  useSession: () => sessionState,
}))
function anon(): SessionState {
  return { data: null, error: null, isPending: false, isRefetching: false, refetch: vi.fn() }
}

import { LocaleProvider } from '@/i18n/provider'
import { ptBR } from '@/i18n/messages/pt-BR'
import { SearchExperience } from '@/components/recipe/search-experience'
import { HomeSearchProvider } from '@/components/recipe/home-search-context'
import { HomeSearchBar } from '@/components/recipe/home-search-bar'

const MF = ptBR.feed

/** Item de feed seeded (SSR) no shape de SearchResult. */
function feedItem(recipeId: string, displayedTitle: string, slug?: string): SearchResult {
  return {
    recipeId,
    displayedTitle,
    origin: 'catalog',
    autoTranslationSignal: false,
    isOwn: false,
    ...(slug ? { slug } : {}),
  }
}

function renderHome(
  over: {
    initialFeed?: SearchResult[]
    initialNextCursor?: string | null
    highlight?: ReactNode
  } = {},
) {
  return render(
    <LocaleProvider initialLocale="pt-BR">
      <HomeSearchProvider>
        <HomeSearchBar />
        <SearchExperience
          home
          initialFeed={over.initialFeed ?? []}
          initialNextCursor={over.initialNextCursor ?? null}
          highlight={over.highlight}
        />
      </HomeSearchProvider>
    </LocaleProvider>,
  )
}

function stubFetchOk(body: SearchResponse) {
  const fetchMock = vi.fn(async () => ({ ok: true, json: async () => body })) as unknown as typeof fetch
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock as unknown as ReturnType<typeof vi.fn>
}

beforeEach(() => {
  sessionState = anon()
  // #236: a Busca reflete o estado na URL com `window.history.replaceState` (sem RSC da home a cada
  // tecla). O spy chama o original — a location muda de verdade, então o guard `target !== current` do
  // efeito casa como em produção. A URL de repouso entre testes vem do `beforeEach` de `test/ui/setup.ts`
  // (roda antes deste, então o reset não conta como reflexo).
  historyReplace = vi.spyOn(window.history, 'replaceState')
  routerPush.mockReset()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('SearchExperience como home-Descoberta (#236)', () => {
  it('REPOUSO: monta com o feed SSR seeded visível (sem buscar nada)', async () => {
    renderHome({
      initialFeed: [feedItem('r1', 'Feijoada Seeded', 'feijoada-seeded'), feedItem('r2', 'Bolo Seeded', 'bolo-seeded')],
      initialNextCursor: null,
    })

    // O feed de repouso aparece SEM digitar nada (o crawler já o viu via SSR; o cliente o reflete).
    expect(screen.getByText('Feijoada Seeded')).toBeInTheDocument()
    expect(screen.getByText('Bolo Seeded')).toBeInTheDocument()
    // Link canônico por slug (#231).
    const fe = screen.getByText('Feijoada Seeded').closest('li')!
    expect(within(fe).getByRole('link')).toHaveAttribute('href', '/pt-BR/recipes/feijoada-seeded')
  })

  it('BUSCA INLINE: digitar reflete o termo na URL (history.replaceState com ?q=) — mesma superfície', async () => {
    stubFetchOk({ minhas: [], catalogo: [feedItem('r9', 'Resultado')], comunidade: [] })
    const user = userEvent.setup()
    renderHome({ initialFeed: [feedItem('r1', 'Feijoada Seeded')], initialNextCursor: null })

    await user.type(screen.getByRole('searchbox'), 'bolo')

    // O resultado da busca aparece (refino na MESMA tela)...
    await screen.findByText('Resultado')
    // ...e o estado foi refletido na URL (recarregar com ?q= cai no noindex do generateMetadata).
    const replaceCalls = historyReplace.mock.calls.map((c) => String(c[2]))
    expect(replaceCalls.some((u) => u.includes('q=bolo'))).toBe(true)
  })

  it('LIMPAR a busca: a URL volta pro repouso (sem params) e o feed seeded reaparece', async () => {
    stubFetchOk({ minhas: [], catalogo: [feedItem('r9', 'Resultado')], comunidade: [] })
    const user = userEvent.setup()
    renderHome({ initialFeed: [feedItem('r1', 'Feijoada Seeded')], initialNextCursor: null })

    const box = screen.getByRole('searchbox')
    await user.type(box, 'bolo')
    await screen.findByText('Resultado')

    historyReplace.mockClear()
    await user.clear(box)

    // De volta ao repouso: o feed seeded reaparece e a URL não carrega mais ?q=.
    await screen.findByText('Feijoada Seeded')
    const replaceCalls = historyReplace.mock.calls.map((c) => String(c[2]))
    // A última reflexão de URL NÃO tem o termo de busca (voltou ao repouso `/pt-BR`).
    expect(replaceCalls.at(-1) ?? '').not.toContain('q=bolo')
  })

  it('VOLTA com ?q= (returnTo do "Entrar para buscar", reload): semeia o termo, busca e mantém o ?q= na URL', async () => {
    const fetchMock = stubFetchOk({ minhas: [], catalogo: [feedItem('r9', 'Resultado')], comunidade: [] })
    window.history.replaceState(null, '', '/?q=feijoada')
    historyReplace.mockClear() // a semeadura acima é do teste, não um reflexo da Busca
    renderHome({ initialFeed: [feedItem('r1', 'Feijoada Seeded')], initialNextCursor: null })

    // O termo chega na pílula e a busca roda com ele (sem a pessoa redigitar). A semeadura vem um tick
    // depois da montagem, e a pílula já existe antes dela: espera o VALOR, não o campo.
    const box = screen.getByRole('searchbox')
    await waitFor(() => expect(box).toHaveValue('feijoada'))
    await screen.findByText('Resultado')
    const searched = fetchMock.mock.calls.map((c) => String(c[0]))
    expect(searched.some((u) => u.includes('q=feijoada'))).toBe(true)
    // O reflexo da montagem (que ainda via q='') NÃO apagou o ?q= da URL.
    // Só os que trocam a URL (a marca do voltar regrava o state sem URL).
    const replaceCalls = historyReplace.mock.calls.filter((c) => c[2] !== undefined).map((c) => String(c[2]))
    expect(replaceCalls.every((u) => u.includes('q=feijoada'))).toBe(true)
    expect(window.location.search).toContain('q=feijoada')
  })

  it('sem ?q= na URL: monta no repouso como antes (nada semeado, nenhuma busca)', async () => {
    const fetchMock = stubFetchOk({ minhas: [], catalogo: [], comunidade: [] })
    renderHome({ initialFeed: [feedItem('r1', 'Feijoada Seeded')], initialNextCursor: null })

    expect(screen.getByRole('searchbox')).toHaveValue('')
    expect(screen.getByText('Feijoada Seeded')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('/api/search'))).toBe(false)
  })

  it('× DEVOLVE o foco ao input ao limpar (não dropa pro <body>; WCAG 2.4.3)', async () => {
    stubFetchOk({ minhas: [], catalogo: [], comunidade: [] })
    const user = userEvent.setup()
    renderHome({ initialFeed: [feedItem('r1', 'Feijoada Seeded')], initialNextCursor: null })

    const box = screen.getByRole('searchbox')
    await user.type(box, 'bolo')
    // O × (HomeSearchBar) só aparece com termo; clicar limpa E devolve o foco ao input — senão o
    // botão se desmonta e o foco cairia no <body> (perdendo o lugar do teclado/leitor de tela).
    await user.click(screen.getByRole('button', { name: ptBR.busca.limparBusca }))
    expect(box).toHaveValue('')
    expect(box).toHaveFocus()
  })

  it('feed seeded VAZIO em repouso: mostra o estado neutro do feed (sem erro)', async () => {
    renderHome({ initialFeed: [], initialNextCursor: null })
    expect(screen.getByText(MF.vazio)).toBeInTheDocument()
    expect(screen.queryByText(ptBR.system.error)).not.toBeInTheDocument()
  })

  it('repouso seeded NÃO chama /api/search (sem critério) — espelha o early-return', async () => {
    const fetchMock = stubFetchOk({ minhas: [], catalogo: [], comunidade: [] })
    renderHome({ initialFeed: [feedItem('r1', 'Feijoada Seeded')], initialNextCursor: null })
    // Sem critério: nenhuma chamada à Busca (o feed veio do SSR).
    const searchCalls = fetchMock.mock.calls.filter((c) => String(c[0]).includes('/api/search'))
    expect(searchCalls.length).toBe(0)
    expect(screen.getByText('Feijoada Seeded')).toBeInTheDocument()
  })

  // #457: "Receita da semana" — o slot editorial (`highlight`) é server-montado e injetado como
  // prop; deve aparecer SÓ no repouso (acima do feed) e SUMIR assim que a Busca refina a superfície
  // (senão vazaria pro estado noindex e mudaria o conteúdo indexável ao buscar).
  it('REPOUSO: o slot highlight aparece acima do feed; some quando a Busca assume a superfície', async () => {
    stubFetchOk({ minhas: [], catalogo: [feedItem('r9', 'Resultado da Busca')], comunidade: [] })
    const user = userEvent.setup()
    renderHome({
      initialFeed: [feedItem('r1', 'Feijoada Seeded')],
      initialNextCursor: null,
      highlight: <div>Receita Da Semana Destaque</div>,
    })

    // Repouso: o slot editorial está visível junto do feed seeded.
    expect(screen.getByText('Receita Da Semana Destaque')).toBeInTheDocument()
    expect(screen.getByText('Feijoada Seeded')).toBeInTheDocument()

    // Ao buscar, a Busca assume a superfície — o slot (e o feed de repouso) somem.
    await user.type(screen.getByRole('searchbox'), 'bolo')
    await screen.findByText('Resultado da Busca')
    expect(screen.queryByText('Receita Da Semana Destaque')).not.toBeInTheDocument()
    expect(screen.queryByText('Feijoada Seeded')).not.toBeInTheDocument()
  })
})
