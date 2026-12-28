import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import type { ReactNode } from 'react'

/**
 * Teste jsdom da vista da Lista de compras — check-off PERSISTENTE (issue #529, ADR-0032 dec.6).
 * `fetch` mockado no shape REAL das rotas (`GET/DELETE .../items`, `DELETE .../items/checked`,
 * `PATCH .../items/[itemId]`). `useSession`/`next/link`/`next/navigation` mockados (sem AppRouter/
 * Better Auth no jsdom). Apagar pede confirmação no `ConfirmDialog` (ADR-0067).
 * Modelo: my-recipes-list.test.tsx.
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
  usePathname: () => '/me/shopping-lists/list-1',
}))

type SessionState = { data: unknown; error: unknown; isPending: boolean; refetch?: () => void }
let sessionState: SessionState
vi.mock('@/lib/auth-client', () => ({
  useSession: () => sessionState,
}))

import { LocaleProvider } from '@/i18n/provider'
import { ptBR } from '@/i18n/messages/pt-BR'
import { ShoppingListItemsView } from '@/components/shopping-list/shopping-list-items-view'

const M = ptBR.listaDeCompras

/** O botão `name` DENTRO do diálogo de confirmação aberto. */
function inDialog(name: string) {
  return within(screen.getByRole('alertdialog')).getByRole('button', { name })
}

function authed(): SessionState {
  return { data: { user: { id: 'u-1' } }, error: null, isPending: false }
}
function guest(): SessionState {
  return { data: null, error: null, isPending: false }
}

type Item = { id: string; nome: string; quantidade: string | null; unidade: string | null; checkedAt: string | null }

function itemsResponse(items: Item[], name = 'Lista'): { list: { id: string; name: string }; items: Item[] } {
  return { list: { id: 'list-1', name }, items }
}

/** Mock de `fetch` roteado por método+URL, espelha `mockRecipes` de my-recipes-list.test.tsx. */
function mockFetch(handlers: {
  get?: () => { list: { id: string; name: string }; items: Item[] }
  patch?: (url: string, body: { checked: boolean }) => { checkedAt: string | null }
  deleteChecked?: () => { removed: number }
  deleteAll?: () => { removed: number }
}) {
  const impl = vi.fn(async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    // Os handlers rodam EAGER (não dentro de `json: async () => …`): o componente às vezes só
    // olha `res.ok` sem consumir o corpo (ex. handleRemoveChecked/handleClearList não leem
    // `removed`) — se o handler só rodasse ao chamar `.json()`, o spy nunca seria marcado.
    if (method === 'GET' && url.includes('/items') && handlers.get) {
      const result = handlers.get()
      return { ok: true, status: 200, json: async () => result } as Response
    }
    if (method === 'PATCH' && handlers.patch) {
      const body = JSON.parse(String(init?.body)) as { checked: boolean }
      const result = handlers.patch(url, body)
      return { ok: true, status: 200, json: async () => result } as Response
    }
    if (method === 'DELETE' && url.endsWith('/checked') && handlers.deleteChecked) {
      const result = handlers.deleteChecked()
      return { ok: true, status: 200, json: async () => result } as Response
    }
    if (method === 'DELETE' && !url.endsWith('/checked') && handlers.deleteAll) {
      const result = handlers.deleteAll()
      return { ok: true, status: 200, json: async () => result } as Response
    }
    throw new Error(`fetch não mockado: ${method} ${url}`)
  })
  vi.stubGlobal('fetch', impl)
  return impl
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('ShoppingListItemsView (#529 — check-off persistente)', () => {
  it('renderiza os itens; o marcado aparece riscado (checked_at não-nulo)', async () => {
    mockFetch({
      get: () =>
        itemsResponse([
          { id: 'i1', nome: 'Arroz', quantidade: '1.000', unidade: 'kg', checkedAt: null },
          { id: 'i2', nome: 'Feijão', quantidade: null, unidade: null, checkedAt: '2026-07-05T10:00:00.000Z' },
        ]),
    })
    sessionState = authed()
    render(
      <LocaleProvider initialLocale="pt-BR">
        <ShoppingListItemsView listId="list-1" />
      </LocaleProvider>,
    )

    await waitFor(() => expect(screen.getByText(/Arroz/)).toBeInTheDocument())
    expect(screen.getByText('Feijão')).toHaveClass('line-through')

    const checkboxes = screen.getAllByRole('checkbox')
    expect(checkboxes).toHaveLength(2)
    expect(checkboxes[0]).not.toBeChecked()
    expect(checkboxes[1]).toBeChecked()
  })

  it('marcar um item chama PATCH {checked:true} e reflete marcado', async () => {
    const patch = vi.fn(() => ({ checkedAt: '2026-07-05T12:00:00.000Z' }))
    mockFetch({
      get: () => itemsResponse([{ id: 'i1', nome: 'Sal', quantidade: null, unidade: 'a_gosto', checkedAt: null }]),
      patch,
    })
    sessionState = authed()
    render(
      <LocaleProvider initialLocale="pt-BR">
        <ShoppingListItemsView listId="list-1" />
      </LocaleProvider>,
    )

    await waitFor(() => expect(screen.getByRole('checkbox')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('checkbox'))

    await waitFor(() => expect(patch).toHaveBeenCalledWith(expect.stringContaining('/items/i1'), { checked: true }))
    await waitFor(() => expect(screen.getByRole('checkbox')).toBeChecked())
  })

  it('"Remover marcados" fica desabilitado sem nenhum item marcado', async () => {
    mockFetch({
      get: () => itemsResponse([{ id: 'i1', nome: 'Arroz', quantidade: null, unidade: null, checkedAt: null }]),
    })
    sessionState = authed()
    render(
      <LocaleProvider initialLocale="pt-BR">
        <ShoppingListItemsView listId="list-1" />
      </LocaleProvider>,
    )

    await waitFor(() => expect(screen.getByText(M.removerMarcados)).toBeInTheDocument())
    expect(screen.getByText(M.removerMarcados).closest('button')).toBeDisabled()
  })

  it('"Remover marcados" confirma e chama DELETE .../items/checked; a lista recarrega', async () => {
    let callCount = 0
    const deleteChecked = vi.fn(() => ({ removed: 1 }))
    mockFetch({
      get: () => {
        callCount++
        return callCount === 1
          ? itemsResponse([{ id: 'i1', nome: 'Marcado', quantidade: null, unidade: null, checkedAt: '2026-07-05T10:00:00.000Z' }])
          : itemsResponse([])
      },
      deleteChecked,
    })
    sessionState = authed()
    render(
      <LocaleProvider initialLocale="pt-BR">
        <ShoppingListItemsView listId="list-1" />
      </LocaleProvider>,
    )

    await waitFor(() => expect(screen.getByText(M.removerMarcados)).not.toBeDisabled())
    fireEvent.click(screen.getByText(M.removerMarcados))
    fireEvent.click(inDialog(M.removerMarcados))

    await waitFor(() => expect(deleteChecked).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByText(M.vazia)).toBeInTheDocument())
  })

  it('"Limpar lista" confirma e chama DELETE .../items (sem /checked); esvazia', async () => {
    let callCount = 0
    const deleteAll = vi.fn(() => ({ removed: 2 }))
    mockFetch({
      get: () => {
        callCount++
        return callCount === 1
          ? itemsResponse([
              { id: 'i1', nome: 'A', quantidade: null, unidade: null, checkedAt: null },
              { id: 'i2', nome: 'B', quantidade: null, unidade: null, checkedAt: '2026-07-05T10:00:00.000Z' },
            ])
          : itemsResponse([])
      },
      deleteAll,
    })
    sessionState = authed()
    render(
      <LocaleProvider initialLocale="pt-BR">
        <ShoppingListItemsView listId="list-1" />
      </LocaleProvider>,
    )

    await waitFor(() => expect(screen.getByText(M.limparLista)).not.toBeDisabled())
    fireEvent.click(screen.getByText(M.limparLista))
    fireEvent.click(inDialog(M.limparLista))

    await waitFor(() => expect(deleteAll).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByText(M.vazia)).toBeInTheDocument())
  })

  it('NÃO chama DELETE quando o dono cancela a confirmação (nada é apagado sem gesto explícito)', async () => {
    const deleteAll = vi.fn(() => ({ removed: 0 }))
    mockFetch({
      get: () => itemsResponse([{ id: 'i1', nome: 'A', quantidade: null, unidade: null, checkedAt: null }]),
      deleteAll,
    })
    sessionState = authed()
    render(
      <LocaleProvider initialLocale="pt-BR">
        <ShoppingListItemsView listId="list-1" />
      </LocaleProvider>,
    )

    await waitFor(() => expect(screen.getByText(M.limparLista)).not.toBeDisabled())
    fireEvent.click(screen.getByText(M.limparLista))
    fireEvent.click(inDialog(M.cancelar))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(deleteAll).not.toHaveBeenCalled()
    expect(screen.getByText('A')).toBeInTheDocument()
  })

  it('estado vazio: "Sua lista está vazia." e ambos os botões desabilitados', async () => {
    mockFetch({ get: () => itemsResponse([]) })
    sessionState = authed()
    render(
      <LocaleProvider initialLocale="pt-BR">
        <ShoppingListItemsView listId="list-1" />
      </LocaleProvider>,
    )

    await waitFor(() => expect(screen.getByText(M.vazia)).toBeInTheDocument())
    expect(screen.getByText(M.removerMarcados).closest('button')).toBeDisabled()
    expect(screen.getByText(M.limparLista).closest('button')).toBeDisabled()
  })

  it('guest (sem sessão): convite de entrar, sem fetch de itens', async () => {
    const impl = mockFetch({})
    sessionState = guest()
    render(
      <LocaleProvider initialLocale="pt-BR">
        <ShoppingListItemsView listId="list-1" />
      </LocaleProvider>,
    )

    expect(await screen.findByText(M.precisaEntrar)).toBeInTheDocument()
    expect(impl).not.toHaveBeenCalled()
  })
})

// ── Edição à mão (fatia C, #528, dec.5) ──────────────────────────────────────────

/**
 * Mock de `fetch` mais completo pras ações de edição à mão: GET (itens, pode mudar após mutação),
 * POST (item avulso), PATCH `{quantidade}` (editar), DELETE `.../items/[itemId]` (remover linha).
 * Captura os corpos pra assertar o payload REAL enviado ao servidor.
 */
function mockFetchEdit(handlers: {
  get?: () => { list: { id: string; name: string }; items: Item[] }
  post?: (body: unknown) => { status: number; body: unknown }
  patchQuantidade?: (url: string, body: { quantidade: unknown }) => { status: number; body: unknown }
  deleteItem?: (url: string) => { status: number; body: unknown }
}) {
  const impl = vi.fn(async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    if (method === 'GET' && url.includes('/items') && handlers.get) {
      const result = handlers.get()
      return { ok: true, status: 200, json: async () => result } as Response
    }
    if (method === 'POST' && url.endsWith('/items') && handlers.post) {
      const res = handlers.post(init?.body ? JSON.parse(String(init.body)) : {})
      return { ok: res.status < 300, status: res.status, json: async () => res.body } as Response
    }
    if (method === 'PATCH' && handlers.patchQuantidade) {
      const res = handlers.patchQuantidade(url, JSON.parse(String(init?.body)) as { quantidade: unknown })
      return { ok: res.status < 300, status: res.status, json: async () => res.body } as Response
    }
    // DELETE de UMA linha: .../items/<uuid> (NÃO termina em /checked e NÃO é o .../items exato).
    if (method === 'DELETE' && /\/items\/[^/]+$/.test(url) && !url.endsWith('/checked') && handlers.deleteItem) {
      const res = handlers.deleteItem(url)
      return { ok: res.status < 300, status: res.status, json: async () => res.body } as Response
    }
    throw new Error(`fetch não mockado: ${method} ${url}`)
  })
  vi.stubGlobal('fetch', impl)
  return impl
}

function renderView() {
  return render(
    <LocaleProvider initialLocale="pt-BR">
      <ShoppingListItemsView listId="list-1" />
    </LocaleProvider>,
  )
}

describe('ShoppingListItemsView (#528 — edição à mão)', () => {
  it('adicionar item avulso: nome obrigatório, quantidade/unidade opcionais — POST com corpo certo', async () => {
    let posted: unknown = null
    mockFetchEdit({
      get: () => itemsResponse([]),
      post: (body) => {
        posted = body
        return { status: 200, body: { ok: true } }
      },
    })
    sessionState = authed()
    renderView()

    await waitFor(() => expect(screen.getByText(M.vazia)).toBeInTheDocument())
    fireEvent.change(screen.getByPlaceholderText(M.nomeItemPlaceholder), { target: { value: 'Guardanapos' } })
    fireEvent.click(screen.getByRole('button', { name: M.adicionarBotao }))

    await waitFor(() =>
      expect(posted).toMatchObject({ nome: 'Guardanapos', quantidade: null, unidade: null }),
    )
  })

  it('adicionar avulso com quantidade/unidade: converte vírgula pt-BR pra ponto no POST', async () => {
    let posted: unknown = null
    mockFetchEdit({
      get: () => itemsResponse([]),
      post: (body) => {
        posted = body
        return { status: 200, body: { ok: true } }
      },
    })
    sessionState = authed()
    renderView()

    await waitFor(() => expect(screen.getByText(M.vazia)).toBeInTheDocument())
    fireEvent.change(screen.getByPlaceholderText(M.nomeItemPlaceholder), { target: { value: 'Açúcar' } })
    fireEvent.change(screen.getByPlaceholderText(M.quantidadePlaceholder), { target: { value: '2,5' } })
    fireEvent.change(screen.getByDisplayValue(M.unidadeNenhuma), { target: { value: 'kg' } })
    fireEvent.click(screen.getByRole('button', { name: M.adicionarBotao }))

    await waitFor(() => expect(posted).toMatchObject({ nome: 'Açúcar', quantidade: '2.5', unidade: 'kg' }))
  })

  it('erro do servidor no adicionar (nome_invalido) mostra a mensagem localizada do ITEM', async () => {
    mockFetchEdit({
      get: () => itemsResponse([]),
      post: () => ({ status: 400, body: { error: 'nome_invalido' } }),
    })
    sessionState = authed()
    renderView()

    await waitFor(() => expect(screen.getByText(M.vazia)).toBeInTheDocument())
    fireEvent.change(screen.getByPlaceholderText(M.nomeItemPlaceholder), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: M.adicionarBotao }))

    expect(await screen.findByText(M.erroItemNomeInvalido)).toBeInTheDocument()
  })

  it('editar a quantidade de uma linha: abre o form inline e salva com PATCH {quantidade}', async () => {
    let patched: unknown = null
    let calls = 0
    mockFetchEdit({
      get: () => {
        calls++
        return itemsResponse([
          { id: 'i1', nome: 'Farinha', quantidade: calls <= 1 ? '200.000' : '350.000', unidade: 'g', checkedAt: null },
        ])
      },
      patchQuantidade: (_url, body) => {
        patched = body
        return { status: 200, body: { ok: true } }
      },
    })
    sessionState = authed()
    renderView()

    await waitFor(() => expect(screen.getByText('200 g de Farinha')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: `${M.editarQuantidade}: Farinha` }))
    // Desambigua do campo "Quantidade" do form de item avulso (vazio) pelo valor pré-preenchido.
    fireEvent.change(screen.getByDisplayValue('200'), { target: { value: '350' } })
    fireEvent.click(screen.getByRole('button', { name: M.salvar }))

    await waitFor(() => expect(patched).toEqual({ quantidade: '350' }))
    await waitFor(() => expect(screen.getByText('350 g de Farinha')).toBeInTheDocument())
  })

  it('editar → quantidade vazia envia null (limpa a quantidade)', async () => {
    let patched: unknown = null
    mockFetchEdit({
      get: () => itemsResponse([{ id: 'i1', nome: 'Sal', quantidade: '5.000', unidade: 'g', checkedAt: null }]),
      patchQuantidade: (_url, body) => {
        patched = body
        return { status: 200, body: { ok: true } }
      },
    })
    sessionState = authed()
    renderView()

    await waitFor(() => expect(screen.getByText('5 g de Sal')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: `${M.editarQuantidade}: Sal` }))
    fireEvent.change(screen.getByDisplayValue('5'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: M.salvar }))

    await waitFor(() => expect(patched).toEqual({ quantidade: null }))
  })

  it('cancelar a edição não chama PATCH', async () => {
    const patchQuantidade = vi.fn(() => ({ status: 200, body: { ok: true } }))
    mockFetchEdit({
      get: () => itemsResponse([{ id: 'i1', nome: 'Farinha', quantidade: '200.000', unidade: 'g', checkedAt: null }]),
      patchQuantidade,
    })
    sessionState = authed()
    renderView()

    await waitFor(() => expect(screen.getByText('200 g de Farinha')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: `${M.editarQuantidade}: Farinha` }))
    fireEvent.click(screen.getByRole('button', { name: M.cancelar }))

    expect(patchQuantidade).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: `${M.editarQuantidade}: Farinha` })).toBeInTheDocument()
  })

  it('remover uma linha: confirma e chama DELETE .../items/[itemId]', async () => {
    let deletedUrl: string | null = null
    let calls = 0
    mockFetchEdit({
      get: () => {
        calls++
        return calls <= 1
          ? itemsResponse([{ id: 'i1', nome: 'Farinha', quantidade: '200.000', unidade: 'g', checkedAt: null }])
          : itemsResponse([])
      },
      deleteItem: (url) => {
        deletedUrl = url
        return { status: 200, body: { ok: true } }
      },
    })
    sessionState = authed()
    renderView()

    await waitFor(() => expect(screen.getByText('200 g de Farinha')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: `${M.remover}: Farinha` }))
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Farinha')
    fireEvent.click(inDialog(M.remover))

    await waitFor(() => expect(deletedUrl).toContain('/items/i1'))
    await waitFor(() => expect(screen.getByText(M.vazia)).toBeInTheDocument())
  })

  it('remover sem confirmar: NÃO chama DELETE', async () => {
    const deleteItem = vi.fn(() => ({ status: 200, body: { ok: true } }))
    mockFetchEdit({
      get: () => itemsResponse([{ id: 'i1', nome: 'Farinha', quantidade: '200.000', unidade: 'g', checkedAt: null }]),
      deleteItem,
    })
    sessionState = authed()
    renderView()

    await waitFor(() => expect(screen.getByText('200 g de Farinha')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: `${M.remover}: Farinha` }))
    fireEvent.click(inDialog(M.cancelar))

    expect(deleteItem).not.toHaveBeenCalled()
  })

  it('check-off (D) E edição (C) coexistem: a mesma linha tem checkbox + editar + remover', async () => {
    mockFetchEdit({
      get: () => itemsResponse([{ id: 'i1', nome: 'Arroz', quantidade: '1.000', unidade: 'kg', checkedAt: null }]),
    })
    sessionState = authed()
    renderView()

    await waitFor(() => expect(screen.getByText('1 kg de Arroz')).toBeInTheDocument())
    expect(screen.getByRole('checkbox')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `${M.editarQuantidade}: Arroz` })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `${M.remover}: Arroz` })).toBeInTheDocument()
  })
})

describe('ShoppingListItemsView (ADR-0038 — guardar marcados na despensa)', () => {
  function mockToPantry(res: { status: number; body: unknown }) {
    const calls: string[] = []
    const impl = vi.fn(async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      calls.push(`${method} ${url}`)
      if (method === 'GET' && url.includes('/items')) {
        const result = itemsResponse([
          { id: 'i1', nome: 'Arroz', quantidade: null, unidade: null, checkedAt: '2026-09-28T00:00:00.000Z' },
        ])
        return { ok: true, status: 200, json: async () => result } as Response
      }
      if (method === 'POST' && url.endsWith('/items/checked/to-pantry')) {
        return { ok: res.status < 300, status: res.status, json: async () => res.body } as Response
      }
      throw new Error(`fetch não mockado: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', impl)
    return calls
  }

  it('chama o POST .../items/checked/to-pantry e mostra o aviso com o link da Despensa', async () => {
    const calls = mockToPantry({ status: 200, body: { ok: true, added: 2, existing: 0 } })
    sessionState = authed()
    renderView()
    const button = await screen.findByRole('button', { name: M.guardarNaDespensa })
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.click(button)
    expect(await screen.findByRole('status')).toHaveTextContent(M.guardadosNaDespensa.replace('{n}', '2'))
    expect(screen.getByRole('link', { name: M.abrirDespensa })).toHaveAttribute('href', '/pt-BR/me/pantry')
    expect(calls).toContain('POST /api/me/shopping-lists/list-1/items/checked/to-pantry')
  })

  it('Despensa cheia (422) mostra o erro localizado, sem link', async () => {
    mockToPantry({ status: 422, body: { error: 'despensa_cheia' } })
    sessionState = authed()
    renderView()
    const button = await screen.findByRole('button', { name: M.guardarNaDespensa })
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.click(button)
    expect(await screen.findByRole('alert')).toHaveTextContent(M.erroDespensaCheia)
    expect(screen.queryByRole('link', { name: M.abrirDespensa })).not.toBeInTheDocument()
  })
})

describe('ShoppingListItemsView — falhas visíveis (revisão geral E1, E2, E3)', () => {
  type Reply = { status: number; body?: unknown } | 'offline'
  const ITEM: Item = { id: 'i1', nome: 'Farinha', quantidade: null, unidade: null, checkedAt: null }
  const OTHER: Item = { id: 'i2', nome: 'Ovo', quantidade: null, unidade: null, checkedAt: null }

  /** Cada verbo responde o próximo item da sua fila; a última resposta se repete. */
  function mockQueue(queues: Partial<Record<'GET' | 'PATCH' | 'DELETE', Reply[]>>) {
    const impl = vi.fn(async (_input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const queue = queues[(init?.method ?? 'GET') as 'GET']
      if (!queue) throw new Error(`fetch não mockado: ${init?.method}`)
      const reply = queue.length > 1 ? queue.shift()! : queue[0]!
      if (reply === 'offline') throw new TypeError('Failed to fetch')
      return {
        ok: reply.status < 300,
        status: reply.status,
        json: async () => reply.body ?? {},
      } as Response
    })
    vi.stubGlobal('fetch', impl)
    sessionState = authed()
    return impl
  }
  const ok = (items: Item[]): Reply => ({ status: 200, body: itemsResponse(items, 'Mercado') })

  it('o nome da lista é o título da página', async () => {
    mockQueue({ GET: [ok([ITEM])] })
    renderView()
    expect(await screen.findByRole('heading', { level: 1, name: 'Mercado' })).toBeInTheDocument()
  })

  it('sem rede no carregamento: erro visível em vez de "Carregando…" para sempre, e tentar de novo', async () => {
    mockQueue({ GET: ['offline', ok([ITEM])] })
    renderView()
    expect(await screen.findByRole('alert')).toHaveTextContent(M.erroCarregarLista)
    fireEvent.click(screen.getByRole('button', { name: ptBR.system.retry }))
    expect(await screen.findByText('Farinha')).toBeInTheDocument()
  })

  it('lista que não existe: diz que não existe e leva ao índice', async () => {
    mockQueue({ GET: [{ status: 404 }] })
    renderView()
    expect(await screen.findByText(M.naoEncontrada)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: M.verListas })).toHaveAttribute('href', '/pt-BR/me/shopping-lists')
  })

  it('marcar sem rede: a caixa volta, o erro aparece na linha e os itens ficam na tela', async () => {
    mockQueue({ GET: [ok([ITEM])], PATCH: ['offline'] })
    renderView()
    fireEvent.click(await screen.findByRole('checkbox'))
    expect(await screen.findByRole('alert')).toHaveTextContent(M.erroSalvarItem)
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    expect(screen.getByText('Farinha')).toBeInTheDocument()
  })

  it('duas marcações que falham: cada linha avisa a sua', async () => {
    mockQueue({ GET: [ok([ITEM, OTHER])], PATCH: ['offline'] })
    renderView()
    const [first, second] = await screen.findAllByRole('checkbox')
    fireEvent.click(first!)
    fireEvent.click(second!)
    await waitFor(() => expect(screen.getAllByText(M.erroSalvarItem)).toHaveLength(2))
  })

  it('marcar recusado pelo servidor: a caixa volta e a linha avisa', async () => {
    mockQueue({ GET: [ok([ITEM])], PATCH: [{ status: 500 }] })
    renderView()
    fireEvent.click(await screen.findByRole('checkbox'))
    expect(await screen.findByText(M.erroSalvarItem)).toBeInTheDocument()
    expect(screen.getByRole('checkbox')).not.toBeChecked()
  })

  it('revalidação da sessão que falha sem rede não troca a lista por "entre na sua conta"', async () => {
    mockQueue({ GET: [ok([ITEM])] })
    sessionState = { ...authed(), error: { status: 0 } }
    renderView()
    expect(await screen.findByText('Farinha')).toBeInTheDocument()
    expect(screen.queryByText(M.precisaEntrar)).not.toBeInTheDocument()
  })

  it('sessão que nem chegou a responder: nova tentativa, não convite de entrar', async () => {
    const impl = mockQueue({})
    const refetch = vi.fn()
    sessionState = { data: null, error: { status: 0 }, isPending: false, refetch } as SessionState
    renderView()
    fireEvent.click(screen.getByRole('button', { name: ptBR.system.retry }))
    expect(refetch).toHaveBeenCalled()
    expect(screen.queryByText(M.precisaEntrar)).not.toBeInTheDocument()
    expect(impl).not.toHaveBeenCalled()
  })

  it.each([
    ['servidor recusa', { status: 500 } as Reply],
    ['sem rede', 'offline' as Reply],
  ])('remover falha (%s): o diálogo fica aberto com o erro, e tentar de novo conclui', async (_, failure) => {
    mockQueue({ GET: [ok([ITEM, OTHER]), ok([OTHER])], DELETE: [failure, { status: 200 }] })
    renderView()
    fireEvent.click(await screen.findByRole('button', { name: `${M.remover}: Farinha` }))
    fireEvent.click(inDialog(M.remover))
    expect(await within(screen.getByRole('alertdialog')).findByRole('alert')).toHaveTextContent(M.erroRemover)
    fireEvent.click(inDialog(ptBR.system.retry))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(screen.queryByText('Farinha')).not.toBeInTheDocument()
    // O botão que abriu o diálogo sumiu com a linha: o foco vai para o item vizinho.
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /Ovo/ })).toHaveFocus())
  })

  it('apagou mas a recarga falhou: o item sai, a lista fica e há como atualizar', async () => {
    mockQueue({ GET: [ok([ITEM, OTHER]), 'offline', ok([OTHER])], DELETE: [{ status: 200 }] })
    renderView()
    fireEvent.click(await screen.findByRole('button', { name: `${M.remover}: Farinha` }))
    fireEvent.click(inDialog(M.remover))
    expect(await screen.findByText(M.erroAtualizar)).toBeInTheDocument()
    expect(screen.getByText('Ovo')).toBeInTheDocument()
    expect(screen.queryByText('Farinha')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: ptBR.system.retry }))
    await waitFor(() => expect(screen.queryByText(M.erroAtualizar)).not.toBeInTheDocument())
  })
})
