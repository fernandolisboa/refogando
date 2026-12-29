import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import type { ReactNode } from 'react'

/**
 * Teste jsdom do Cardápio da semana (`MealPlanWeekView`, ADR-0035). "Hoje" vem de `localTodayIso()`
 * (relógio do NAVEGADOR — dec.2): fixamos o relógio com `vi.setSystemTime` (sem fake timers, só o
 * `Date` é congelado — `setTimeout` do effect deferido e do userEvent seguem reais). Quarta
 * 2026-09-30 ⇒ semana 2026-09-28 (segunda) → 2026-10-04 (domingo).
 *
 * `fetch` roteado por URL/método no shape real das rotas: `GET /api/me/meal-plan?from&to&locale`,
 * `PATCH`/`DELETE /api/me/meal-plan/entries/[id]`. `next/navigation` mockado com `router.replace`
 * espião e `useSearchParams` controlável (a semana visível mora em `?semana=`).
 */

vi.mock('next/link', () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={typeof href === 'string' ? href : '#'} {...rest}>
      {children}
    </a>
  ),
}))

const nav = vi.hoisted(() => ({
  search: '' as string,
  replace: null as unknown as (...args: unknown[]) => void,
}))
vi.mock('next/navigation', () => ({
  usePathname: () => '/pt-BR/me/meal-plan',
  useRouter: () => ({ push: vi.fn(), replace: nav.replace, refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}))

const authMock = vi.hoisted(() => ({
  session: { data: null as unknown, isPending: false, error: null as unknown },
}))
vi.mock('@/lib/auth-client', () => ({
  useSession: () => authMock.session,
}))

function setSession(state: 'logged-in' | 'anon' | 'pending') {
  authMock.session =
    state === 'logged-in'
      ? { data: { user: { id: 'u1' } }, isPending: false, error: null }
      : state === 'anon'
        ? { data: null, isPending: false, error: null }
        : { data: null, isPending: true, error: null }
}

import { LocaleProvider } from '@/i18n/provider'
import { ptBR } from '@/i18n/messages/pt-BR'
import { MealPlanWeekView, type MealPlanEntry } from '@/components/meal-plan/meal-plan-week-view'

const M = ptBR.cardapio
const TODAY = '2026-09-30'
const WEEK = ['2026-09-28', '2026-09-29', '2026-09-30', '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04']

function entry(over: Partial<MealPlanEntry> = {}): MealPlanEntry {
  return {
    id: 'e1',
    day: TODAY,
    slot: 'jantar',
    porcoes: null,
    createdAt: '2026-09-27T10:00:00.000Z',
    note: null,
    recipe: { id: 'r1', name: 'Feijoada', slug: 'feijoada', porcoes: 4 },
    ...over,
  }
}

type FetchResult = { status: number; body: unknown }
type Call = { url: URL; method: string; body: unknown }

function mockFetch(opts: {
  entries?: MealPlanEntry[] | (() => MealPlanEntry[])
  /** Segura cada GET da semana até a promessa resolver (pra observar o carregamento). */
  loadGate?: () => Promise<void>
  patch?: FetchResult
  /** Segura cada PATCH até a promessa resolver (pra observar requisições em voo). */
  patchGate?: () => Promise<void>
  del?: FetchResult
  /** Segura o DELETE até a promessa resolver. */
  delGate?: () => Promise<void>
  /** `POST /api/me/meal-plan/entries` (o "Desfazer" do tirar). */
  add?: FetchResult
  copy?: FetchResult
  cooked?: FetchResult
  restore?: FetchResult
  /** Segura o "Desfazer" até a promessa resolver (pra observar o desfazer em voo). */
  restoreGate?: () => Promise<void>
}) {
  const calls: Call[] = []
  const impl = vi.fn(async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost')
    const method = init?.method ?? 'GET'
    calls.push({ url, method, body: init?.body != null ? JSON.parse(String(init.body)) : undefined })
    let r: FetchResult = { status: 404, body: {} }
    if (url.pathname === '/api/me/meal-plan' && method === 'GET') {
      if (opts.loadGate) await opts.loadGate()
      const entries = typeof opts.entries === 'function' ? opts.entries() : (opts.entries ?? [])
      r = { status: 200, body: { entries } }
    } else if (url.pathname.endsWith('/cooked') && method === 'POST') {
      r = opts.cooked ?? { status: 200, body: { ok: true, removed: [], keptBasics: [] } }
    } else if (url.pathname === '/api/me/pantry/restore' && method === 'POST') {
      if (opts.restoreGate) await opts.restoreGate()
      r = opts.restore ?? { status: 200, body: { ok: true, added: [], existing: 0 } }
    } else if (url.pathname.startsWith('/api/me/meal-plan/entries/') && method === 'PATCH') {
      if (opts.patchGate) await opts.patchGate()
      r = opts.patch ?? { status: 200, body: { ok: true } }
    } else if (url.pathname.startsWith('/api/me/meal-plan/entries/') && method === 'DELETE') {
      if (opts.delGate) await opts.delGate()
      r = opts.del ?? { status: 200, body: { ok: true } }
    } else if (url.pathname === '/api/me/meal-plan/entries' && method === 'POST') {
      r = opts.add ?? { status: 200, body: { ok: true, entryId: 'novo' } }
    } else if (url.pathname === '/api/me/meal-plan/copy-previous-week' && method === 'POST') {
      r = opts.copy ?? { status: 200, body: { ok: true, addedCount: 0, skippedCount: 0 } }
    }
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.body } as Response
  })
  vi.stubGlobal('fetch', impl)
  return { impl, calls }
}

function renderView() {
  return render(
    <LocaleProvider initialLocale="pt-BR">
      <MealPlanWeekView />
    </LocaleProvider>,
  )
}

/** O cartão (`<li>`) de um dia, pelo id do cabeçalho `cardapio-dia-<dia>`. */
function dayCard(day: string): HTMLElement {
  const heading = document.getElementById(`cardapio-dia-${day}`)
  if (heading == null) throw new Error(`sem cartão para ${day}`)
  return heading.closest('li') as HTMLElement
}

/** Espera a semana carregar (o resumo só aparece com status idle). */
async function waitLoaded(n: number) {
  const text = n === 1 ? M.resumoSemanaSingular : M.resumoSemana.replace('{n}', String(n))
  await screen.findByText(text)
}

beforeEach(() => {
  vi.setSystemTime(new Date(2026, 8, 30, 12, 0, 0)) // quarta 30/09/2026, meio-dia LOCAL
  setSession('logged-in')
  nav.search = ''
  nav.replace = vi.fn()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('MealPlanWeekView (ADR-0035)', () => {
  it('Visitante: convite pra entrar (link /sign-in com returnTo), sem fetch', () => {
    setSession('anon')
    const { impl } = mockFetch({})
    renderView()
    expect(screen.getByText(M.precisaEntrar)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: ptBR.nav.signIn })).toHaveAttribute(
      'href',
      '/pt-BR/sign-in?returnTo=%2Fpt-BR%2Fme%2Fmeal-plan',
    )
    expect(impl).not.toHaveBeenCalled()
  })

  it('logado: 7 dias segunda → domingo da semana de hoje, hoje marcado; pede from/to/locale certos', async () => {
    const { calls } = mockFetch({ entries: [] })
    renderView()
    await screen.findByText(M.vazioSemana)

    const headings = screen.getAllByRole('heading', { level: 3 })
    expect(headings).toHaveLength(7)
    expect(headings.map((h) => h.id)).toEqual(WEEK.map((d) => `cardapio-dia-${d}`))
    // Primeira letra maiúscula, resto intacto (capitalizeFirst — não o `capitalize` do CSS).
    expect(headings[0]).toHaveTextContent(/^Segunda-feira/)
    expect(headings[6]).toHaveTextContent(/^Domingo/)

    // "Hoje" só no cartão de quarta.
    expect(screen.getAllByText(M.hoje)).toHaveLength(1)
    expect(within(dayCard(TODAY)).getByText(M.hoje)).toBeInTheDocument()
    // Semana atual: sem botão "Esta semana".
    expect(screen.queryByRole('button', { name: M.estaSemana })).not.toBeInTheDocument()

    const get = calls.find((c) => c.url.pathname === '/api/me/meal-plan')
    expect(get?.url.searchParams.get('from')).toBe('2026-09-28')
    expect(get?.url.searchParams.get('to')).toBe('2026-10-04')
    expect(get?.url.searchParams.get('locale')).toBe('pt-BR')
  })

  it('?semana= na URL: mostra aquela semana e pede o intervalo dela', async () => {
    nav.search = 'semana=2026-10-07' // quarta → normaliza pra segunda 05/10
    const { calls } = mockFetch({ entries: [] })
    renderView()
    await screen.findByText(M.vazioSemana)
    const get = calls.find((c) => c.url.pathname === '/api/me/meal-plan')
    expect(get?.url.searchParams.get('from')).toBe('2026-10-05')
    expect(get?.url.searchParams.get('to')).toBe('2026-10-11')
    // Fora da semana atual: sem marca de hoje, com o atalho "Esta semana".
    expect(screen.queryByText(M.hoje)).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: M.estaSemana }))
    expect(nav.replace).toHaveBeenCalledWith('/pt-BR/me/meal-plan', { scroll: false })
  })

  it('agrupa as Refeições planejadas do dia por refeição, na ordem café → almoço → lanche → jantar', async () => {
    mockFetch({
      entries: [
        entry({ id: 'e1', slot: 'jantar', recipe: { id: 'r1', name: 'Feijoada', porcoes: 4 } }),
        entry({ id: 'e2', slot: 'almoco', recipe: { id: 'r2', name: 'Salada', porcoes: 2 } }),
        entry({ id: 'e3', slot: 'jantar', recipe: { id: 'r3', name: 'Arroz', porcoes: 4 } }),
        entry({ id: 'e4', day: '2026-10-02', slot: 'cafe_da_manha', recipe: { id: 'r4', name: 'Tapioca', porcoes: 1 } }),
      ],
    })
    renderView()
    await waitLoaded(4)

    const quarta = within(dayCard(TODAY))
    const slots = quarta.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)
    expect(slots).toEqual([M.slotAlmoco, M.slotJantar])
    const jantarSection = quarta.getByRole('heading', { level: 4, name: M.slotJantar }).closest('section')!
    expect(within(jantarSection).getByText('Feijoada')).toBeInTheDocument()
    expect(within(jantarSection).getByText('Arroz')).toBeInTheDocument()
    expect(within(jantarSection).queryByText('Salada')).not.toBeInTheDocument()

    const sexta = within(dayCard('2026-10-02'))
    expect(sexta.getByRole('heading', { level: 4 })).toHaveTextContent(M.slotCafeDaManha)
    expect(sexta.getByText('Tapioca')).toBeInTheDocument()
    // Dia sem nada: "Nada planejado".
    expect(within(dayCard('2026-09-28')).getByText(M.vazioDia)).toBeInTheDocument()
    // Porção singular.
    expect(sexta.getByText(M.porcaoValor)).toBeInTheDocument()
  })

  it('Receita indisponível (recipe: null): mostra o rótulo, sem link e sem seletor de porções', async () => {
    mockFetch({ entries: [entry({ id: 'e9', recipe: null, porcoes: 3 })] })
    renderView()
    await waitLoaded(1)
    const card = within(dayCard(TODAY))
    expect(card.getByText(M.receitaIndisponivel)).toBeInTheDocument()
    // A dica fica VISÍVEL (title não funciona no toque).
    expect(card.getByText(M.receitaIndisponivelDica)).toBeInTheDocument()
    expect(card.queryByRole('link')).not.toBeInTheDocument()
    expect(
      card.queryByRole('button', { name: M.porcoesAumentar.replace('{nome}', M.receitaIndisponivel) }),
    ).not.toBeInTheDocument()
    // Ainda dá pra tirar do cardápio.
    expect(
      card.getByRole('button', { name: M.remover.replace('{nome}', M.receitaIndisponivel) }),
    ).toBeInTheDocument()
  })

  it('+ / − porções: PATCH {porcoes} com o valor novo (otimista na tela)', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({ entries: [entry({ porcoes: null })] })
    renderView()
    await waitLoaded(1)
    expect(screen.getByText(M.porcoesValor.replace('{n}', '4'))).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: M.porcoesAumentar.replace('{nome}', 'Feijoada') }))
    await waitFor(() => expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(1))
    const patch = calls.find((c) => c.method === 'PATCH')!
    expect(patch.url.pathname).toBe('/api/me/meal-plan/entries/e1')
    expect(patch.body).toEqual({ porcoes: 5 })
    expect(screen.getByText(M.porcoesValor.replace('{n}', '5'))).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: M.porcoesDiminuir.replace('{nome}', 'Feijoada') }))
    await waitFor(() => expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(2))
    expect(calls.filter((c) => c.method === 'PATCH')[1].body).toEqual({ porcoes: 4 })
  })

  it('cliques rápidos em +: um PATCH por vez; o último leva o valor final (intermediários coalescidos)', async () => {
    const user = userEvent.setup()
    let inFlight = 0
    let maxInFlight = 0
    const gates: (() => void)[] = []
    const { calls } = mockFetch({
      entries: [entry({ porcoes: 4 })],
      patchGate: () => {
        inFlight += 1
        maxInFlight = Math.max(maxInFlight, inFlight)
        return new Promise<void>((resolve) =>
          gates.push(() => {
            inFlight -= 1
            resolve()
          }),
        )
      },
    })
    renderView()
    await waitLoaded(1)
    const mais = screen.getByRole('button', { name: M.porcoesAumentar.replace('{nome}', 'Feijoada') })
    const patches = () => calls.filter((c) => c.method === 'PATCH')

    // 3 cliques com o 1º PATCH ainda em voo: a tela anda 4 → 7, mas só UM PATCH saiu (5).
    await user.click(mais)
    await user.click(mais)
    await user.click(mais)
    expect(screen.getByText(M.porcoesValor.replace('{n}', '7'))).toBeInTheDocument()
    expect(patches().map((c) => c.body)).toEqual([{ porcoes: 5 }])

    // O 1º volta → sai UM PATCH com o valor mais recente (7); o 6 intermediário nunca é enviado.
    gates.shift()!()
    await waitFor(() => expect(patches()).toHaveLength(2))
    expect(patches()[1].body).toEqual({ porcoes: 7 })
    gates.shift()!()
    // Nada mais pendente: nenhum PATCH extra depois do último.
    await new Promise((r) => setTimeout(r, 20))
    expect(patches()).toHaveLength(2)
    expect(maxInFlight).toBe(1)
    expect(screen.getByText(M.porcoesValor.replace('{n}', '7'))).toBeInTheDocument()
  })

  it('− fica desabilitado em 1 porção', async () => {
    mockFetch({ entries: [entry({ porcoes: 1 })] })
    renderView()
    await waitLoaded(1)
    expect(screen.getByRole('button', { name: M.porcoesDiminuir.replace('{nome}', 'Feijoada') })).toBeDisabled()
  })

  it('mover: PATCH {day, slot} e recarrega a semana', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({ entries: [entry()] })
    renderView()
    await waitLoaded(1)
    const gets = () => calls.filter((c) => c.method === 'GET').length
    const before = gets()

    const select = screen.getByRole('combobox', { name: M.moverPara.replace('{nome}', 'Feijoada') })
    expect(select).toHaveValue(`${TODAY}|jantar`)
    // Rótulo da opção: dia curto capitalizado · refeição; o grupo é o dia por extenso + data.
    const sexAlmoco = within(select).getByRole('option', { name: 'Sex. · Almoço' })
    expect(sexAlmoco).toHaveValue('2026-10-02|almoco')
    expect(sexAlmoco.closest('optgroup')).toHaveAttribute('label', 'Sexta-feira 2 de out.')
    await user.selectOptions(select, '2026-10-02|almoco')

    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    const patch = calls.find((c) => c.method === 'PATCH')!
    expect(patch.url.pathname).toBe('/api/me/meal-plan/entries/e1')
    expect(patch.body).toEqual({ day: '2026-10-02', slot: 'almoco' })
    await waitFor(() => expect(gets()).toBeGreaterThan(before))
  })

  it('tirar: DELETE na entrada e ela some da tela', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({ entries: [entry()] })
    renderView()
    await waitLoaded(1)

    await user.click(screen.getByRole('button', { name: M.remover.replace('{nome}', 'Feijoada') }))
    const del = calls.find((c) => c.method === 'DELETE')
    expect(del?.url.pathname).toBe('/api/me/meal-plan/entries/e1')
    expect(screen.queryByText('Feijoada')).not.toBeInTheDocument()
  })

  it('próxima/anterior semana: router.replace com ?semana=<segunda>', async () => {
    const user = userEvent.setup()
    mockFetch({ entries: [] })
    renderView()
    await screen.findByText(M.vazioSemana)

    await user.click(screen.getByRole('button', { name: M.proximaSemana }))
    expect(nav.replace).toHaveBeenLastCalledWith('/pt-BR/me/meal-plan?semana=2026-10-05', { scroll: false })
    await user.click(screen.getByRole('button', { name: M.semanaAnterior }))
    expect(nav.replace).toHaveBeenLastCalledWith('/pt-BR/me/meal-plan?semana=2026-09-21', { scroll: false })
  })

  it('"Gerar lista de compras" desabilitado sem Refeições; habilitado e abre o painel com Refeições', async () => {
    const user = userEvent.setup()
    mockFetch({ entries: [] })
    const { unmount } = renderView()
    await screen.findByText(M.vazioSemana)
    expect(screen.getByRole('button', { name: M.gerarLista })).toBeDisabled()
    unmount()

    vi.unstubAllGlobals()
    mockFetch({ entries: [entry()] })
    renderView()
    await waitLoaded(1)
    const btn = screen.getByRole('button', { name: M.gerarLista })
    expect(btn).toBeEnabled()
    await user.click(btn)
    expect(btn).toHaveAttribute('aria-expanded', 'true')
    expect(await screen.findByText(M.gerarListaDescricao)).toBeInTheDocument()
  })

  it('erro dia_cheio no PATCH: mostra a mensagem localizada', async () => {
    const user = userEvent.setup()
    mockFetch({ entries: [entry()], patch: { status: 409, body: { error: 'dia_cheio' } } })
    renderView()
    await waitLoaded(1)

    await user.selectOptions(
      screen.getByRole('combobox', { name: M.moverPara.replace('{nome}', 'Feijoada') }),
      '2026-10-01|jantar',
    )
    expect(await screen.findByText(M.erroDiaCheio)).toBeInTheDocument()
    expect(screen.getByText(M.erroDiaCheio)).toHaveAttribute('role', 'alert')
  })

  it('falha ao carregar a semana: alerta com "tentar de novo"', async () => {
    const impl = vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }) as Response)
    vi.stubGlobal('fetch', impl)
    renderView()
    expect(await screen.findByText(M.erroCarregar)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: ptBR.system.retry })).toBeInTheDocument()
  })

  it('"Adicionar" num dia abre o seletor de Receita', async () => {
    const user = userEvent.setup()
    const impl = vi.fn(async (input: Parameters<typeof fetch>[0]) => {
      const url = new URL(String(input), 'http://localhost')
      const body =
        url.pathname === '/api/me/meal-plan' ? { entries: [] } : { recipes: [] }
      return { ok: true, status: 200, json: async () => body } as Response
    })
    vi.stubGlobal('fetch', impl)
    renderView()
    await screen.findByText(M.vazioSemana)

    await user.click(within(dayCard('2026-10-01')).getByRole('button', { name: /^Adicionar receita em/ }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(M.escolherReceita)).toBeInTheDocument()
    expect(within(dialog).getByRole('combobox', { name: M.dia })).toHaveValue('2026-10-01')
  })
})

describe('MealPlanWeekView — carregando a semana (review geral R19)', () => {
  const view = () => (
    <LocaleProvider initialLocale="pt-BR">
      <MealPlanWeekView />
    </LocaleProvider>
  )

  it('na abertura: anuncia o carregamento e não diz "Nada planejado" antes de a semana chegar', async () => {
    let release = () => {}
    mockFetch({ entries: [entry()], loadGate: () => new Promise((res) => (release = res)) })
    render(view())
    await waitFor(() => expect(fetch).toHaveBeenCalled())

    expect(screen.queryByText(M.vazioDia)).not.toBeInTheDocument()
    expect(screen.queryByText(M.vazioSemana)).not.toBeInTheDocument()
    expect(screen.getByText(ptBR.system.loading)).toHaveAttribute('role', 'status')
    expect(dayCard(TODAY).closest('ol')).toHaveAttribute('aria-busy', 'true')
    // O rodapé some enquanto a grade é esboço, e os dias de verdade entram como elementos novos.
    expect(dayCard(TODAY).closest('ol')).toHaveAttribute('data-carregando')
    const esboco = dayCard(TODAY)
    const adicionar = () => esboco.ownerDocument.getElementById(`adicionar-${TODAY}`)!
    const antes = adicionar()
    antes.focus()

    release()
    await waitLoaded(1)
    expect(dayCard(TODAY).closest('ol')).not.toHaveAttribute('data-carregando')
    expect(dayCard(TODAY)).not.toBe(esboco)
    expect(adicionar()).not.toBe(antes)
    await waitFor(() => expect(adicionar()).toHaveFocus())
    expect(screen.getAllByText(M.vazioDia)).toHaveLength(6)
    expect(screen.queryByText(ptBR.system.loading)).not.toBeInTheDocument()
    expect(dayCard(TODAY).closest('ol')).toHaveAttribute('aria-busy', 'false')
  })

  it('na troca de semana: já na 1ª renderização a semana nova não aparece vazia', async () => {
    let release = () => {}
    let gated = false
    mockFetch({
      entries: () => (gated ? [] : [entry()]),
      loadGate: () => (gated ? new Promise((res) => (release = res)) : Promise.resolve()),
    })
    const { rerender } = render(view())
    await waitLoaded(1)

    gated = true
    nav.search = 'semana=2026-10-05'
    rerender(view())
    // Antes de o effect limpar a semana anterior.
    expect(screen.queryByText(M.vazioDia)).not.toBeInTheDocument()
    expect(screen.queryByText(M.resumoSemanaSingular)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: M.gerarLista })).toBeDisabled()

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    expect(screen.queryByText(M.vazioDia)).not.toBeInTheDocument()

    release()
    await screen.findByText(M.vazioSemana)
    expect(screen.getAllByText(M.vazioDia)).toHaveLength(7)
  })

  it('vai e volta antes de a outra semana chegar: a primeira também recarrega, sem parecer vazia', async () => {
    let release = () => {}
    let gated = false
    mockFetch({
      entries: [entry()],
      loadGate: () => (gated ? new Promise((res) => (release = res)) : Promise.resolve()),
    })
    const { rerender } = render(view())
    await waitLoaded(1)

    gated = true
    nav.search = 'semana=2026-10-05'
    rerender(view())
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    nav.search = ''
    rerender(view())
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3))
    expect(screen.queryByText(M.vazioDia)).not.toBeInTheDocument()

    release()
    await waitLoaded(1)
  })

  it('falha ao carregar: só o erro, sem dizer que os dias estão vazios; "Tentar de novo" volta ao esqueleto', async () => {
    let release = () => {}
    let fail = true
    mockFetch({
      entries: [entry()],
      loadGate: () => (fail ? Promise.reject(new Error('rede')) : new Promise((res) => (release = res))),
    })
    render(view())
    expect(await screen.findByText(M.erroCarregar)).toBeInTheDocument()
    expect(screen.queryByText(M.vazioDia)).not.toBeInTheDocument()
    expect(screen.queryByText(ptBR.system.loading)).not.toBeInTheDocument()
    // Com a falha o rodapé volta.
    expect(dayCard(TODAY).closest('ol')).not.toHaveAttribute('data-carregando')

    fail = false
    await userEvent.click(screen.getByRole('button', { name: ptBR.system.retry }))
    expect(screen.queryByText(M.erroCarregar)).not.toBeInTheDocument()
    expect(screen.getByText(ptBR.system.loading)).toBeInTheDocument()
    release()
    await waitLoaded(1)
  })

  it('a recarga depois de uma ação falha: a refeição na tela fica, e nenhum dia é dado como vazio', async () => {
    let release = () => {}
    let fail = false
    let gated = false
    mockFetch({
      entries: [entry()],
      copy: { status: 200, body: { ok: true, addedCount: 2, skippedCount: 0 } },
      loadGate: () =>
        fail
          ? Promise.reject(new Error('rede'))
          : gated
            ? new Promise((res) => (release = res))
            : Promise.resolve(),
    })
    render(view())
    await waitLoaded(1)
    fail = true
    await userEvent.click(screen.getByRole('button', { name: M.copiarSemana }))
    expect(await screen.findByText(M.erroCarregar)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Feijoada' })).toBeInTheDocument()
    expect(screen.queryByText(M.vazioDia)).not.toBeInTheDocument()

    // "Tentar de novo" avisa que carrega, sem tirar a refeição da tela.
    fail = false
    gated = true
    const dia = dayCard(TODAY)
    await userEvent.click(screen.getByRole('button', { name: ptBR.system.retry }))
    // Recarga da mesma semana: os dias não são remontados (o "Cozinhei" de cada linha sobrevive) nem viram esboço.
    expect(dayCard(TODAY)).toBe(dia)
    expect(dayCard(TODAY).closest('ol')).not.toHaveAttribute('data-carregando')
    expect(screen.getByText(ptBR.system.loading)).toBeInTheDocument()
    expect(dayCard(TODAY).closest('ol')).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('link', { name: 'Feijoada' })).toBeInTheDocument()
    release()
    await waitLoaded(1)
    expect(screen.getAllByText(M.vazioDia)).toHaveLength(6)
  })

  it('trocar de semana pela URL (aba, voltar) não relê o aviso da refeição tirada', async () => {
    mockFetch({ entries: [entry()] })
    const { rerender } = render(view())
    await waitLoaded(1)
    await userEvent.click(screen.getByRole('button', { name: M.remover.replace('{nome}', 'Feijoada') }))
    const live = screen
      .getAllByRole('status')
      .find((el) => el.classList.contains('sr-only') && el.textContent?.includes('Feijoada'))
    expect(live).toBeDefined()

    nav.search = 'semana=2026-10-05'
    rerender(view())
    await waitLoaded(1)
    expect(live).toBeEmptyDOMElement()
  })
})

describe('MealPlanWeekView — Anotação e copiar semana (ADR-0037)', () => {
  it('Anotação: mostra o texto, sem seletor de porções; tirar e mover usam o texto como nome', async () => {
    mockFetch({ entries: [entry({ id: 'n1', note: 'Jantar fora', recipe: null })] })
    renderView()
    await waitLoaded(1)

    const card = dayCard(TODAY)
    expect(within(card).getByText('Jantar fora')).toBeInTheDocument()
    expect(within(card).queryByText(M.receitaIndisponivel)).not.toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: /Menos porções/ })).not.toBeInTheDocument()
    expect(within(card).getByRole('button', { name: M.remover.replace('{nome}', 'Jantar fora') })).toBeInTheDocument()
    expect(within(card).getByRole('combobox', { name: M.moverPara.replace('{nome}', 'Jantar fora') })).toBeInTheDocument()
  })

  it('semana só com Anotações: "Gerar lista de compras" fica desabilitado (não há ingredientes)', async () => {
    mockFetch({ entries: [entry({ id: 'n1', note: 'Sobras', recipe: null })] })
    renderView()
    await waitLoaded(1)
    expect(screen.getByRole('button', { name: M.gerarLista })).toBeDisabled()
  })

  it('"Copiar semana anterior" na semana corrente: manda a semana e hoje, mostra o resultado e recarrega', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({
      entries: [],
      copy: { status: 200, body: { ok: true, addedCount: 3, skippedCount: 1 } },
    })
    renderView()
    await screen.findByText(M.vazioSemana)
    const getsBefore = calls.filter((c) => c.url.pathname === '/api/me/meal-plan').length

    await user.click(screen.getByRole('button', { name: M.copiarSemana }))
    expect(
      await screen.findByText(`${M.copiadas.replace('{n}', '3')} ${M.copiaPuladasSingular}`),
    ).toBeInTheDocument()

    const post = calls.find((c) => c.url.pathname === '/api/me/meal-plan/copy-previous-week')
    expect(post?.body).toEqual({ week: '2026-09-28', fromDay: TODAY })
    await waitFor(() =>
      expect(calls.filter((c) => c.url.pathname === '/api/me/meal-plan').length).toBeGreaterThan(getsBefore),
    )
  })

  it('"Copiar semana anterior" noutra semana: copia a semana inteira (sem fromDay)', async () => {
    nav.search = 'semana=2026-10-05'
    const user = userEvent.setup()
    const { calls } = mockFetch({ entries: [], copy: { status: 200, body: { ok: true, addedCount: 0, skippedCount: 2 } } })
    renderView()
    await screen.findByText(M.vazioSemana)
    await user.click(screen.getByRole('button', { name: M.copiarSemana }))
    expect(await screen.findByText(M.copiaNada)).toBeInTheDocument()
    const post = calls.find((c) => c.url.pathname === '/api/me/meal-plan/copy-previous-week')
    expect(post?.body).toEqual({ week: '2026-10-05' })
  })

  it('semana anterior vazia (422): alerta localizado', async () => {
    const user = userEvent.setup()
    mockFetch({ entries: [], copy: { status: 422, body: { error: 'semana_anterior_vazia' } } })
    renderView()
    await screen.findByText(M.vazioSemana)
    await user.click(screen.getByRole('button', { name: M.copiarSemana }))
    expect(await screen.findByRole('alert')).toHaveTextContent(M.erroCopiaVazia)
  })
})

describe('MealPlanWeekView — "Cozinhei" (ADR-0042)', () => {
  const cookName = M.cozinheiAria.replace('{nome}', 'Feijoada')

  it('Refeição com Receita tem "Cozinhei"; Anotação e Receita indisponível não', async () => {
    mockFetch({
      entries: [
        entry({ id: 'e1' }),
        entry({ id: 'n1', note: 'Jantar fora', recipe: null }),
        entry({ id: 'x1', slot: 'almoco', recipe: null }),
      ],
    })
    renderView()
    await waitLoaded(3)
    expect(screen.getAllByRole('button', { name: /^Cozinhei / })).toHaveLength(1)
    expect(screen.getByRole('button', { name: cookName })).toBeInTheDocument()
  })

  it('mostra o que saiu e os básicos que ficaram; "Desfazer" devolve EXATAMENTE esses nomes', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({
      entries: [entry()],
      cooked: {
        status: 200,
        body: { ok: true, removed: [{ id: 'p1', nome: 'farinha' }, { id: 'p2', nome: 'ovo' }], keptBasics: ['sal'] },
      },
    })
    renderView()
    await waitLoaded(1)
    const getsBefore = calls.filter((c) => c.url.pathname === '/api/me/meal-plan').length
    await user.click(screen.getByRole('button', { name: cookName }))

    const status = await screen.findByText(
      `${M.cozinheiRemovidos.replace('{lista}', 'farinha, ovo')} ${M.cozinheiBasicosFicaram.replace('{lista}', 'sal')}`,
    )
    expect(status).toHaveAttribute('role', 'status')
    const post = calls.find((c) => c.url.pathname.endsWith('/cooked'))!
    expect(post.url.pathname).toBe('/api/me/meal-plan/entries/e1/cooked')
    expect(post.url.searchParams.get('locale')).toBe('pt-BR')
    // O cliente não manda nomes nem Receita: o servidor recalcula a partir da entrada.
    expect(post.body).toBeUndefined()
    expect(screen.getByRole('link', { name: M.verDespensa })).toHaveAttribute('href', '/pt-BR/me/pantry')
    // "Cozinhei" não mexe na semana: nada recarrega.
    expect(calls.filter((c) => c.url.pathname === '/api/me/meal-plan').length).toBe(getsBefore)

    await user.click(screen.getByRole('button', { name: M.desfazer }))
    expect(await screen.findByText(M.cozinheiDesfeito.replace('{lista}', 'farinha, ovo'))).toBeInTheDocument()
    expect(calls.find((c) => c.url.pathname === '/api/me/pantry/restore')?.body).toEqual({ names: ['farinha', 'ovo'] })
    expect(screen.queryByRole('button', { name: M.desfazer })).not.toBeInTheDocument()
  })

  it('nada bateu: avisa, sem "Desfazer"', async () => {
    const user = userEvent.setup()
    mockFetch({ entries: [entry()] })
    renderView()
    await waitLoaded(1)
    await user.click(screen.getByRole('button', { name: cookName }))
    expect(await screen.findByText(M.cozinheiNada)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: M.desfazer })).not.toBeInTheDocument()
  })

  it('só básicos bateram: diz que eles ficam', async () => {
    const user = userEvent.setup()
    mockFetch({ entries: [entry()], cooked: { status: 200, body: { ok: true, removed: [], keptBasics: ['sal'] } } })
    renderView()
    await waitLoaded(1)
    await user.click(screen.getByRole('button', { name: cookName }))
    expect(await screen.findByText(M.cozinheiSoBasicos.replace('{lista}', 'sal'))).toBeInTheDocument()
  })

  it('falha no "Cozinhei": alerta localizado', async () => {
    const user = userEvent.setup()
    mockFetch({ entries: [entry()], cooked: { status: 500, body: {} } })
    renderView()
    await waitLoaded(1)
    await user.click(screen.getByRole('button', { name: cookName }))
    expect(await screen.findByRole('alert')).toHaveTextContent(M.erroCozinhei)
  })

  it('desfazer com a despensa cheia: alerta, e o "Desfazer" continua para tentar de novo', async () => {
    const user = userEvent.setup()
    mockFetch({
      entries: [entry()],
      cooked: { status: 200, body: { ok: true, removed: [{ id: 'p1', nome: 'ovo' }], keptBasics: [] } },
      restore: { status: 422, body: { error: 'despensa_cheia' } },
    })
    renderView()
    await waitLoaded(1)
    await user.click(screen.getByRole('button', { name: cookName }))
    await user.click(await screen.findByRole('button', { name: M.desfazer }))
    expect(await screen.findByRole('alert')).toHaveTextContent(M.erroDesfazerCheia)
    expect(screen.getByText(M.cozinheiRemovidos.replace('{lista}', 'ovo'))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: M.desfazer })).toBeInTheDocument()
  })

  it('com um "Desfazer" pendente o "Cozinhei" trava (um 2º toque apagaria o desfazer); depois dele, volta e recebe o foco', async () => {
    const user = userEvent.setup()
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => {
      release = r
    })
    const { calls } = mockFetch({
      entries: [entry()],
      cooked: { status: 200, body: { ok: true, removed: [{ id: 'p1', nome: 'ovo' }], keptBasics: [] } },
      restoreGate: () => gate,
    })
    renderView()
    await waitLoaded(1)
    const cookButton = screen.getByRole('button', { name: cookName })
    await user.click(cookButton)
    await screen.findByRole('button', { name: M.desfazer })
    expect(cookButton).toHaveAttribute('aria-disabled', 'true')

    // Desfazer em voo: nada de "Cozinhei" no meio (a tela diria "voltou" para itens tirados de novo).
    await user.click(screen.getByRole('button', { name: M.desfazer }))
    expect(await screen.findByRole('button', { name: M.desfazendo })).toHaveAttribute('aria-disabled', 'true')
    expect(cookButton).toBeDisabled()
    release()

    expect(await screen.findByText(M.cozinheiDesfeito.replace('{lista}', 'ovo'))).toBeInTheDocument()
    await waitFor(() => expect(cookButton).toBeEnabled())
    // O botão de desfazer some: o foco não cai no <body>, volta ao "Cozinhei".
    await waitFor(() => expect(cookButton).toHaveFocus())
    expect(calls.filter((c) => c.url.pathname.endsWith('/cooked'))).toHaveLength(1)
  })

  it('nada saiu: o "Cozinhei" segue disponível (não há o que desfazer)', async () => {
    const user = userEvent.setup()
    mockFetch({ entries: [entry()] })
    renderView()
    await waitLoaded(1)
    const cookButton = screen.getByRole('button', { name: cookName })
    await user.click(cookButton)
    await screen.findByText(M.cozinheiNada)
    expect(cookButton).toBeEnabled()
  })
})

describe('MealPlanWeekView — tirar com "Desfazer" e foco (review geral E5/A4)', () => {
  const removeName = (nome: string) => M.remover.replace('{nome}', nome)
  const undoName = (nome: string) => M.desfazerRemocao.replace('{nome}', nome)
  const goneText = (nome: string) => M.removida.replace('{nome}', nome)
  const announced = (template: string, nome: string) =>
    template.replace('{nome}', nome).replace('{dia}', 'quarta-feira').replace('{refeicao}', M.slotJantar)
  const row = (id: string) => document.getElementById(`refeicao-${id}`)
  const posts = (calls: Call[]) => calls.filter((c) => c.url.pathname === '/api/me/meal-plan/entries' && c.method === 'POST')
  const salada = () => entry({ id: 'e2', slot: 'almoco', recipe: { id: 'r2', name: 'Salada', porcoes: 2 } })

  it('desfazer planeja de novo no mesmo dia, refeição e porções, e o foco vai pra refeição que voltou', async () => {
    const user = userEvent.setup()
    let current = [entry({ porcoes: 6 })]
    const { calls } = mockFetch({ entries: () => current })
    renderView()
    await waitLoaded(1)

    await user.click(screen.getByRole('button', { name: removeName('Feijoada') }))
    // Aviso no lugar da linha, anunciado com dia e refeição; o foco vai pro "Desfazer" (era a única do dia).
    expect(within(dayCard(TODAY)).getByText(goneText('Feijoada'))).toBeInTheDocument()
    expect(screen.getByText(announced(M.removidaAnuncio, 'Feijoada'))).toHaveAttribute('role', 'status')
    const undo = screen.getByRole('button', { name: undoName('Feijoada') })
    await waitFor(() => expect(undo).toHaveFocus())
    expect(screen.getByRole('button', { name: M.gerarLista })).toBeDisabled()

    current = [entry({ id: 'novo', porcoes: 6 })]
    await user.click(undo)
    await waitFor(() => expect(row('novo')).toHaveFocus())
    expect(posts(calls)[0].body).toEqual({ recipeId: 'r1', day: TODAY, slot: 'jantar', porcoes: 6 })
    expect(screen.queryByText(goneText('Feijoada'))).not.toBeInTheDocument()
    expect(screen.getByText(announced(M.restaurada, 'Feijoada'))).toBeInTheDocument()
  })

  it('desfazer uma Anotação manda o texto, sem porções', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({ entries: [entry({ id: 'n1', note: 'Jantar fora', recipe: null })] })
    renderView()
    await waitLoaded(1)

    await user.click(screen.getByRole('button', { name: removeName('Jantar fora') }))
    await user.click(screen.getByRole('button', { name: undoName('Jantar fora') }))
    await waitFor(() => expect(posts(calls)).toHaveLength(1))
    expect(posts(calls)[0].body).toEqual({ note: 'Jantar fora', day: TODAY, slot: 'jantar' })
  })

  it('"Desfazer" antes de o DELETE voltar: o POST só sai depois dele', async () => {
    const user = userEvent.setup()
    let release!: () => void
    const gate = new Promise<void>((resolve) => (release = resolve))
    const { calls } = mockFetch({ entries: [entry()], delGate: () => gate })
    renderView()
    await waitLoaded(1)

    await user.click(screen.getByRole('button', { name: removeName('Feijoada') }))
    const undo = screen.getByRole('button', { name: undoName('Feijoada') })
    await user.click(undo)
    await user.click(undo)
    expect(undo).toHaveAttribute('aria-disabled', 'true')
    expect(posts(calls)).toHaveLength(0)
    release()
    await waitFor(() => expect(posts(calls)).toHaveLength(1))
  })

  it('DELETE falha: a refeição volta e o erro aparece', async () => {
    const user = userEvent.setup()
    mockFetch({ entries: [entry()], del: { status: 500, body: {} } })
    renderView()
    await waitLoaded(1)

    await user.click(screen.getByRole('button', { name: removeName('Feijoada') }))
    expect(await screen.findByText(M.erroSalvar)).toHaveAttribute('role', 'alert')
    expect(await screen.findByRole('button', { name: removeName('Feijoada') })).toBeInTheDocument()
    expect(screen.queryByText(goneText('Feijoada'))).not.toBeInTheDocument()
  })

  it('desfazer com o dia cheio: mensagem, e o "Desfazer" continua para tentar de novo', async () => {
    const user = userEvent.setup()
    mockFetch({ entries: [entry()], add: { status: 422, body: { error: 'dia_cheio' } } })
    renderView()
    await waitLoaded(1)

    await user.click(screen.getByRole('button', { name: removeName('Feijoada') }))
    await user.click(screen.getByRole('button', { name: undoName('Feijoada') }))
    expect(await screen.findByText(M.erroDiaCheio)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: undoName('Feijoada') })).toHaveAttribute('aria-disabled', 'false')
  })

  it('Receita indisponível não tem "Desfazer"; o foco vai pro "Adicionar" do dia', async () => {
    const user = userEvent.setup()
    mockFetch({ entries: [entry({ recipe: null })] })
    renderView()
    await waitLoaded(1)

    await user.click(screen.getByRole('button', { name: removeName(M.receitaIndisponivel) }))
    expect(screen.queryByRole('button', { name: undoName(M.receitaIndisponivel) })).not.toBeInTheDocument()
    await waitFor(() => expect(document.getElementById(`adicionar-${TODAY}`)).toHaveFocus())
  })

  it('foco: tirar leva à próxima refeição do dia; tirando a última, à anterior', async () => {
    const user = userEvent.setup()
    const arroz = entry({ id: 'e3', createdAt: '2026-09-28T10:00:00.000Z', recipe: { id: 'r3', name: 'Arroz', porcoes: 4 } })
    mockFetch({ entries: [salada(), entry(), arroz] })
    renderView()
    await waitLoaded(3)

    await user.click(screen.getByRole('button', { name: removeName('Salada') }))
    await waitFor(() => expect(row('e1')).toHaveFocus())
    await user.click(screen.getByRole('button', { name: removeName('Arroz') }))
    await waitFor(() => expect(row('e1')).toHaveFocus())
    expect(row('e1')).toHaveAccessibleName(/Feijoada/)
  })

  it('mover: o foco volta ao seletor da refeição no lugar novo', async () => {
    const user = userEvent.setup()
    let current = [entry()]
    mockFetch({ entries: () => current })
    renderView()
    await waitLoaded(1)
    const select = () => screen.getByRole('combobox', { name: M.moverPara.replace('{nome}', 'Feijoada') })

    current = [entry({ day: '2026-10-02', slot: 'almoco' })]
    await user.selectOptions(select(), '2026-10-02|almoco')
    await waitFor(() => expect(within(dayCard('2026-10-02')).getByRole('combobox')).toHaveFocus())
  })

  it('opções da refeição (celular): abre e fecha, uma de cada vez', async () => {
    const user = userEvent.setup()
    mockFetch({ entries: [salada(), entry()] })
    renderView()
    await waitLoaded(2)
    const toggle = (nome: string) => screen.getByRole('button', { name: M.opcoesRefeicao.replace('{nome}', nome) })
    const select = (nome: string) => screen.getByRole('combobox', { name: M.moverPara.replace('{nome}', nome) })

    expect(toggle('Feijoada')).toHaveAttribute('aria-expanded', 'false')
    expect(select('Feijoada')).toHaveClass('max-md:hidden')
    // O rótulo some junto: sozinho, o leitor de tela leria um "Mover…" sem controle.
    expect(screen.getByText(M.moverPara.replace('{nome}', 'Feijoada'))).toHaveClass('max-md:hidden')
    await user.click(toggle('Feijoada'))
    expect(toggle('Feijoada')).toHaveAttribute('aria-expanded', 'true')
    expect(select('Feijoada')).not.toHaveClass('max-md:hidden')

    await user.click(toggle('Salada'))
    expect(toggle('Feijoada')).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle('Salada'))
    expect(select('Salada')).toHaveClass('max-md:hidden')
  })

  it('DELETE falha na única refeição do dia: o foco volta para ela', async () => {
    const user = userEvent.setup()
    mockFetch({ entries: [entry()], del: { status: 500, body: {} } })
    renderView()
    await waitLoaded(1)

    await user.click(screen.getByRole('button', { name: removeName('Feijoada') }))
    await waitFor(() => expect(row('e1')).toHaveFocus())
  })

  it('resposta do DELETE perdida, mas a refeição saiu: o "Desfazer" fica', async () => {
    const user = userEvent.setup()
    let current = [entry()]
    mockFetch({
      entries: () => current,
      del: { status: 502, body: {} },
      delGate: async () => {
        current = []
      },
    })
    renderView()
    await waitLoaded(1)

    await user.click(screen.getByRole('button', { name: removeName('Feijoada') }))
    await screen.findByText(M.vazioSemana)
    expect(screen.getByRole('button', { name: undoName('Feijoada') })).toBeInTheDocument()
    expect(screen.queryByText(M.erroSalvar)).not.toBeInTheDocument()
  })

  it('a mesma refeição planejada de novo: o "Desfazer" antigo sai (não sobrescreve as porções novas)', async () => {
    const user = userEvent.setup()
    let current = [entry({ porcoes: 6 })]
    mockFetch({ entries: () => current, copy: { status: 200, body: { ok: true, addedCount: 1, skippedCount: 0 } } })
    renderView()
    await waitLoaded(1)

    await user.click(screen.getByRole('button', { name: removeName('Feijoada') }))
    current = [entry({ id: 'e2', porcoes: 2 })]
    await user.click(screen.getByRole('button', { name: M.copiarSemana }))
    await waitFor(() => expect(row('e2')).not.toBeNull())
    expect(screen.queryByRole('button', { name: undoName('Feijoada') })).not.toBeInTheDocument()
    expect(screen.queryByText(goneText('Feijoada'))).not.toBeInTheDocument()
  })

  it('o aviso fica no lugar da refeição, mesmo com criação empatada (semana copiada)', async () => {
    const user = userEvent.setup()
    const arroz = entry({ id: 'e2', recipe: { id: 'r2', name: 'Arroz', porcoes: 4 } })
    mockFetch({ entries: [entry(), arroz] })
    renderView()
    await waitLoaded(2)

    await user.click(screen.getByRole('button', { name: removeName('Feijoada') }))
    const [first, second] = within(dayCard(TODAY)).getAllByRole('list')[0].children
    expect(first).toHaveTextContent(goneText('Feijoada'))
    expect(second).toHaveTextContent('Arroz')
  })

  it('a refeição restaurada aparece na hora, sem esperar a recarga da semana', async () => {
    const user = userEvent.setup()
    let release!: () => void
    const gate = new Promise<void>((resolve) => (release = resolve))
    let loads = 0
    const { impl } = mockFetch({ entries: [entry()] })
    const base = impl.getMockImplementation()!
    impl.mockImplementation(async (input, init) => {
      if ((init?.method ?? 'GET') === 'GET' && ++loads > 1) await gate
      return base(input, init)
    })
    renderView()
    await waitLoaded(1)

    await user.click(screen.getByRole('button', { name: removeName('Feijoada') }))
    await user.click(screen.getByRole('button', { name: undoName('Feijoada') }))
    await waitFor(() => expect(row('novo')).toHaveFocus())
    release()
  })

  it('o aviso que caducou não volta: tirar a refeição planejada de novo deixa um "Desfazer" só', async () => {
    const user = userEvent.setup()
    let current = [entry({ porcoes: 6 })]
    mockFetch({ entries: () => current, copy: { status: 200, body: { ok: true, addedCount: 1, skippedCount: 0 } } })
    renderView()
    await waitLoaded(1)

    await user.click(screen.getByRole('button', { name: removeName('Feijoada') }))
    current = [entry({ id: 'e2', porcoes: 2 })]
    await user.click(screen.getByRole('button', { name: M.copiarSemana }))
    await waitFor(() => expect(row('e2')).not.toBeNull())
    current = []
    await user.click(screen.getByRole('button', { name: removeName('Feijoada') }))
    expect(screen.getAllByRole('button', { name: undoName('Feijoada') })).toHaveLength(1)
  })

  it('DELETE falha depois de trocar de semana: não passa por sucesso', async () => {
    const user = userEvent.setup()
    let release!: () => void
    const gate = new Promise<void>((resolve) => (release = resolve))
    const { calls } = mockFetch({ entries: [entry()], del: { status: 500, body: {} }, delGate: () => gate })
    const view = renderView()
    await waitLoaded(1)

    await user.click(screen.getByRole('button', { name: removeName('Feijoada') }))
    nav.search = 'semana=2026-10-05'
    view.rerender(
      <LocaleProvider initialLocale="pt-BR">
        <MealPlanWeekView />
      </LocaleProvider>,
    )
    await waitFor(() => expect(calls.some((c) => c.url.searchParams.get('from') === '2026-10-05')).toBe(true))
    release()
    expect(await screen.findByText(M.erroSalvar)).toBeInTheDocument()
  })
})
