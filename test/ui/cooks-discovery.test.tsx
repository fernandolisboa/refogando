import { describe, it, expect, vi, beforeEach, afterEach, beforeAll } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import type { ReactNode } from 'react'

vi.mock('next/link', () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={typeof href === 'string' ? href : '#'} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('next/navigation', () => ({ usePathname: () => '/pt-BR/cooks' }))

const authMock = vi.hoisted(() => {
  const anon = { data: null, error: null, isPending: false, isRefetching: false, refetch: () => {} }
  return { anon, current: anon as unknown }
})
vi.mock('@/lib/auth-client', () => ({
  useSession: () => authMock.current,
  signOut: vi.fn(),
}))

import { LocaleProvider } from '@/i18n/provider'
import { CozinhaVocabProvider } from '@/components/i18n/cozinha-vocab-provider'
import { CooksDiscovery } from '@/components/recipe/cooks-discovery'
import { forgetConfirmedVisitor } from '@/lib/use-account-view'
import { ptBR } from '@/i18n/messages/pt-BR'

// jsdom não tem IntersectionObserver (scroll infinito) — stub inerte que só GUARDA o callback do observer
// VIVO (o teste de load-more o dispara à mão). Ele nasce num efeito, que pode rodar DEPOIS de os cartões
// aparecerem: quem dispara espera `ioCallback` existir, senão o disparo cai no vazio.
let ioCallback: ((entries: { isIntersecting: boolean }[]) => void) | null = null
beforeAll(() => {
  class IO {
    constructor(cb: (entries: { isIntersecting: boolean }[]) => void) {
      ioCallback = cb
    }
    observe() {}
    unobserve() {}
    disconnect() {
      ioCallback = null
    }
  }
  // @ts-expect-error stub de teste
  global.IntersectionObserver = IO
})

const seedCook = (handle: string) => ({
  name: `Cook ${handle}`,
  handle,
  image: null,
  recipeCount: 2,
  recipes: [],
})

function renderDiscovery() {
  return render(
    <LocaleProvider initialLocale="pt-BR">
      <CozinhaVocabProvider value={[{ value: 'italiana', label: 'Italiana' }]}>
        <CooksDiscovery
          initialCooks={[seedCook('seed-a'), seedCook('seed-b')]}
          initialNextCursor={null}
          locale="pt-BR"
        />
      </CozinhaVocabProvider>
    </LocaleProvider>,
  )
}

const authedSession = {
  data: { user: { id: 'u1' } },
  error: null,
  isPending: false,
  isRefetching: false,
  refetch: () => {},
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
/** O cartão inteiro de um cozinheiro (o `<li>` da lista da ilha) — escopo pro `within`. */
const cardOf = (name: string) => screen.getByText(name).closest('li')!

beforeEach(() => {
  ioCallback = null
  authMock.current = authMock.anon
  vi.restoreAllMocks()
})
afterEach(() => vi.restoreAllMocks())

describe('CooksDiscovery (#308)', () => {
  it('anon: mostra o SEED (sem fetch no mount), h1, busca e faceta de cozinha', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch')
    renderDiscovery()
    expect(screen.getByRole('heading', { level: 1, name: ptBR.descobrirCozinheiros.titulo })).toBeInTheDocument()
    expect(screen.getByText('Cook seed-a')).toBeInTheDocument()
    expect(screen.getByText('Cook seed-b')).toBeInTheDocument()
    // faceta de cozinha (multi)
    expect(screen.getByText(ptBR.descobrirCozinheiros.cozinhaLabel)).toBeInTheDocument()
    // estado-seed (recs/global/anon) ⇒ NÃO busca no mount
    await new Promise((r) => setTimeout(r, 50))
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('sessão que falhou: cartões sem "Seguir" (nem link pro login) e um aviso com nova tentativa', () => {
    forgetConfirmedVisitor()
    authMock.current = { ...authMock.anon, error: { status: 0 } }
    renderDiscovery()
    expect(screen.getByText('Cook seed-a')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: ptBR.cozinheirosSugeridos.seguir })).toBeNull()
    expect(screen.queryByRole('button', { name: ptBR.cozinheirosSugeridos.seguir })).toBeNull()
    expect(screen.getByRole('alert')).toHaveTextContent(ptBR.system.contaNaoVerificada)
  })

  it('nova tentativa em voo (volta a pending) não traz o "Seguir" que leva ao login', () => {
    forgetConfirmedVisitor()
    authMock.current = { ...authMock.anon, error: { status: 0 } }
    // Elemento novo a cada vez: o mesmo objeto não re-renderizaria.
    const tela = () => (
      <LocaleProvider initialLocale="pt-BR">
        <CozinhaVocabProvider value={[]}>
          <CooksDiscovery initialCooks={[seedCook('seed-a')]} initialNextCursor={null} locale="pt-BR" />
        </CozinhaVocabProvider>
      </LocaleProvider>
    )
    const { rerender } = render(tela())
    authMock.current = { ...authMock.anon, isPending: true }
    rerender(tela())
    expect(screen.getByRole('status')).toHaveTextContent(ptBR.system.loading)
    expect(screen.queryByRole('link', { name: ptBR.cozinheirosSugeridos.seguir })).toBeNull()
  })

  it('digitar ≥3 chars dispara a busca e troca os resultados', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ cooks: [{ name: 'Achado', handle: 'achado', image: null }], nextCursor: null }), {
        status: 200,
      }),
    )
    const user = userEvent.setup()
    renderDiscovery()
    await user.type(screen.getByLabelText(ptBR.descobrirCozinheiros.buscarLabel), 'alfredo')
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled(), { timeout: 1500 })
    const url = String(fetchSpy.mock.calls[0]?.[0])
    expect(url).toContain('/api/search/cooks')
    expect(url).toContain('q=alfredo')
    await waitFor(() => expect(screen.getByText('Achado')).toBeInTheDocument())
    expect(screen.queryByText('Cook seed-a')).not.toBeInTheDocument() // seed trocado pelos resultados
  })

  it('busca sem resultado mostra o empty state de busca', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ cooks: [], nextCursor: null }), { status: 200 }),
    )
    const user = userEvent.setup()
    renderDiscovery()
    await user.type(screen.getByLabelText(ptBR.descobrirCozinheiros.buscarLabel), 'zzzz')
    await waitFor(() => expect(screen.getByText(ptBR.descobrirCozinheiros.vazioBusca)).toBeInTheDocument(), {
      timeout: 1500,
    })
  })

  it('logado: a página personalizada troca o seed e o já-seguido nasce "Seguindo"', async () => {
    authMock.current = authedSession
    const fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          cooks: [
            { ...seedCook('seed-a'), following: true },
            { ...seedCook('seed-b'), following: false },
          ],
          nextCursor: null,
        }),
        { status: 200 },
      ),
    )
    renderDiscovery()
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled())
    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain('/api/cooks')
    // MESMO handle do seed: sem remontar o botão, o toggle ficaria preso no "Seguir" do seed.
    await waitFor(() =>
      expect(
        within(cardOf('Cook seed-a')).getByRole('button', { name: ptBR.cozinheirosSugeridos.seguindo }),
      ).toHaveAttribute('aria-pressed', 'true'),
    )
    expect(
      within(cardOf('Cook seed-b')).getByRole('button', { name: ptBR.cozinheirosSugeridos.seguir }),
    ).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByText(ptBR.descobrirCozinheiros.vazioLista)).not.toBeInTheDocument()
  })

  it('anon: "Seguir" do cartão é um LINK pro sign-in com returnTo (bounce, não toggle)', () => {
    renderDiscovery()
    const seguir = within(cardOf('Cook seed-a')).getByRole('link', { name: ptBR.cozinheirosSugeridos.seguir })
    expect(seguir).toHaveAttribute('href', expect.stringContaining('/sign-in?returnTo='))
    expect(seguir.getAttribute('href')).toContain(encodeURIComponent('/pt-BR/cooks'))
  })
})

describe('CooksDiscovery — "Seguindo" na busca logada (#588)', () => {
  const searchCook = (handle: string) => ({ name: `Achado ${handle}`, handle, image: null })

  it('logado + busca: pede o status SÓ dos handles da página e marca Seguindo / esconde o botão no próprio', async () => {
    authMock.current = authedSession
    // mockImplementation por URL: cada chamada ganha um Response NOVO (mockResolvedValue reusaria o mesmo
    // corpo e o 2º `.json()` quebraria).
    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.startsWith('/api/search/cooks')) {
        return json({ cooks: [searchCook('ana'), searchCook('beto'), searchCook('eu')], nextCursor: null })
      }
      if (url === '/api/me/following/status') return json({ following: ['ana'], self: 'eu' })
      return json({ cooks: [seedCook('seed-a')], nextCursor: null }) // /api/cooks (recs logado)
    })
    const user = userEvent.setup()
    renderDiscovery()
    await user.type(screen.getByLabelText(ptBR.descobrirCozinheiros.buscarLabel), 'achado')

    await waitFor(
      () =>
        expect(within(cardOf('Achado ana')).getByRole('button', { name: ptBR.cozinheirosSugeridos.seguindo })).toHaveAttribute(
          'aria-pressed',
          'true',
        ),
      { timeout: 1500 },
    )
    expect(within(cardOf('Achado beto')).getByRole('button', { name: ptBR.cozinheirosSugeridos.seguir })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(within(cardOf('Achado eu')).queryByRole('button')).not.toBeInTheDocument()

    // A busca segue cookie-free; o status vai com cookie, por POST, com os handles da página no corpo.
    const searchCall = fetchSpy.mock.calls.find(([u]) => String(u).startsWith('/api/search/cooks'))!
    expect(searchCall[1]).toMatchObject({ credentials: 'omit' })
    const statusCalls = fetchSpy.mock.calls.filter(([u]) => String(u) === '/api/me/following/status')
    expect(statusCalls).toHaveLength(1)
    expect(statusCalls[0][1]).toMatchObject({ method: 'POST', credentials: 'include' })
    expect(JSON.parse(String(statusCalls[0][1]?.body))).toEqual({ handles: ['ana', 'beto', 'eu'] })
  })

  it('load-more: pede o status só da página nova e NÃO zera o Seguindo da página anterior', async () => {
    authMock.current = authedSession
    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.startsWith('/api/search/cooks')) {
        return url.includes('cursor=c1')
          ? json({ cooks: [searchCook('beto')], nextCursor: null })
          : json({ cooks: [searchCook('ana')], nextCursor: 'c1' })
      }
      if (url === '/api/me/following/status') {
        const { handles } = JSON.parse(String(init?.body)) as { handles: string[] }
        return json({ following: handles, self: null }) // segue todo mundo que perguntarem
      }
      return json({ cooks: [], nextCursor: null })
    })
    const user = userEvent.setup()
    renderDiscovery()
    await user.type(screen.getByLabelText(ptBR.descobrirCozinheiros.buscarLabel), 'achado')
    await waitFor(
      () => expect(within(cardOf('Achado ana')).getByRole('button', { name: ptBR.cozinheirosSugeridos.seguindo })).toBeInTheDocument(),
      { timeout: 1500 },
    )

    await waitFor(() => expect(ioCallback).not.toBeNull())
    ioCallback!([{ isIntersecting: true }])
    await waitFor(() =>
      expect(within(cardOf('Achado beto')).getByRole('button', { name: ptBR.cozinheirosSugeridos.seguindo })).toBeInTheDocument(),
    )
    expect(within(cardOf('Achado ana')).getByRole('button', { name: ptBR.cozinheirosSugeridos.seguindo })).toBeInTheDocument()
    const bodies = fetchSpy.mock.calls
      .filter(([u]) => String(u) === '/api/me/following/status')
      .map(([, i]) => JSON.parse(String(i?.body)) as { handles: string[] })
    expect(bodies).toEqual([{ handles: ['ana'] }, { handles: ['beto'] }])
  })

  it('falha do status ⇒ silenciosa: o cartão fica "Seguir"', async () => {
    authMock.current = authedSession
    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.startsWith('/api/search/cooks')) return json({ cooks: [searchCook('ana')], nextCursor: null })
      if (url === '/api/me/following/status') return json({ error: 'x' }, 500)
      return json({ cooks: [], nextCursor: null })
    })
    const user = userEvent.setup()
    renderDiscovery()
    await user.type(screen.getByLabelText(ptBR.descobrirCozinheiros.buscarLabel), 'achado')
    await waitFor(() => expect(screen.getByText('Achado ana')).toBeInTheDocument(), { timeout: 1500 })
    await waitFor(() =>
      expect(fetchSpy.mock.calls.some(([u]) => String(u) === '/api/me/following/status')).toBe(true),
    )
    expect(within(cardOf('Achado ana')).getByRole('button', { name: ptBR.cozinheirosSugeridos.seguir })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('anônimo na busca ⇒ NÃO pede status (só a busca cookie-free)', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(async () =>
      json({ cooks: [searchCook('ana')], nextCursor: null }),
    )
    const user = userEvent.setup()
    renderDiscovery()
    await user.type(screen.getByLabelText(ptBR.descobrirCozinheiros.buscarLabel), 'achado')
    await waitFor(() => expect(screen.getByText('Achado ana')).toBeInTheDocument(), { timeout: 1500 })
    expect(fetchSpy.mock.calls.every(([u]) => String(u).startsWith('/api/search/cooks'))).toBe(true)
  })
})
