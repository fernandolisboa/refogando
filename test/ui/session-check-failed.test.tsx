import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import type { ReactNode } from 'react'
import type { RecipeView } from '@/domain/recipe-read'

/**
 * A 1ª leitura da sessão falha (R18 da revisão geral): sem `data` e com um erro que não é 401, não se sabe se a
 * pessoa entrou. Criar e a Receita não podem convidar a entrar; mostram UM aviso com nova tentativa, e a tela
 * volta sozinha quando a sessão responde. O 401 (o servidor disse "sem sessão") segue sendo Visitante.
 */

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/pt-BR/recipes/bolo',
}))
vi.mock('next/link', () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={typeof href === 'string' ? href : '#'} {...rest}>
      {children}
    </a>
  ),
}))

const refetch = vi.fn()
const base = { data: null as unknown, error: null as unknown, isPending: false, isRefetching: false, refetch }
const FALHA = { ...base, error: { status: 0 } }
const PENDENTE = { ...base, isPending: true, isRefetching: true }
const VISITANTE = { ...base, error: { status: 401 } }
const LOGADO = { ...base, data: { user: { id: 'u-1', name: 'Ana', plan: 'free' }, session: { id: 's-1' } } }
let session: typeof base
vi.mock('@/lib/auth-client', () => ({ useSession: () => session }))

import { LocaleProvider } from '@/i18n/provider'
import { ptBR } from '@/i18n/messages/pt-BR'
import { WithCozinhaVocab } from '../helpers/cozinha-vocab'
import { forgetConfirmedVisitor } from '@/lib/use-account-view'
import { AccountCheckNotice } from '@/components/account-check-notice'
import { CreateDrawer } from '@/components/recipe/create-drawer'
import { ConversaFocusedView } from '@/components/recipe/conversa-focused-view'
import { PortionScaleProvider } from '@/components/recipe/recipe-portion-scale-context'
import { RecipeDetailActions } from '@/components/recipe/recipe-detail-actions'
import { RecipeEngagementControls } from '@/components/recipe/recipe-engagement-controls'
import { RecipeMealPlanButton } from '@/components/recipe/recipe-meal-plan-button'
import { RecipeReviewSection } from '@/components/recipe/recipe-review-section'
import { RecipeShoppingListButton } from '@/components/recipe/recipe-shopping-list-button'

const AVISO = ptBR.system.contaNaoVerificada
const D = ptBR.criarDrawer

const view = {
  id: 'r-1',
  name: 'Bolo',
  origin: 'catalog',
  schemaVersion: 1,
  body: { descricao: '', passos: ['Asse'], notas: null },
  facets: { cozinha: null, categoria: null, tags: [] },
  porcoes: 4,
  dificuldade: null,
  ingredients: [],
  translations: [],
  autoTranslationSignal: false,
} as unknown as RecipeView

/** As partes da página da Receita que dependem da sessão, como em `DetailChrome`. */
function Receita() {
  return (
    <LocaleProvider initialLocale="pt-BR">
      <PortionScaleProvider originalPorcoes={4}>
        <RecipeMealPlanButton recipeId="r-1" porcoesReceita={4} />
        <RecipeShoppingListButton recipeId="r-1" porcoesReceita={4} />
        <RecipeEngagementControls recipeId="r-1" />
        <AccountCheckNotice />
        <RecipeReviewSection recipeId="r-1" initialReviews={[]} initialAverage={null} initialCount={0} canManage={false} />
        <RecipeDetailActions view={view} locale="pt-BR" />
      </PortionScaleProvider>
    </LocaleProvider>
  )
}

function Criar(props: Partial<Parameters<typeof CreateDrawer>[0]>) {
  return (
    <LocaleProvider initialLocale="pt-BR">
      <WithCozinhaVocab>
        <CreateDrawer open onOpenChange={() => {}} {...props} />
      </WithCozinhaVocab>
    </LocaleProvider>
  )
}

const convites = () => document.querySelectorAll('a[href*="/sign-in"], a[href*="/sign-up"]')
const fetchMock = vi.fn()

beforeEach(() => {
  forgetConfirmedVisitor()
  session = FALHA
  refetch.mockClear()
  fetchMock.mockReset().mockImplementation(async () => new Response('{}', { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('Receita com a leitura da sessão falhando', () => {
  it('um aviso só, nenhum convite e nenhuma busca da conta; "Tentar de novo" relê a sessão', async () => {
    render(<Receita />)
    expect(convites()).toHaveLength(0)
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.getByRole('alert')).toHaveTextContent(AVISO)
    expect(screen.getByRole('heading', { name: ptBR.avaliacoes.titulo })).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: ptBR.system.retry }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('durante a nova tentativa mostra "Carregando", e com a sessão as ações voltam', async () => {
    const { rerender } = render(<Receita />)
    session = PENDENTE
    rerender(<Receita />)
    expect(screen.getByRole('status')).toHaveTextContent(ptBR.system.loading)
    session = LOGADO
    rerender(<Receita />)
    expect(await screen.findByRole('button', { name: ptBR.comunidade.salvar })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: ptBR.cardapio.planejarReceita })).toBeInTheDocument()
    expect(screen.queryByText(AVISO)).not.toBeInTheDocument()
    expect(screen.queryByText(ptBR.system.loading)).not.toBeInTheDocument()
    expect(convites()).toHaveLength(0)
  })

  it('a 1ª leitura ainda pendente não mostra nada', () => {
    session = PENDENTE
    render(<Receita />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(convites()).toHaveLength(0)
  })

  it('401 é Visitante: os convites de sempre, sem aviso', () => {
    session = VISITANTE
    render(<Receita />)
    expect(screen.queryByText(AVISO)).not.toBeInTheDocument()
    // Cardápio, lista de compras, salvar, avaliar e "criar minha versão".
    expect(convites()).toHaveLength(5)
  })
})

describe('Visitante confirmado que perde o sinal', () => {
  it('uma leitura seguinte que falha mantém os convites, também na próxima tela', () => {
    session = VISITANTE
    const { rerender, unmount } = render(<Receita />)
    session = PENDENTE
    rerender(<Receita />)
    session = FALHA
    rerender(<Receita />)
    expect(screen.queryByText(AVISO)).not.toBeInTheDocument()
    expect(convites()).toHaveLength(5)
    unmount()
    render(<Receita />)
    expect(convites()).toHaveLength(5)
  })

  it('depois de entrar na conta, a falha volta a ser "não sei"', () => {
    session = VISITANTE
    const { rerender } = render(<Receita />)
    session = LOGADO
    rerender(<Receita />)
    session = FALHA
    rerender(<Receita />)
    expect(screen.getByRole('alert')).toHaveTextContent(AVISO)
    expect(convites()).toHaveLength(0)
  })
})

describe('Criar com a leitura da sessão falhando', () => {
  it('escolha do caminho: aviso no lugar do convite, e os caminhos seguem na tela', () => {
    render(<Criar />)
    expect(convites()).toHaveLength(0)
    expect(screen.getByRole('alert')).toHaveTextContent(AVISO)
    expect(screen.getByRole('button', { name: new RegExp(D.metodoPromptTitulo) })).toBeInTheDocument()
  })

  it.each([
    ['Prompt aberto', D.metodoPromptTitulo],
    ['Estruturado', D.metodoEstruturadoTitulo],
    ['Conversa', D.metodoConversaTitulo],
  ])('%s: aviso no lugar do formulário, que aparece quando a sessão responde', async (_, titulo) => {
    const { rerender } = render(<Criar />)
    await userEvent.click(screen.getByRole('button', { name: new RegExp(titulo) }))
    expect(convites()).toHaveLength(0)
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    // O passo a passo do Estruturado não aparece sem o formulário.
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: ptBR.system.retry }))
    expect(refetch).toHaveBeenCalledTimes(1)
    session = PENDENTE
    rerender(<Criar />)
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    session = LOGADO
    rerender(<Criar />)
    expect((await screen.findAllByRole('textbox')).length).toBeGreaterThan(0)
    expect(screen.queryByText(AVISO)).not.toBeInTheDocument()
  })

  it('o termo vindo da Busca espera a sessão', () => {
    const { rerender } = render(<Criar initialQ="bolo de fubá" />)
    session = LOGADO
    rerender(<Criar initialQ="bolo de fubá" />)
    expect(screen.getByRole('textbox')).toHaveValue('bolo de fubá')
  })

  it('401 é Visitante: convite de sempre', () => {
    session = VISITANTE
    render(<Criar />)
    expect(convites()).toHaveLength(2)
    expect(screen.queryByText(AVISO)).not.toBeInTheDocument()
  })
})

describe('Retomar uma conversa com a leitura da sessão falhando', () => {
  const retomadas = () => fetchMock.mock.calls.filter(([url]) => String(url).includes('/api/creation-sessions/s-9'))
  const Focada = () => (
    <LocaleProvider initialLocale="pt-BR">
      <WithCozinhaVocab>
        <ConversaFocusedView resumeSessionId="s-9" />
      </WithCozinhaVocab>
    </LocaleProvider>
  )

  it.each([
    ['gaveta', () => <Criar resumeSessionId="s-9" />],
    ['vista focada', Focada],
  ])('%s: só busca a conversa quando a sessão responde', async (_, Tela) => {
    fetchMock.mockImplementation(async () =>
      Response.json({ transcript: [{ role: 'user', content: 'quero um risoto' }], recipe: null, advisory: null }),
    )
    const { rerender } = render(<Tela />)
    expect(screen.getByRole('alert')).toHaveTextContent(AVISO)
    expect(convites()).toHaveLength(0)
    expect(retomadas()).toHaveLength(0)
    session = LOGADO
    rerender(<Tela />)
    expect(await screen.findByText('quero um risoto')).toBeInTheDocument()
    await waitFor(() => expect(retomadas()).toHaveLength(1))
  })
})
