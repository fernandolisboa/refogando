import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, waitFor, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { useState, type ReactNode } from 'react'
import type { RecipeView } from '@/domain/recipe-read'

/**
 * Texto digitado não se perde sem pergunta (ADR-0067): a gaveta "Nova receita" e o modal "Editar" pedem
 * confirmação em todo caminho que o descartaria, e só quando há texto. Junto, o convite ao Visitante e o
 * `<h1>` da `/create`.
 */

const nav: { pathname: string | null } = { pathname: null }
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

const linkClicks: string[] = []
vi.mock('next/link', () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a
      href={href}
      {...rest}
      onClick={(e) => {
        e.preventDefault()
        linkClicks.push(href)
      }}
    >
      {children}
    </a>
  ),
}))

let sessionState: { data: unknown; error: unknown; isPending: boolean }
vi.mock('@/lib/auth-client', () => ({
  useSession: () => sessionState,
}))

import { LocaleProvider } from '@/i18n/provider'
import { WithCozinhaVocab } from '../helpers/cozinha-vocab'
import { ptBR } from '@/i18n/messages/pt-BR'
import { CreateDrawer } from '@/components/recipe/create-drawer'
import { CreateShellClient } from '@/components/recipe/create-shell-client'
import { RecipeEditModal } from '@/components/recipe/recipe-edit-modal'
import { CatalogEditModal } from '@/components/admin/catalog-edit-modal'
import { forceReload, resetForcedReloadForTests } from '@/lib/forced-reload'

const D = ptBR.criarDrawer
const M = ptBR.criar
const X = ptBR.descarte
const E = ptBR.edicaoPropria

beforeEach(() => {
  sessionState = {
    data: { user: { id: 'u-1', name: 'Ana', plan: 'free' }, session: { id: 's-1' } },
    error: null,
    isPending: false,
  }
  nav.pathname = null
  linkClicks.length = 0
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  delete (window as { navigation?: unknown }).navigation
})

function Drawer({ initialQ }: { initialQ?: string }) {
  const [open, setOpen] = useState(true)
  return (
    <LocaleProvider initialLocale="pt-BR">
      <WithCozinhaVocab>
        <CreateDrawer open={open} onOpenChange={setOpen} initialQ={initialQ} />
      </WithCozinhaVocab>
    </LocaleProvider>
  )
}

const card = (name: string) => screen.getByRole('button', { name: new RegExp(name) })
const gaveta = () => screen.queryByRole('dialog')
const pergunta = () => screen.queryByRole('alertdialog')

async function digitarNoPrompt(user: ReturnType<typeof userEvent.setup>, texto = 'um refogado de abobrinha') {
  await user.click(card(D.metodoPromptTitulo))
  await user.type(screen.getByLabelText(M.textareaLabel), texto)
}

describe('gaveta "Nova receita" — texto não se perde sem pergunta', () => {
  it('Escape com texto pergunta; "Continuar aqui" mantém o texto e devolve o foco ao campo', async () => {
    const user = userEvent.setup()
    render(<Drawer />)
    await digitarNoPrompt(user)

    await user.keyboard('{Escape}')
    expect(pergunta()).toHaveAccessibleName(X.titulo)

    await user.click(screen.getByRole('button', { name: X.continuar }))
    expect(pergunta()).toBeNull()
    expect(screen.getByLabelText(M.textareaLabel)).toHaveValue('um refogado de abobrinha')
    await waitFor(() => expect(screen.getByLabelText(M.textareaLabel)).toHaveFocus())
  })

  it('o X com texto pergunta; "Descartar" fecha', async () => {
    const user = userEvent.setup()
    render(<Drawer />)
    await digitarNoPrompt(user)

    await user.click(screen.getByRole('button', { name: D.fechar }))
    await user.click(screen.getByRole('button', { name: X.descartar }))
    await waitFor(() => expect(gaveta()).toBeNull())
    expect(pergunta()).toBeNull()
  })

  it('texto digitado e apagado: fecha direto', async () => {
    const user = userEvent.setup()
    render(<Drawer />)
    await digitarNoPrompt(user, 'abc')
    await user.clear(screen.getByLabelText(M.textareaLabel))

    await user.keyboard('{Escape}')
    expect(pergunta()).toBeNull()
    await waitFor(() => expect(gaveta()).toBeNull())
  })

  it('voltar ao picker com texto pergunta antes de desmontar o caminho', async () => {
    const user = userEvent.setup()
    render(<Drawer />)
    await digitarNoPrompt(user)

    await user.click(screen.getByRole('button', { name: D.voltar }))
    expect(pergunta()).not.toBeNull()
    await user.click(screen.getByRole('button', { name: X.descartar }))
    expect(screen.queryByLabelText(M.textareaLabel)).toBeNull()
    expect(card(D.metodoPromptTitulo)).toBeInTheDocument()
  })

  it('wizard: o "voltar" do primeiro passo com texto pergunta', async () => {
    const user = userEvent.setup()
    render(<Drawer />)
    await user.click(card(D.metodoEstruturadoTitulo))
    await user.click(screen.getByRole('button', { name: ptBR.criarWizard.modoDeUmaVez }))
    await user.type(screen.getByLabelText(ptBR.criarWizard.bulkLabel), 'cebola, alho')

    await user.click(screen.getAllByRole('button', { name: D.voltar })[0]!)
    expect(pergunta()).not.toBeNull()
    await user.click(screen.getByRole('button', { name: X.continuar }))
    expect(screen.getByLabelText(ptBR.criarWizard.bulkLabel)).toHaveValue('cebola, alho')
  })

  it('conversa: mensagem digitada e não enviada também conta', async () => {
    const user = userEvent.setup()
    render(<Drawer />)
    await user.click(card(D.metodoConversaTitulo))
    await user.type(screen.getByLabelText(ptBR.conversa.inputLabel), 'quero jantar')

    await user.keyboard('{Escape}')
    expect(pergunta()).not.toBeNull()
  })

  it('troca de rota com texto: a gaveta fica aberta e pergunta', async () => {
    const user = userEvent.setup()
    nav.pathname = '/pt-BR'
    const { rerender } = render(<Drawer />)
    await digitarNoPrompt(user)

    nav.pathname = '/pt-BR/me/recipes'
    rerender(<Drawer />)
    await waitFor(() => expect(pergunta()).not.toBeNull())
    await user.click(screen.getByRole('button', { name: X.continuar }))
    expect(screen.getByLabelText(M.textareaLabel)).toHaveValue('um refogado de abobrinha')
  })

  it('link da gaveta com texto: pergunta antes de navegar; confirmado, segue o link', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 429, json: async () => ({ error: 'limite_geracao' }) })),
    )
    render(<Drawer />)
    await digitarNoPrompt(user)
    await user.click(screen.getByRole('button', { name: M.gerar }))
    const link = await screen.findByRole('link', { name: ptBR.upsell.cta })

    await user.click(link)
    expect(linkClicks).toEqual([])
    expect(pergunta()).not.toBeNull()

    await user.click(screen.getByRole('button', { name: X.descartar }))
    expect(linkClicks).toEqual(['/pt-BR/plano'])
    await waitFor(() => expect(gaveta()).toBeNull())
  })

  it('recarregar ou fechar a aba: o aviso do navegador só com texto', async () => {
    const user = userEvent.setup()
    render(<Drawer />)
    const unload = () => {
      const e = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(e)
      return e.defaultPrevented
    }
    await user.click(card(D.metodoPromptTitulo))
    expect(unload()).toBe(false)
    await user.type(screen.getByLabelText(M.textareaLabel), 'abc')
    expect(unload()).toBe(true)
  })

  it('recarga por perda de sessão não é segurada pelo aviso (ADR-0028)', async () => {
    const user = userEvent.setup()
    render(<Drawer />)
    await digitarNoPrompt(user)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    forceReload()

    const e = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(e)
    expect(e.defaultPrevented).toBe(false)
    resetForcedReloadForTests()
  })

  it('voltar do navegador (Navigation API) com texto: cancela, pergunta e só então navega', async () => {
    const user = userEvent.setup()
    const navigation = Object.assign(new EventTarget(), { traverseTo: vi.fn(() => ({})) })
    ;(window as { navigation?: unknown }).navigation = navigation
    const voltar = (navigationType = 'traverse') => {
      const e = Object.assign(new Event('navigate', { cancelable: true }), {
        navigationType,
        destination: { key: 'anterior' },
      })
      act(() => {
        navigation.dispatchEvent(e)
      })
      return e.defaultPrevented
    }
    render(<Drawer />)
    await user.click(card(D.metodoPromptTitulo))
    expect(voltar()).toBe(false)
    await user.type(screen.getByLabelText(M.textareaLabel), 'abc')
    expect(voltar('push')).toBe(false)

    expect(voltar()).toBe(true)
    expect(navigation.traverseTo).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: X.descartar }))
    expect(navigation.traverseTo).toHaveBeenCalledWith('anterior')
    await waitFor(() => expect(gaveta()).toBeNull())
  })
})

describe('gaveta "Nova receita" — quando não há o que perder', () => {
  it('termo vindo da Busca, sem edição: fecha direto', async () => {
    const user = userEvent.setup()
    render(<Drawer initialQ="abobrinha" />)
    expect(screen.getByLabelText(M.textareaLabel)).toHaveValue('abobrinha')

    await user.keyboard('{Escape}')
    expect(pergunta()).toBeNull()
    await waitFor(() => expect(gaveta()).toBeNull())
  })

  it('com a Receita gerada na tela: fecha direto', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url).includes('/api/generations')
          ? { ok: true, status: 201, json: async () => ({ outcome: 'success', recipeId: 'r-1', advisory: null }) }
          : { ok: false, status: 404, json: async () => ({ error: 'not_found' }) },
      ),
    )
    render(<Drawer />)
    await digitarNoPrompt(user)
    await user.click(screen.getByRole('button', { name: M.gerar }))
    await waitFor(() => expect(screen.queryByRole('button', { name: M.gerar })).toBeNull())

    await user.keyboard('{Escape}')
    expect(pergunta()).toBeNull()
    await waitFor(() => expect(gaveta()).toBeNull())
  })
})

describe('gaveta "Nova receita" — Visitante', () => {
  beforeEach(() => {
    sessionState = { data: null, error: null, isPending: false }
  })

  it('o picker avisa antes de escolher e oferece criar conta e entrar', () => {
    render(<Drawer />)
    expect(screen.getByText(M.precisaEntrar)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: ptBR.auth.criarConta })).toHaveAttribute(
      'href',
      '/pt-BR/sign-up?returnTo=%2Fcreate',
    )
    expect(screen.getByRole('link', { name: ptBR.nav.signIn })).toBeInTheDocument()
  })

  it('o formulário estruturado não deixa preencher sem conta', async () => {
    const user = userEvent.setup()
    render(<Drawer />)
    await user.click(card(D.metodoEstruturadoTitulo))
    expect(screen.getByRole('link', { name: ptBR.auth.criarConta })).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).toBeNull()
  })
})

describe('/create — título principal', () => {
  it('um só `<h1>`: o da gaveta aberta; fechada, o da página, com botão para reabrir', async () => {
    const user = userEvent.setup()
    render(
      <LocaleProvider initialLocale="pt-BR">
        <WithCozinhaVocab>
          <CreateShellClient />
        </WithCozinhaVocab>
      </LocaleProvider>,
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(D.tituloPicker)
    await user.click(card(D.metodoPromptTitulo))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(D.tituloPrompt)

    await user.click(screen.getByRole('button', { name: D.fechar }))
    await waitFor(() => expect(gaveta()).toBeNull())
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(M.titulo)
    await user.click(screen.getByRole('button', { name: D.kicker }))
    expect(gaveta()).not.toBeNull()
  })
})

describe('modal "Editar" — edição não salva', () => {
  const view: RecipeView = {
    id: 'r-1',
    name: 'Bolo simples',
    origin: 'ai_structured',
    schemaVersion: 1,
    body: { descricao: 'Doce caseiro', passos: ['Misture'], notas: null },
    facets: { cozinha: 'brasileira', categoria: 'sobremesa', tags: [] },
    porcoes: 4,
    dificuldade: 2,
    ingredients: [{ ordem: 0, quantidade: '2.000', unidade: 'xicara', rawText: 'farinha' }],
    translations: [],
    autoTranslationSignal: false,
    canManage: true,
    visibility: 'private',
    resultKind: 'success',
  }

  async function abrir(user: ReturnType<typeof userEvent.setup>) {
    render(
      <LocaleProvider initialLocale="pt-BR">
        <WithCozinhaVocab>
          <RecipeEditModal view={view} />
        </WithCozinhaVocab>
      </LocaleProvider>,
    )
    await user.click(screen.getByRole('button', { name: ptBR.minhasCriacoes.editar }))
    return screen.findByRole('dialog')
  }

  it('o campo do nome se chama "Título"', async () => {
    const user = userEvent.setup()
    const modal = await abrir(user)
    expect(within(modal).getByLabelText(E.campoTitulo)).toHaveValue('Bolo simples')
  })

  it('sem mudança (mesmo depois de acrescentar um ingrediente em branco): Escape fecha direto', async () => {
    const user = userEvent.setup()
    await abrir(user)
    await user.click(screen.getByRole('button', { name: M.adicionarIngrediente }))
    await user.keyboard('{Escape}')
    expect(pergunta()).toBeNull()
    await waitFor(() => expect(gaveta()).toBeNull())
  })

  it.each([
    ['Escape', async (u: ReturnType<typeof userEvent.setup>) => u.keyboard('{Escape}')],
    ['X', async (u: ReturnType<typeof userEvent.setup>) => u.click(screen.getByRole('button', { name: E.modalFechar }))],
    [
      'Cancelar',
      async (u: ReturnType<typeof userEvent.setup>) =>
        u.click(screen.getByRole('button', { name: E.editarPublicaCancelar })),
    ],
  ])('com mudança, %s pergunta; continuar preserva, descartar fecha', async (_nome, fechar) => {
    const user = userEvent.setup()
    await abrir(user)
    await user.type(screen.getByLabelText(E.campoTitulo), ' de fubá')

    await fechar(user)
    expect(pergunta()).not.toBeNull()
    await user.click(screen.getByRole('button', { name: X.continuar }))
    expect(screen.getByLabelText(E.campoTitulo)).toHaveValue('Bolo simples de fubá')

    await fechar(user)
    await user.click(screen.getByRole('button', { name: X.descartar }))
    await waitFor(() => expect(gaveta()).toBeNull())
  })

  it('com o salvar em voo, não se fecha nem se oferece descartar', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<never>(() => {})),
    )
    await abrir(user)
    await user.type(screen.getByLabelText(E.campoTitulo), ' de fubá')
    await user.click(screen.getByRole('button', { name: E.editarPublicaConfirmar }))

    expect(screen.getByRole('button', { name: E.editarPublicaCancelar })).toBeDisabled()
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: E.modalFechar }))
    expect(pergunta()).toBeNull()
    expect(gaveta()).not.toBeNull()
  })

  it('depois de salvar o conteúdo, só a visibilidade pendente ainda conta como mudança', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const falha = url.endsWith('/publish')
        return { ok: !falha, status: falha ? 500 : 200, json: async () => ({}) }
      }),
    )
    await abrir(user)
    await user.type(screen.getByLabelText(E.campoTitulo), ' de fubá')
    await user.click(screen.getByRole('checkbox', { name: new RegExp(ptBR.visibilidade.rascunhoTornarPublica) }))
    await user.click(screen.getByRole('button', { name: E.editarPublicaConfirmar }))
    await screen.findByText(ptBR.visibilidade.erroVisibilidadeParcial)

    // Só a visibilidade segue pendente: ainda pergunta, porque a escolha se perderia.
    await user.keyboard('{Escape}')
    expect(pergunta()).not.toBeNull()
    await user.click(screen.getByRole('button', { name: X.continuar }))
    // Desfeita a escolha, o conteúdo já salvo não conta como texto a perder.
    await user.click(screen.getByRole('checkbox', { name: new RegExp(ptBR.visibilidade.rascunhoTornarPublica) }))
    await user.keyboard('{Escape}')
    expect(pergunta()).toBeNull()
    await waitFor(() => expect(gaveta()).toBeNull())
  })

  it('fila de catálogo: com mudança, fechar também pergunta', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    render(
      <LocaleProvider initialLocale="pt-BR">
        <WithCozinhaVocab>
          <CatalogEditModal view={view} open onOpenChange={onOpenChange} onSaved={vi.fn()} />
        </WithCozinhaVocab>
      </LocaleProvider>,
    )
    await user.type(screen.getByLabelText(E.campoTitulo), ' de fubá')

    await user.keyboard('{Escape}')
    expect(onOpenChange).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: X.descartar }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})
