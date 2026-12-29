import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import type { RecipeView } from '@/domain/recipe-read'

/**
 * Teste jsdom do formulário de edição IN-PLACE + apagar (#21 UI / #61). `fetch` mockado no shape
 * REAL: `PATCH /api/recipes/[id]` ({ ok, was_public }) e `DELETE /api/recipes/[id]` (204).
 * `next/navigation` (router.refresh/push) e LocaleProvider reais (locale via provider).
 * Asserções: PATCH na privada (direto), confirmação ANTES de gravar na pública, diálogo de apagar
 * (role=alertdialog/Escape/foco de volta), en-US, sem âmbar.
 */

const refresh = vi.fn()
const push = vi.fn()
const replace = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh, push, replace }),
}))

import { LocaleProvider, useLocale } from '@/i18n/provider'
import { WithCozinhaVocab } from '../helpers/cozinha-vocab'
import { ptBR } from '@/i18n/messages/pt-BR'
import { enUS } from '@/i18n/messages/en-US'
import type { Locale } from '@/i18n/locale'
import { RecipeEditForm } from '@/components/recipe/recipe-edit-form'

const M = ptBR.edicaoPropria

function ownerView(over: Partial<RecipeView> = {}): RecipeView {
  return {
    id: 'r-1',
    name: 'Bolo simples',
    origin: 'ai_structured',
    schemaVersion: 1,
    body: { descricao: 'Doce caseiro', passos: ['Misture', 'Asse'], notas: null },
    facets: { cozinha: 'brasileira', categoria: 'sobremesa', tags: [] },
    porcoes: 4,
    dificuldade: 2,
    ingredients: [{ ordem: 0, quantidade: '2.000', unidade: 'xicara', rawText: 'farinha' }],
    translations: [],
    autoTranslationSignal: false,
    canManage: true,
    visibility: 'private',
    resultKind: 'success',
    ...over,
  }
}

type FetchResult = { status: number; body?: unknown }
function mockFetch(byMethod: (method: string) => FetchResult) {
  const impl = vi.fn(async (...args: Parameters<typeof fetch>) => {
    const init = args[1] as RequestInit | undefined
    const method = (init?.method ?? 'GET').toUpperCase()
    const r = byMethod(method)
    return {
      ok: r.status >= 200 && r.status < 300,
      status: r.status,
      json: async () => r.body ?? {},
    } as Response
  })
  vi.stubGlobal('fetch', impl)
  return impl
}

function renderForm(view: RecipeView, locale: Locale = 'pt-BR') {
  return render(
    <LocaleProvider initialLocale={locale}>
      <WithCozinhaVocab>
        <RecipeEditForm view={view} />
      </WithCozinhaVocab>
    </LocaleProvider>,
  )
}

/** Botão de teste que troca o locale do provider em runtime (espelha o rodapé). */
function SwitchLocale({ to, label }: { to: Locale; label: string }) {
  const { setLocale } = useLocale()
  return (
    <button type="button" onClick={() => setLocale(to)}>
      {label}
    </button>
  )
}

function renderFormSwitchable(view: RecipeView, initialLocale: Locale, switchTo: Locale) {
  return render(
    <LocaleProvider initialLocale={initialLocale}>
      <WithCozinhaVocab>
        <SwitchLocale to={switchTo} label="trocar-idioma" />
        <RecipeEditForm view={view} />
      </WithCozinhaVocab>
    </LocaleProvider>,
  )
}

function semAmbar(container: HTMLElement) {
  expect(container.querySelector('[class*="aviso"]')).toBeNull()
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  refresh.mockClear()
  push.mockClear()
})

describe('RecipeEditForm (#21/#61)', () => {
  it('T1 — privada: prefilled; Salvar faz PATCH direto e router.refresh (sem diálogo)', async () => {
    const user = userEvent.setup()
    const fetchMock = mockFetch(() => ({ status: 200, body: { ok: true, was_public: false } }))
    renderForm(ownerView({ visibility: 'private' }))

    // Prefilled a partir da view.
    expect(screen.getByDisplayValue('Bolo simples')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Doce caseiro')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: M.editarPublicaConfirmar }))

    const call = fetchMock.mock.calls[0]
    expect(String(call[0])).toBe('/api/recipes/r-1')
    expect((call[1] as RequestInit).method).toBe('PATCH')
    expect(refresh).toHaveBeenCalled()
    // Nenhum diálogo abriu (privada não confirma).
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('T6 — tempo de preparo (#261): prefilled da view e enviado no PATCH', async () => {
    const user = userEvent.setup()
    const fetchMock = mockFetch(() => ({ status: 200, body: { ok: true, was_public: false } }))
    renderForm(ownerView({ visibility: 'private', tempoAtivoMin: 20, tempoTotalMin: 90 }))

    expect(screen.getByDisplayValue('20')).toBeInTheDocument()
    expect(screen.getByDisplayValue('90')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: M.editarPublicaConfirmar }))
    const sent = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
    expect(sent.tempoAtivoMin).toBe(20)
    expect(sent.tempoTotalMin).toBe(90)
  })

  it('T7 — aviso inline quando tempo ativo > total (clamp acontece ao salvar)', async () => {
    const user = userEvent.setup()
    mockFetch(() => ({ status: 200, body: { ok: true, was_public: false } }))
    renderForm(ownerView({ visibility: 'private', tempoAtivoMin: 20, tempoTotalMin: 60 }))

    expect(screen.queryByText(ptBR.criar.tempoAtivoExcedeTotal)).toBeNull()

    const ativo = screen.getByLabelText(ptBR.criar.tempoAtivoMin)
    await user.clear(ativo)
    await user.type(ativo, '100')

    expect(screen.getByText(ptBR.criar.tempoAtivoExcedeTotal)).toBeInTheDocument()
  })

  it('#131 — edição visual com imageReviewSuggested ⇒ mesmo endereço com ?reviewImage=1', async () => {
    window.history.replaceState(null, '', '/pt-BR/recipes/bolo-simples')
    const user = userEvent.setup()
    mockFetch(() => ({ status: 200, body: { ok: true, was_public: false, imageReviewSuggested: true } }))
    renderForm(ownerView({ visibility: 'private' }))

    await user.click(screen.getByRole('button', { name: M.editarPublicaConfirmar }))

    expect(replace).toHaveBeenCalledWith('/pt-BR/recipes/bolo-simples?reviewImage=1')
    expect(refresh).toHaveBeenCalled()
  })

  it('despublicar navega pela forma UUID (reler o mesmo endereço duplicaria a tela no caminho do dono)', async () => {
    replace.mockClear()
    window.history.replaceState(null, '', '/pt-BR/recipes/bolo-simples')
    const user = userEvent.setup()
    mockFetch(() => ({ status: 200, body: { ok: true, was_public: true } }))
    renderForm(ownerView({ visibility: 'public' }))

    await user.click(screen.getByRole('checkbox', { name: new RegExp(ptBR.visibilidade.rascunhoTornarPublica) }))
    await user.click(screen.getByRole('button', { name: M.editarPublicaConfirmar }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: M.editarPublicaConfirmar }))

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/pt-BR/recipes/r-1'))
  })

  it('salvar vendo o original volta à tradução editada', async () => {
    replace.mockClear()
    window.history.replaceState(null, '', '/en-US/recipes/bolo-simples?original=pt-BR')
    const user = userEvent.setup()
    mockFetch(() => ({ status: 200, body: { ok: true, was_public: false } }))
    renderForm(ownerView({ visibility: 'private' }))

    await user.click(screen.getByRole('button', { name: M.editarPublicaConfirmar }))

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/en-US/recipes/bolo-simples'))
  })

  it('salvar sem revisão de foto só relê a página: navegar remontaria o detalhe e perderia o foco', async () => {
    replace.mockClear()
    refresh.mockClear()
    window.history.replaceState(null, '', '/pt-BR/recipes/bolo-simples')
    const user = userEvent.setup()
    mockFetch(() => ({ status: 200, body: { ok: true, was_public: false } }))
    renderForm(ownerView({ visibility: 'private' }))

    await user.click(screen.getByRole('button', { name: M.editarPublicaConfirmar }))

    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(replace).not.toHaveBeenCalled()
  })

  it('T2 — pública: Salvar abre confirmação ANTES do PATCH; confirmar dispara o PATCH', async () => {
    const user = userEvent.setup()
    const fetchMock = mockFetch(() => ({ status: 200, body: { ok: true, was_public: true } }))
    renderForm(ownerView({ visibility: 'public' }))

    await user.click(screen.getByRole('button', { name: M.editarPublicaConfirmar }))
    // O PATCH ainda NÃO rodou: abriu o diálogo de confirmação.
    expect(fetchMock).not.toHaveBeenCalled()
    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveAccessibleName(M.editarPublicaTitulo)
    expect(within(dialog).getByText(M.editarPublicaAviso)).toBeInTheDocument()

    // Confirmar grava.
    await user.click(within(dialog).getByRole('button', { name: M.editarPublicaConfirmar }))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe('PATCH')
  })

  it('T3 — apagar: diálogo a11y (role/nome), Escape fecha e devolve o foco; confirmar DELETE', async () => {
    const user = userEvent.setup()
    const fetchMock = mockFetch((method) =>
      method === 'DELETE' ? { status: 204 } : { status: 200, body: { ok: true, was_public: false } },
    )
    const { container } = renderForm(ownerView({ visibility: 'private' }))

    const apagarBtn = screen.getByRole('button', { name: ptBR.minhasCriacoes.apagar })
    await user.click(apagarBtn)

    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveAccessibleName(M.apagarTitulo)
    expect(within(dialog).getByText(M.apagarAviso)).toBeInTheDocument()
    semAmbar(container)

    // Escape fecha e devolve o foco ao gatilho.
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await waitFor(() => expect(apagarBtn).toHaveFocus())

    // Reabre e confirma o apagar → DELETE + navega pra /me/recipes.
    await user.click(apagarBtn)
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: M.apagarConfirmar }),
    )
    const del = fetchMock.mock.calls.find((c) => (c[1] as RequestInit).method === 'DELETE')
    expect(del).toBeDefined()
    expect(String(del![0])).toBe('/api/recipes/r-1')
    expect(push).toHaveBeenCalledWith('/pt-BR/me/recipes')
  })

  it('T4 — en-US: confirmação de apagar em inglês', async () => {
    const user = userEvent.setup()
    mockFetch(() => ({ status: 204 }))
    renderForm(ownerView({ visibility: 'private' }), 'en-US')
    await user.click(screen.getByRole('button', { name: enUS.minhasCriacoes.apagar }))
    expect(within(screen.getByRole('alertdialog')).getByText(enUS.edicaoPropria.apagarAviso)).toBeInTheDocument()
  })

  it('T5 — PATCH usa o locale ATUAL (trocado no rodapé), não o do render inicial', async () => {
    const user = userEvent.setup()
    const fetchMock = mockFetch(() => ({ status: 200, body: { ok: true, was_public: false } }))
    // Renderiza em pt-BR (privada, salva direto) e troca para en-US no meio da edição.
    renderFormSwitchable(ownerView({ visibility: 'private' }), 'pt-BR', 'en-US')

    await user.click(screen.getByRole('button', { name: 'trocar-idioma' }))
    // Após a troca, os rótulos vêm de en-US.
    await user.click(screen.getByRole('button', { name: enUS.edicaoPropria.editarPublicaConfirmar }))

    const call = fetchMock.mock.calls[0]
    expect((call[1] as RequestInit).method).toBe('PATCH')
    const sent = JSON.parse((call[1] as RequestInit).body as string)
    // O PATCH carrega o locale ATUAL (en-US), não o estático do primeiro render.
    expect(sent.locale).toBe('en-US')
  })

  it('T6 — PATCH que falha na pública: fecha o diálogo E mostra o alerta de erro', async () => {
    const user = userEvent.setup()
    mockFetch(() => ({ status: 500 }))
    renderForm(ownerView({ visibility: 'public' }))

    // Pública: Salvar abre confirmação; confirmar dispara o PATCH (que falha).
    await user.click(screen.getByRole('button', { name: M.editarPublicaConfirmar }))
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: M.editarPublicaConfirmar }),
    )

    // Diálogo fechou (overlay não esconde mais o erro) e o alerta ficou visível.
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(await screen.findByRole('alert')).toHaveTextContent(ptBR.system.error)
  })

  it('T7 — DELETE que falha: fecha o diálogo E mostra o alerta de erro', async () => {
    const user = userEvent.setup()
    mockFetch((method) => (method === 'DELETE' ? { status: 500 } : { status: 200 }))
    renderForm(ownerView({ visibility: 'private' }))

    await user.click(screen.getByRole('button', { name: ptBR.minhasCriacoes.apagar }))
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: M.apagarConfirmar }),
    )

    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(await screen.findByRole('alert')).toHaveTextContent(M.apagarErro)
  })

  // #319 "Outra": cozinha gravada FORA do vocabulário ativo = termo suggested ⇒ abre em modo Outra,
  // campo pré-preenchido com o SLUG; o Salvar manda cozinhaOutra (precedência) e cozinha null.
  it('T8 — pré-preenche o modo Outra com o slug suggested e manda cozinhaOutra no PATCH', async () => {
    const user = userEvent.setup()
    const fetchMock = mockFetch(() => ({ status: 200, body: { ok: true, was_public: false } }))
    // 'georgiana' NÃO está no vocabulário ativo (COZINHA_SEED) ⇒ é um suggested.
    renderForm(ownerView({ visibility: 'private', facets: { cozinha: 'georgiana', categoria: 'sobremesa', tags: [] } }))

    // O campo livre já aparece pré-preenchido com o slug (melhor texto disponível até #320).
    const input = screen.getByLabelText(ptBR.criarWizard.cozinhaOutraLabel)
    expect(input).toHaveValue('georgiana')

    await user.click(screen.getByRole('button', { name: M.editarPublicaConfirmar }))
    const sent = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)
    expect(sent.cozinhaOutra).toBe('georgiana')
    expect(sent.cozinha).toBeNull()
  })
})
