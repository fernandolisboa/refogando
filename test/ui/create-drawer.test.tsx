import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { RecipeView } from '@/domain/recipe-read'

/**
 * Teste de COMPONENTE jsdom do drawer "Nova receita" (#191, ADR-0021). Cobre o SHELL do drawer
 * (Sheet/Radix Dialog), o método-picker (3 cards) e o caminho Prompt aberto (`free_text`)
 * ponta-a-ponta. `fetch` é mockado no SHAPE REAL das rotas (espelha create-structured.test.tsx):
 * `POST /api/generations` (`{ outcome, recipeId, advisory, avisos? }`) e `GET /api/recipes/{id}`
 * (RecipeView CRU). `next/link` e `@/lib/auth-client` mockados (sem AppRouter/Better Auth).
 *
 * Foco em: navegação do picker, seed por `?q`/`?resume`/`?mode=conversa`, estados gerando/gerada,
 * cap/erro/retry, o foco-no-título-da-Receita ao gerar (dentro do drawer) e a invariante de 1-h1.
 * Os polyfills de ponteiro do Radix vêm de test/ui/setup.ts.
 */

// `usePathname` lê `nav`: um `rerender` com outro `pathname` simula a navegação client-side (o header,
// onde a gaveta mora, persiste entre rotas). `null` por padrão, como sem AppRouter (o `returnTo` do
// "Entrar" cai em `/create` nesse caso, e os testes antigos contam com isso).
const nav: { pathname: string | null } = { pathname: null }
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => nav.pathname,
}))

vi.mock('next/link', () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={typeof href === 'string' ? href : '#'} {...rest}>
      {children}
    </a>
  ),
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

import { LocaleProvider } from '@/i18n/provider'
import { WithCozinhaVocab } from '../helpers/cozinha-vocab'
import { ptBR } from '@/i18n/messages/pt-BR'
import { enUS } from '@/i18n/messages/en-US'
import type { Locale } from '@/i18n/locale'
import { parseTranscript } from '@/domain/transcript'
import { CreateDrawer } from '@/components/recipe/create-drawer'

const D = ptBR.criarDrawer
const M = ptBR.criar
const CV = ptBR.conversa

function authed(): SessionState {
  return {
    // Fase 2 de billing (flag-off): `plan` explícito 'free' (o default do produto quando ausente).
    data: { user: { id: 'u-1', name: 'Ana', plan: 'free' }, session: { id: 's-1' } },
    error: null,
    isPending: false,
    isRefetching: false,
    refetch: vi.fn(),
  }
}

/** Mesma sessão, mas no plano `pro` — não deve ver o cartão de upsell no limite de cota. */
function authedPro(): SessionState {
  const s = authed()
  return { ...s, data: { user: { id: 'u-1', name: 'Ana', plan: 'pro' }, session: { id: 's-1' } } }
}

/** Sessão ANÔNIMA (Visitante): sem `data`, sem `error`, resolvida. */
function anon(): SessionState {
  return { data: null, error: null, isPending: false, isRefetching: false, refetch: vi.fn() }
}

/** Casca controlada: monta o drawer aberto e expõe o estado open para asseverar fechamento. */
function Harness(props: {
  locale?: Locale
  initialQ?: string
  resumeSessionId?: string
  conversaHint?: boolean
  defaultOpen?: boolean
}) {
  const { locale = 'pt-BR', defaultOpen = true, ...seed } = props
  const [open, setOpen] = useState(defaultOpen)
  return (
    <LocaleProvider initialLocale={locale}>
      <WithCozinhaVocab>
        <button type="button" onClick={() => setOpen(true)}>
          abrir-externo
        </button>
        <CreateDrawer open={open} onOpenChange={setOpen} {...seed} />
      </WithCozinhaVocab>
    </LocaleProvider>
  )
}

function baseView(over: Partial<RecipeView> = {}): RecipeView {
  return {
    id: 'r-1',
    name: 'Refogado de abobrinha',
    origin: 'ai_free_text',
    schemaVersion: 1,
    body: { descricao: 'Cremoso por dentro.', passos: ['Refogue', 'Misture'], notas: null },
    facets: { cozinha: 'brasileira', categoria: 'prato_principal', tags: [] },
    porcoes: 2,
    dificuldade: 1,
    ingredients: [{ ordem: 1, quantidade: '1.000', unidade: 'unidade', rawText: 'abobrinha' }],
    translations: [],
    autoTranslationSignal: false,
    ...over,
  }
}

type FetchResult = { status: number; body: unknown } | { reject: true }

function makeResponse(r: { status: number; body: unknown }) {
  return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.body } as Response
}

function mockFetch(opts: {
  generations: FetchResult | (() => Promise<FetchResult>)
  recipes?: FetchResult
}) {
  const impl = vi.fn(async (...args: Parameters<typeof fetch>) => {
    const url = String(args[0])
    if (url.includes('/api/generations')) {
      const r = typeof opts.generations === 'function' ? await opts.generations() : opts.generations
      if ('reject' in r) throw new TypeError('network down')
      return makeResponse(r)
    }
    if (url.includes('/api/recipes/')) {
      const r = opts.recipes ?? { status: 404, body: { error: 'not_found' } }
      if ('reject' in r) throw new TypeError('network down')
      return makeResponse(r)
    }
    throw new Error(`fetch não mockado: ${url}`)
  })
  vi.stubGlobal('fetch', impl)
  return impl
}

/** Alça para pendurar a resposta do POST e liberá-la (fixa o estado loading sem corrida). */
function deferred() {
  let release!: (r: FetchResult) => void
  const factory = () => new Promise<FetchResult>((res) => (release = res))
  return { factory, release: (r: FetchResult) => release(r) }
}

/** Acha o painel do drawer (role=dialog). */
function drawer() {
  return screen.getByRole('dialog')
}

// ── Caminho Conversa (#194): stream NDJSON + destilação ─────────────────────────────────────
type ChatFrame =
  | { type: 'token'; text: string }
  | { type: 'recipe'; outcome: 'success' | 'degraded' | 'playful'; recipeId: string | null; advisory: string | null }
  | { type: 'impossible'; advisory: string | null }
  | { type: 'error'; error: 'geracao_invalida' | 'conflito_concorrente' }

/** Controlador de stream NDJSON: enfileira linhas e fecha (queda quando sem terminal). */
function makeStreamController() {
  const encoder = new TextEncoder()
  const queue: Uint8Array[] = []
  let closed = false
  let wake: (() => void) | null = null
  const bump = () => {
    if (wake) {
      const w = wake
      wake = null
      w()
    }
  }
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      while (queue.length === 0 && !closed) await new Promise<void>((res) => (wake = res))
      if (queue.length > 0) {
        controller.enqueue(queue.shift()!)
        return
      }
      controller.close()
    },
  })
  return {
    stream,
    push(frame: ChatFrame) {
      queue.push(encoder.encode(JSON.stringify(frame) + '\n'))
      bump()
    },
    close() {
      closed = true
      bump()
    },
  }
}

type StreamCtrl = ReturnType<typeof makeStreamController>
type JsonResult = { status: number; body: unknown } | { reject: true }

/**
 * Mock de `fetch` no shape REAL das rotas do Modo conversa (espelha conversation.test.tsx):
 * `POST /api/conversations/stream` → ReadableStream NDJSON (ou 429/falha pré-stream);
 * `POST /api/creation-sessions` → {sessionId}; `GET /api/creation-sessions/{id}` → retomada;
 * `GET /api/recipes/{id}` → RecipeView (2º GET).
 */
function mockConversaFetch(opts: {
  stream?: StreamCtrl | (() => Promise<StreamCtrl>) | JsonResult
  createSession?: JsonResult
  recipes?: JsonResult
  resume?: JsonResult
}) {
  const impl = vi.fn(async (...args: Parameters<typeof fetch>) => {
    const url = String(args[0])
    const init = args[1] as RequestInit | undefined
    const method = (init?.method ?? 'GET').toUpperCase()
    if (url.includes('/api/conversations/stream')) {
      // ESPELHA a pré-validação da rota (src/app/api/conversations/stream/route.ts): roda
      // `parseTranscript(body.transcript)` e devolve 400 JSON ANTES de abrir o stream quando o
      // shape é inválido (notadamente a última fala ≠ 'user' → `ultima_fala_nao_usuario`). Sem
      // isto o mock aceitaria um re-POST de transcript que termina em 'assistant' (caminho feliz
      // após um turno de sucesso) que o servidor REAL rejeitaria → 400 pré-stream → `dropped`.
      const body = JSON.parse(String(init?.body ?? '{}')) as { transcript?: unknown }
      const parsed = parseTranscript(body.transcript)
      if (!parsed.ok) {
        return { ok: false, status: 400, body: null, json: async () => ({ error: parsed.error }) } as unknown as Response
      }
      const s = typeof opts.stream === 'function' ? await opts.stream() : opts.stream
      if (s && 'reject' in s) throw new TypeError('network down')
      if (s && 'status' in s) {
        return { ok: s.status >= 200 && s.status < 300, status: s.status, body: null, json: async () => s.body } as unknown as Response
      }
      const ctrl = s as StreamCtrl
      return { ok: true, status: 200, body: ctrl.stream } as unknown as Response
    }
    if (url.includes('/api/creation-sessions/') && method === 'GET') {
      const r = opts.resume ?? { status: 404, body: { error: 'not_found' } }
      if ('reject' in r) throw new TypeError('network down')
      return makeResponse(r)
    }
    if (url.includes('/api/creation-sessions') && method === 'POST') {
      const r = opts.createSession ?? { status: 201, body: { sessionId: 'sess-1' } }
      if ('reject' in r) throw new TypeError('network down')
      return makeResponse(r)
    }
    if (url.includes('/api/recipes/')) {
      const r = opts.recipes ?? { status: 404, body: { error: 'not_found' } }
      if ('reject' in r) throw new TypeError('network down')
      return makeResponse(r)
    }
    throw new Error(`fetch não mockado: ${method} ${url}`)
  })
  vi.stubGlobal('fetch', impl)
  return impl
}

beforeEach(() => {
  sessionState = authed()
  nav.pathname = null
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('CreateDrawer — "Nova receita" (#191)', () => {
  it('D1 — abre no método-picker com os 3 cards e o kicker; sem chamar fetch', () => {
    render(<Harness />)

    const dialog = drawer()
    expect(dialog).toHaveAccessibleName(D.tituloPicker)
    // Os 3 cards do método-picker.
    expect(within(dialog).getByRole('button', { name: new RegExp(D.metodoEstruturadoTitulo) })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: new RegExp(D.metodoPromptTitulo) })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: new RegExp(D.metodoConversaTitulo) })).toBeInTheDocument()
  })

  it('D2 — escolher "Prompt aberto" mostra a textarea de texto livre; "Voltar" retorna ao picker', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: new RegExp(D.metodoPromptTitulo) }))

    // A textarea de texto livre (#88) aparece; o título do diálogo vira "Prompt aberto".
    expect(screen.getByLabelText(M.textareaLabel)).toBeInTheDocument()
    expect(drawer()).toHaveAccessibleName(D.tituloPrompt)

    // "Voltar" volta ao método-picker (sem fechar o drawer).
    await user.click(screen.getByRole('button', { name: D.voltar }))
    expect(screen.queryByLabelText(M.textareaLabel)).toBeNull()
    expect(screen.getByRole('button', { name: new RegExp(D.metodoPromptTitulo) })).toBeInTheDocument()
  })

  it('D3 — seed por ?q abre direto no Prompt aberto com o termo preenchido', () => {
    render(<Harness initialQ="curry vegano de grão-de-bico" />)

    const textarea = screen.getByLabelText(M.textareaLabel)
    expect(textarea).toHaveValue('curry vegano de grão-de-bico')
    expect(drawer()).toHaveAccessibleName(D.tituloPrompt)
  })

  it('D4 — ?resume roteia pro caminho Conversa (Modo conversa), reidratando a retomada', async () => {
    // O drawer abre direto no Modo conversa; a retomada (#15) reidrata o transcript via GET.
    mockConversaFetch({
      resume: {
        status: 200,
        body: {
          session: { id: 'sess-9', mode: 'conversation', recipeId: null },
          recipe: null,
          transcript: [{ role: 'user', content: 'oi de novo', seq: 0 }],
          advisory: null,
        },
      },
    })
    render(<Harness resumeSessionId="sess-9" />)
    expect(drawer()).toHaveAccessibleName(D.tituloConversa)
    // A retomada reidratou o transcript; o placeholder "em breve" NÃO aparece mais.
    expect(await screen.findByText('oi de novo')).toBeInTheDocument()
    expect(screen.queryByText(D.emBreveConversa)).toBeNull()
  })

  it('D4b — ?mode=conversa abre no Modo conversa idle: input do chat e SEM <h1> (invariante)', () => {
    render(<Harness conversaHint />)
    expect(drawer()).toHaveAccessibleName(D.tituloConversa)
    // O chat está disponível (input + intro); o placeholder antigo sumiu.
    expect(screen.getByLabelText(CV.inputLabel)).toBeInTheDocument()
    expect(screen.getByText(D.conversaIntro)).toBeInTheDocument()
    expect(screen.queryByText(D.emBreveConversa)).toBeNull()
    // INVARIANTE (#194): Conversa idle NÃO tem <h1> (o SheetTitle é o <h2> do diálogo).
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
  })

  it('D5 — Prompt aberto ponta-a-ponta: gerando → gerada; "Ver receita" leva ao detalhe', async () => {
    const user = userEvent.setup()
    const d = deferred()
    mockFetch({ generations: d.factory, recipes: { status: 200, body: baseView() } })
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: new RegExp(D.metodoPromptTitulo) }))
    await user.type(screen.getByLabelText(M.textareaLabel), 'um refogado de abobrinha sem cebola')
    await user.click(screen.getByRole('button', { name: M.gerar }))

    // Estado GERANDO: o botão vira "Gerando receita…".
    expect(await screen.findByRole('button', { name: M.gerando })).toBeInTheDocument()

    // Libera o POST (201) → segue pro GET (200) → estado GERADA. #231 (ADR-0020): o 201 devolve
    // slug+locale congelados (#229) pro link canônico sem 2º GET.
    d.release({
      status: 201,
      body: { outcome: 'success', recipeId: 'r-1', advisory: null, slug: 'refogado-de-abobrinha', locale: 'pt-BR' },
    })

    expect(await screen.findByText(M.resultadoSucesso)).toBeInTheDocument()
    // "Ver receita" leva ao detalhe canônico `/{locale}/recipes/<slug>` (#231), nunca o link nu.
    const ver = screen.getByRole('link', { name: M.verReceita })
    expect(ver).toHaveAttribute('href', '/pt-BR/recipes/refogado-de-abobrinha')
    expect(ver).not.toHaveAttribute('href', '/recipes/r-1')
  })

  it('D5b — #231: o link usa o result.locale do 201 (en-US), não a UI (pt-BR) — precedência de locale', async () => {
    const user = userEvent.setup()
    const d = deferred()
    // UI em pt-BR, mas a Receita criada foi congelada em en-US (originalLocale): o segmento canônico
    // segue o `result.locale` (en-US), NÃO o locale da chrome. Prova que `result.locale ?? locale` no
    // GenerationResultRegion não colapsou pra só `locale` (que mandaria pra pt-BR errado).
    mockFetch({ generations: d.factory, recipes: { status: 200, body: baseView() } })
    render(<Harness locale="pt-BR" />)

    await user.click(screen.getByRole('button', { name: new RegExp(D.metodoPromptTitulo) }))
    await user.type(screen.getByLabelText(M.textareaLabel), 'a zucchini stir fry without onion')
    await user.click(screen.getByRole('button', { name: M.gerar }))

    d.release({
      status: 201,
      body: { outcome: 'success', recipeId: 'r-1', advisory: null, slug: 'zucchini-stir-fry', locale: 'en-US' },
    })

    expect(await screen.findByText(M.resultadoSucesso)).toBeInTheDocument()
    const ver = screen.getByRole('link', { name: M.verReceita })
    expect(ver).toHaveAttribute('href', '/en-US/recipes/zucchini-stir-fry')
    // Não caiu no locale da UI (pt-BR) nem no link nu.
    expect(ver).not.toHaveAttribute('href', '/pt-BR/recipes/zucchini-stir-fry')
    expect(ver).not.toHaveAttribute('href', '/recipes/r-1')
  })

  it('D6 — ao gerar dentro do drawer: foco move pro topo do resultado e o nome da Receita é o ÚNICO <h1>', async () => {
    const user = userEvent.setup()
    mockFetch({
      generations: { status: 201, body: { outcome: 'success', recipeId: 'r-1', advisory: null } },
      recipes: { status: 200, body: baseView() },
    })
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: new RegExp(D.metodoPromptTitulo) }))
    await user.type(screen.getByLabelText(M.textareaLabel), 'um refogado de abobrinha sem cebola')
    await user.click(screen.getByRole('button', { name: M.gerar }))

    // O nome da Receita é o ÚNICO <h1> (invariante 1-h1 preservada DENTRO do drawer; o
    // SheetTitle é um <h2> e o `criar.titulo` REBAIXA para <h2> quando há Receita).
    const h1 = await screen.findByRole('heading', { level: 1, name: baseView().name })
    expect(h1).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)

    // O foco NÃO ficou preso no painel/scrim do Radix (`SheetContent`/focus-guard): o seam de
    // heading do componente interno o moveu para o heading no TOPO da região de resultado (o
    // `criar.titulo`, agora <h2>, imediatamente acima da Receita) — teclado lê o resultado do
    // começo, não cai no <body> nem fica no contêiner do diálogo.
    await waitFor(() => {
      const active = document.activeElement as HTMLElement | null
      expect(active?.tagName).toBe('H2')
      expect(active).toHaveTextContent(M.titulo)
    })
  })

  it('D7 — cap 429 (limite_geracao): mensagem AMIGÁVEL in-drawer, form NÃO trava, sem GET', async () => {
    const user = userEvent.setup()
    const fetchMock = mockFetch({
      generations: { status: 429, body: { error: 'limite_geracao', retryAfterMs: 3_600_000 } },
    })
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: new RegExp(D.metodoPromptTitulo) }))
    await user.type(screen.getByLabelText(M.textareaLabel), 'um refogado de abobrinha sem cebola')
    await user.click(screen.getByRole('button', { name: M.gerar }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(M.erroLimiteGeracao)
    expect(alert).not.toHaveTextContent(M.erroGeracao)
    // Form não trava: o botão "Gerar receita" segue acionável.
    expect(screen.getByRole('button', { name: M.gerar })).toBeEnabled()
    // 429 é checado antes da IA → nunca toca o GET da Receita (não consumiu cap).
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('/api/recipes/'))).toBe(false)
    // Fase 2 de billing (flag-off): usuário `free` ⇒ cartão de upsell ESTÁTICO junto da mensagem,
    // com CTA pra `/pt-BR/plano` (sem checkout/PSP).
    expect(screen.getByText(ptBR.upsell.titulo)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: ptBR.upsell.cta })).toHaveAttribute('href', '/pt-BR/plano')
  })

  it('D7b — cap 429 (limite_geracao) + usuário pro: SEM cartão de upsell', async () => {
    sessionState = authedPro()
    const user = userEvent.setup()
    mockFetch({
      generations: { status: 429, body: { error: 'limite_geracao', retryAfterMs: 3_600_000 } },
    })
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: new RegExp(D.metodoPromptTitulo) }))
    await user.type(screen.getByLabelText(M.textareaLabel), 'um refogado de abobrinha sem cebola')
    await user.click(screen.getByRole('button', { name: M.gerar }))

    expect(await screen.findByRole('alert')).toHaveTextContent(M.erroLimiteGeracao)
    expect(screen.queryByText(ptBR.upsell.titulo)).not.toBeInTheDocument()
  })

  it('D8 — 502/erro de geração: alerta neutro + retry; segundo submit re-tenta', async () => {
    const user = userEvent.setup()
    const fetchMock = mockFetch({
      generations: { status: 502, body: { outcome: 'invalid', error: 'geracao_invalida' } },
    })
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: new RegExp(D.metodoPromptTitulo) }))
    await user.type(screen.getByLabelText(M.textareaLabel), 'um refogado de abobrinha sem cebola')
    await user.click(screen.getByRole('button', { name: M.gerar }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(M.erroGeracao)
    // Retry: o botão "Gerar receita" segue lá — re-submeter dispara um novo POST.
    const callsBefore = fetchMock.mock.calls.filter((c) => String(c[0]).includes('/api/generations')).length
    await user.click(screen.getByRole('button', { name: M.gerar }))
    await waitFor(() => {
      const callsAfter = fetchMock.mock.calls.filter((c) => String(c[0]).includes('/api/generations')).length
      expect(callsAfter).toBe(callsBefore + 1)
    })
  })

  it('D9 — ESC DURANTE a geração NÃO fecha o drawer (aberto e bloqueante, ADR-0021 dec.5): o painel segue aberto, "gerando" permanece e nenhum 2o POST dispara', async () => {
    // Fechar no meio orfanaria o POST (o servidor conclui, cria a Receita e consome cap, mas o
    // usuário não vê). O drawer trava o dismiss enquanto `status === 'loading'` (sinalizado pelo
    // inner via `onLoadingChange`). Não há cancel/abort — a geração é bounded por maxDuration=60.
    const user = userEvent.setup()
    const d = deferred()
    const fetchMock = mockFetch({ generations: d.factory, recipes: { status: 200, body: baseView() } })
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: new RegExp(D.metodoPromptTitulo) }))
    await user.type(screen.getByLabelText(M.textareaLabel), 'um refogado de abobrinha sem cebola')
    await user.click(screen.getByRole('button', { name: M.gerar }))
    expect(await screen.findByRole('button', { name: M.gerando })).toBeInTheDocument()

    // ESC com o POST ainda in-flight: o dismiss é BLOQUEADO — o drawer continua aberto.
    await user.keyboard('{Escape}')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    // O estado "gerando" permanece (a geração não foi interrompida nem desmontada).
    expect(screen.getByRole('button', { name: M.gerando })).toBeInTheDocument()

    // Libera a resposta tardia → o fluxo conclui normalmente, DENTRO do mesmo drawer. Nenhum
    // segundo POST foi disparado (sem re-entrada/duplicação).
    d.release({ status: 201, body: { outcome: 'success', recipeId: 'r-1', advisory: null } })
    expect(await screen.findByText(M.resultadoSucesso)).toBeInTheDocument()
    const posts = fetchMock.mock.calls.filter((c) => String(c[0]).includes('/api/generations')).length
    expect(posts).toBe(1)
  })

  it('D9b — resolvida a geração, o dismiss volta a funcionar (o bloqueio é SÓ durante o loading)', async () => {
    const user = userEvent.setup()
    const d = deferred()
    mockFetch({ generations: d.factory, recipes: { status: 200, body: baseView() } })
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: new RegExp(D.metodoPromptTitulo) }))
    await user.type(screen.getByLabelText(M.textareaLabel), 'um refogado de abobrinha sem cebola')
    await user.click(screen.getByRole('button', { name: M.gerar }))
    expect(await screen.findByRole('button', { name: M.gerando })).toBeInTheDocument()

    // Conclui a geração → sai do estado loading.
    d.release({ status: 201, body: { outcome: 'success', recipeId: 'r-1', advisory: null } })
    expect(await screen.findByText(M.resultadoSucesso)).toBeInTheDocument()

    // Agora ESC fecha normalmente (não há geração em voo).
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('D10 — reabrir o drawer reseta o wizard ao método-picker (estado limpo entre aberturas)', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    // Entra no Prompt aberto e digita.
    await user.click(screen.getByRole('button', { name: new RegExp(D.metodoPromptTitulo) }))
    await user.type(screen.getByLabelText(M.textareaLabel), 'rascunho que deve sumir')

    // Fecha (com texto, confirmando o descarte, ADR-0067) e reabre pelo botão externo.
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: ptBR.descarte.descartar }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'abrir-externo' }))

    // Reabriu no método-picker (não no Prompt aberto com o rascunho).
    expect(drawer()).toHaveAccessibleName(D.tituloPicker)
    expect(screen.queryByLabelText(M.textareaLabel)).toBeNull()
  })

  it('D11 — en-US: o picker e os cards aparecem traduzidos (paridade i18n, ADR-0001)', () => {
    render(<Harness locale="en-US" />)
    expect(drawer()).toHaveAccessibleName(enUS.criarDrawer.tituloPicker)
    expect(
      screen.getByRole('button', { name: new RegExp(enUS.criarDrawer.metodoPromptTitulo) }),
    ).toBeInTheDocument()
  })
})

describe('CreateDrawer — navegar fecha a gaveta (handoff 74)', () => {
  // O jsdom não navega: segura a ação padrão do `<a>` (o `Link` do Next também a segura). Só em
  // links: num botão de submit, isso cancelaria o envio do formulário.
  const segurarLink = (e: Event) => {
    if (e.target instanceof Element && e.target.closest('a[href]')) e.preventDefault()
  }
  beforeEach(() => document.addEventListener('click', segurarLink))
  afterEach(() => document.removeEventListener('click', segurarLink))

  async function gerarReceita(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: new RegExp(D.metodoPromptTitulo) }))
    await user.type(screen.getByLabelText(M.textareaLabel), 'um refogado de abobrinha sem cebola')
    await user.click(screen.getByRole('button', { name: M.gerar }))
  }

  const CRIADA = {
    status: 201,
    body: { outcome: 'success', recipeId: 'r-1', advisory: null, slug: 'refogado-de-abobrinha', locale: 'pt-BR' },
  }

  it('N1 — "Ver receita": a gaveta segue aberta até a página da receita chegar e fecha quando o pathname muda', async () => {
    const user = userEvent.setup()
    mockFetch({ generations: CRIADA, recipes: { status: 200, body: baseView() } })
    const { rerender } = render(<Harness />)
    await gerarReceita(user)
    expect(await screen.findByText(M.resultadoSucesso)).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: M.verReceita }))
    // Outra página: quem fecha é a troca de rota, não o clique (sem mostrar a página antiga no meio).
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    nav.pathname = '/pt-BR/recipes/refogado-de-abobrinha'
    rerender(<Harness />)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('N2 — voltar/avançar com a gaveta aberta (sem geração em voo) também a fecha', async () => {
    const { rerender } = render(<Harness />)
    expect(drawer()).toBeInTheDocument()
    nav.pathname = '/pt-BR/search'
    rerender(<Harness />)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('N3 — com a geração EM VOO, a troca de rota NÃO fecha (orfanaria o POST, ADR-0021 dec.5)', async () => {
    const user = userEvent.setup()
    const d = deferred()
    mockFetch({ generations: d.factory, recipes: { status: 200, body: baseView() } })
    const { rerender } = render(<Harness />)
    await gerarReceita(user)
    expect(await screen.findByRole('button', { name: M.gerando })).toBeInTheDocument()

    nav.pathname = '/pt-BR/search'
    rerender(<Harness />)
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    d.release(CRIADA)
    expect(await screen.findByText(M.resultadoSucesso)).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('N4 — link para a PRÓPRIA página (o pathname não muda): o clique fecha na hora', async () => {
    const user = userEvent.setup()
    // A gaveta foi aberta sobre a própria receita.
    window.history.replaceState(null, '', '/pt-BR/recipes/refogado-de-abobrinha')
    mockFetch({ generations: CRIADA, recipes: { status: 200, body: baseView() } })
    render(<Harness />)
    await gerarReceita(user)
    expect(await screen.findByText(M.resultadoSucesso)).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: M.verReceita }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('N4b — link do app para a própria página (o Link prefixa o locale, ADR-0061) também fecha no clique', async () => {
    const user = userEvent.setup()
    sessionState = anon()
    // "Entrar" aponta para `/pt-BR/sign-in?returnTo=…`; a página atual é a `/pt-BR/sign-in`. (O ramo do link SEM
    // locale no `create-drawer` fica para `<a>` cru, que não passa pelo `Link` do app.)
    window.history.replaceState(null, '', '/pt-BR/sign-in')
    render(<Harness conversaHint />)

    await user.click(screen.getByRole('link', { name: ptBR.nav.signIn }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('N4c — link para a mesma receita em OUTRO locale troca o pathname: o clique não fecha (o efeito fecha)', async () => {
    const user = userEvent.setup()
    window.history.replaceState(null, '', '/en-US/recipes/refogado-de-abobrinha')
    mockFetch({ generations: CRIADA, recipes: { status: 200, body: baseView() } })
    render(<Harness />)
    await gerarReceita(user)
    expect(await screen.findByText(M.resultadoSucesso)).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: M.verReceita }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('N4d — clique com modificador (nova aba) num link para a própria página não fecha', async () => {
    const user = userEvent.setup()
    window.history.replaceState(null, '', '/pt-BR/recipes/refogado-de-abobrinha')
    mockFetch({ generations: CRIADA, recipes: { status: 200, body: baseView() } })
    render(<Harness />)
    await gerarReceita(user)
    expect(await screen.findByText(M.resultadoSucesso)).toBeInTheDocument()

    await user.keyboard('{Control>}')
    await user.click(screen.getByRole('link', { name: M.verReceita }))
    await user.keyboard('{/Control}')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('N5 — na /create, um link da gaveta para a /create re-semeia em vez de sair: não fecha', async () => {
    const user = userEvent.setup()
    window.history.replaceState(null, '', '/pt-BR/create?resume=sess-x')
    mockConversaFetch({ resume: { status: 404, body: { error: 'not_found' } } })
    render(<Harness resumeSessionId="sess-x" />)

    await user.click(await screen.findByRole('link', { name: CV.novaConversa }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

describe('CreateDrawer — a Receita pronta não se perde (ADR-0067, adendo 2026-12-31)', () => {
  // O jsdom não navega: segura só a ação padrão dos links.
  const segurarLink = (e: Event) => {
    if (e.target instanceof Element && e.target.closest('a[href]')) e.preventDefault()
  }
  beforeEach(() => document.addEventListener('click', segurarLink))
  afterEach(() => document.removeEventListener('click', segurarLink))

  const CRIADA = {
    status: 201,
    body: { outcome: 'success', recipeId: 'r-1', advisory: null, slug: 'refogado-de-abobrinha', locale: 'pt-BR' },
  }
  const HREF = '/pt-BR/recipes/refogado-de-abobrinha'
  const atalho = () => screen.queryByRole('link', { name: new RegExp(D.ultimaReceita) })

  async function gerar(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: new RegExp(D.metodoPromptTitulo) }))
    await user.type(screen.getByLabelText(M.textareaLabel), 'um refogado de abobrinha sem cebola')
    await user.click(screen.getByRole('button', { name: M.gerar }))
  }
  // A página fora do painel fica com `pointer-events: none` (modal): o clique de verdade cai no fundo borrado.
  const clicarFora = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(document.querySelector('[data-slot="sheet-overlay"]')!)
  async function fecharNoX(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: D.fechar }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  }

  it('P1 — sem nada feito, o clique fora fecha; com a Receita na tela, não', async () => {
    const user = userEvent.setup()
    mockFetch({ generations: CRIADA, recipes: { status: 200, body: baseView() } })
    render(<Harness />)
    await clicarFora(user)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'abrir-externo' }))
    await gerar(user)
    expect(await screen.findByText(M.resultadoSucesso)).toBeInTheDocument()
    await clicarFora(user)
    await clicarFora(user)
    expect(screen.getByRole('dialog')).toHaveAttribute('data-state', 'open')
    expect(screen.getByText(M.resultadoSucesso)).toBeInTheDocument()

    // O X segue fechando sem perguntar: a Receita está salva.
    await fecharNoX(user)
  })

  it('P2 — Receita criada que não carregou: o clique fora também não fecha', async () => {
    const user = userEvent.setup()
    mockFetch({ generations: CRIADA, recipes: { status: 500, body: {} } })
    render(<Harness />)
    await gerar(user)
    expect(await screen.findByText(M.erroCarregarReceita)).toBeInTheDocument()
    await clicarFora(user)
    expect(screen.getByRole('dialog')).toHaveAttribute('data-state', 'open')
  })

  it('P3 — "Criar outra receita" volta ao formulário vazio, e aí o clique fora fecha de novo', async () => {
    const user = userEvent.setup()
    mockFetch({ generations: CRIADA, recipes: { status: 200, body: baseView() } })
    render(<Harness />)
    await gerar(user)
    await user.click(await screen.findByRole('button', { name: M.criarOutra }))
    await clicarFora(user)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('P4 — reabrir oferece a última Receita, com o link da página dela', async () => {
    const user = userEvent.setup()
    mockFetch({ generations: CRIADA, recipes: { status: 200, body: baseView() } })
    render(<Harness />)
    expect(atalho()).toBeNull()
    await gerar(user)
    await screen.findByText(M.resultadoSucesso)
    await fecharNoX(user)

    await user.click(screen.getByRole('button', { name: 'abrir-externo' }))
    expect(atalho()).toHaveAttribute('href', HREF)
    expect(atalho()).toHaveTextContent('Refogado de abobrinha')
    // Fechar sem abrir a Receita não apaga o atalho.
    await fecharNoX(user)
    await user.click(screen.getByRole('button', { name: 'abrir-externo' }))
    expect(atalho()).toBeInTheDocument()
  })

  it.each([
    ['"Ver receita"', async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(screen.getByRole('link', { name: M.verReceita }))
    }],
    ['o próprio atalho', async (user: ReturnType<typeof userEvent.setup>) => {
      await fecharNoX(user)
      await user.click(screen.getByRole('button', { name: 'abrir-externo' }))
      await user.click(atalho()!)
    }],
  ])('P5 — quem já abriu a Receita por %s não vê mais o atalho', async (_por, abrirReceita) => {
    const user = userEvent.setup()
    mockFetch({ generations: CRIADA, recipes: { status: 200, body: baseView() } })
    const { rerender } = render(<Harness />)
    await gerar(user)
    await screen.findByText(M.resultadoSucesso)
    await abrirReceita(user)
    nav.pathname = HREF
    rerender(<Harness />)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'abrir-externo' }))
    expect(screen.getByRole('dialog')).toHaveAccessibleName(D.tituloPicker)
    expect(atalho()).toBeNull()
  })

  it('P6 — wizard, escolha entre as duas variações: o clique fora não fecha, e o atalho não aponta para a Receita anterior', async () => {
    const user = userEvent.setup()
    const variante = (id: string) => ({
      recipeId: id, label: id, generationId: `g-${id}`, outcome: 'success', advisory: null,
    })
    let geracoes = 0
    mockFetch({
      generations: async () =>
        ++geracoes === 1
          ? CRIADA
          : { status: 201, body: { outcome: 'variants', variants: [variante('v-1'), variante('v-2')] } },
      recipes: { status: 200, body: baseView() },
    })
    render(<Harness />)
    await gerar(user)
    await screen.findByText(M.resultadoSucesso)
    await user.click(screen.getByRole('button', { name: D.voltar }))
    expect(atalho()).toBeInTheDocument()

    const W = ptBR.criarWizard
    await user.click(screen.getByRole('button', { name: new RegExp(D.metodoEstruturadoTitulo) }))
    await user.type(screen.getByLabelText(M.ingrediente), 'arroz')
    await user.click(screen.getByRole('button', { name: W.continuar }))
    await user.click(screen.getByRole('button', { name: W.continuar }))
    await user.click(screen.getByRole('button', { name: W.gerar }))
    await waitFor(() => expect(screen.queryByRole('button', { name: M.gerando })).toBeNull())
    expect(geracoes).toBe(2)

    await clicarFora(user)
    expect(screen.getByRole('dialog')).toHaveAttribute('data-state', 'open')
    await fecharNoX(user)
    await user.click(screen.getByRole('button', { name: 'abrir-externo' }))
    expect(atalho()).toBeNull()
  })

  it('P7 — wizard com a Receita na tela: o clique fora não fecha e o atalho leva a ela', async () => {
    const user = userEvent.setup()
    mockFetch({ generations: CRIADA, recipes: { status: 200, body: baseView() } })
    render(<Harness />)
    const W = ptBR.criarWizard
    await user.click(screen.getByRole('button', { name: new RegExp(D.metodoEstruturadoTitulo) }))
    await user.type(screen.getByLabelText(M.ingrediente), 'abobrinha')
    await user.click(screen.getByRole('button', { name: W.continuar }))
    await user.click(screen.getByRole('button', { name: W.continuar }))
    await user.click(screen.getByRole('button', { name: W.gerar }))
    await screen.findByText(M.resultadoSucesso)

    await clicarFora(user)
    expect(screen.getByRole('dialog')).toHaveAttribute('data-state', 'open')
    await fecharNoX(user)
    await user.click(screen.getByRole('button', { name: 'abrir-externo' }))
    expect(atalho()).toHaveAttribute('href', HREF)
  })

  it.each([
    ['com o foco dentro dele', false],
    ['depois de clicar no texto do passo (o foco vai para a gaveta)', true],
  ])('P8 — Escape no Modo cozinha fecha só ele, %s', async (_caso, clicarNoPasso) => {
    const user = userEvent.setup()
    mockFetch({ generations: CRIADA, recipes: { status: 200, body: baseView() } })
    render(<Harness />)
    await gerar(user)
    await screen.findByText(M.resultadoSucesso)
    await user.click(screen.getByRole('button', { name: ptBR.detalhe.modoCozinha }))
    const cozinha = screen.getByRole('dialog', { name: ptBR.detalhe.modoCozinha })
    if (clicarNoPasso) {
      await user.click(within(cozinha).getByText('Refogue'))
      expect(cozinha).not.toContainElement(document.activeElement as HTMLElement)
    }

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: ptBR.detalhe.modoCozinha })).toBeNull())
    expect(screen.getByRole('dialog')).toHaveAttribute('data-state', 'open')
    expect(screen.getByText(M.resultadoSucesso)).toBeInTheDocument()
  })
})

describe('CreateDrawer — caminho Conversa (#194)', () => {
  /** Digita no input do chat e clica em Enviar. */
  async function enviar(user: ReturnType<typeof userEvent.setup>, text: string) {
    await user.type(screen.getByLabelText(CV.inputLabel), text)
    await user.click(screen.getByRole('button', { name: CV.enviar }))
  }

  it('CD1 — escolher "Conversa" abre o chat (sem <h1> idle); fetch não é chamado até enviar', async () => {
    const user = userEvent.setup()
    const fetchMock = mockConversaFetch({})
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: new RegExp(D.metodoConversaTitulo) }))

    expect(drawer()).toHaveAccessibleName(D.tituloConversa)
    expect(screen.getByLabelText(CV.inputLabel)).toBeInTheDocument()
    // INVARIANTE (#194): Conversa idle NÃO tem <h1>.
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    // Nenhum fetch até o usuário enviar uma mensagem.
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('CD2 — enviar mensagem usa o stream NDJSON e a IA responde com tokens incrementais', async () => {
    const user = userEvent.setup()
    const ctrl = makeStreamController()
    const fetchMock = mockConversaFetch({
      stream: ctrl,
      createSession: { status: 201, body: { sessionId: 'sess-1' } },
    })
    render(<Harness conversaHint />)

    await enviar(user, 'quero um feijão tropeiro')
    expect(await screen.findByText('quero um feijão tropeiro')).toBeInTheDocument()

    // Tokens incrementais visíveis ANTES de qualquer terminal.
    ctrl.push({ type: 'token', text: 'Vamos ' })
    expect(await screen.findByText('Vamos')).toBeInTheDocument()
    ctrl.push({ type: 'token', text: 'fazer feijão.' })
    expect(await screen.findByText('Vamos fazer feijão.')).toBeInTheDocument()
    ctrl.close()

    // O POST do stream foi exercido (NDJSON reusado, não reimplementado).
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('/api/conversations/stream'))).toBe(true)
  })

  it('CD3 — a Receita aparece como TERMINAL do turno de sucesso (nome = único <h1>; Ver receita; sem banner de queda)', async () => {
    // MODELO correto (espelha a ConversaFocusedView, #104): a Receita NÃO é destilada por um
    // botão autônomo — ela cai como TERMINAL do turno quando o servidor manda o frame `recipe`.
    // O transcript de um turno de SUCESSO termina em 'assistant'; re-POSTá-lo daria 400
    // (`ultima_fala_nao_usuario`). Por isso NÃO há botão "Destilar receita" no caminho feliz.
    const user = userEvent.setup()
    const ctrl = makeStreamController()
    const fetchMock = mockConversaFetch({
      stream: ctrl,
      createSession: { status: 201, body: { sessionId: 'sess-1' } },
      recipes: { status: 200, body: baseView({ id: 'r-1', name: 'Feijão tropeiro', origin: 'ai_chat' }) },
    })
    render(<Harness conversaHint />)

    // Turno único: a resposta da IA + o terminal `recipe` (recipeId) chegam no MESMO turno → o
    // servidor decide o desfecho ao FIM do turno e a Receita vira o herói.
    await enviar(user, 'quero um feijão tropeiro')
    ctrl.push({ type: 'token', text: 'Beleza.' })
    ctrl.push({ type: 'recipe', outcome: 'success', recipeId: 'r-1', advisory: null })
    ctrl.close()

    expect(await screen.findByText(CV.resultadoSucesso)).toBeInTheDocument()
    // O nome da Receita é o ÚNICO <h1>.
    const h1s = screen.getAllByRole('heading', { level: 1 })
    expect(h1s).toHaveLength(1)
    expect(h1s[0]).toHaveTextContent('Feijão tropeiro')
    // "Ver e publicar receita" leva ao detalhe (#59) — não re-gera. #231 (ADR-0020): a destilação não
    // devolve slug ⇒ fallback canônico locale-no-caminho `/{locale}/recipes/<uuid>` (pt-BR), nunca nu.
    expect(screen.getByRole('link', { name: CV.verReceita })).toHaveAttribute(
      'href',
      '/pt-BR/recipes/r-1',
    )
    // NÃO há botão autônomo de destilar (a Receita já aparece no terminal do turno).
    expect(screen.queryByRole('button', { name: D.destilarReceita })).toBeNull()
    // Caminho feliz: SEM banner de queda (o re-POST quebrado não acontece mais).
    expect(screen.queryByText(CV.quedaTitulo)).toBeNull()
    // Sanidade: UM ÚNICO POST de stream (o turno) — sem re-destilar redundante.
    expect(fetchMock.mock.calls.filter((c) => String(c[0]).includes('/api/conversations/stream'))).toHaveLength(1)
  })

  it('P9 — Conversa com a Receita na tela: o clique fora não fecha e reabrir oferece a Receita', async () => {
    const user = userEvent.setup()
    const ctrl = makeStreamController()
    mockConversaFetch({
      stream: ctrl,
      createSession: { status: 201, body: { sessionId: 'sess-1' } },
      recipes: { status: 200, body: baseView({ id: 'r-1', name: 'Feijão tropeiro', origin: 'ai_chat' }) },
    })
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: new RegExp(D.metodoConversaTitulo) }))
    await enviar(user, 'quero um feijão tropeiro')
    ctrl.push({ type: 'token', text: 'Beleza.' })
    ctrl.push({ type: 'recipe', outcome: 'success', recipeId: 'r-1', advisory: null })
    ctrl.close()
    await screen.findByText(CV.resultadoSucesso)

    await user.click(document.querySelector('[data-slot="sheet-overlay"]')!)
    expect(screen.getByRole('dialog')).toHaveAttribute('data-state', 'open')
    await user.click(screen.getByRole('button', { name: D.fechar }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'abrir-externo' }))
    expect(screen.getByRole('link', { name: /Feijão tropeiro/ })).toHaveAttribute('href', '/pt-BR/recipes/r-1')
  })

  it('CD4 — cap 429 (limite_geracao) no stream: mensagem amigável, sem GET de Receita (cap intacto)', async () => {
    const user = userEvent.setup()
    const fetchMock = mockConversaFetch({
      stream: { status: 429, body: { error: 'limite_geracao' } },
      createSession: { status: 201, body: { sessionId: 'sess-1' } },
    })
    render(<Harness conversaHint />)

    await enviar(user, 'algo')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(M.erroLimiteGeracao)
    // 429 barra ANTES da IA → nunca toca o GET da Receita (não consumiu cap).
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('/api/recipes/'))).toBe(false)
    // Fase 2 de billing (flag-off): usuário `free` (default de `authed()`) ⇒ upsell junto da mensagem.
    expect(screen.getByText(ptBR.upsell.titulo)).toBeInTheDocument()
  })

  it('CD5 — QUEDA (stream fecha sem terminal): aviso DISTINTO + Retomar', async () => {
    const user = userEvent.setup()
    const ctrl = makeStreamController()
    mockConversaFetch({ stream: ctrl, createSession: { status: 201, body: { sessionId: 'sess-1' } } })
    render(<Harness conversaHint />)

    await enviar(user, 'algo')
    ctrl.push({ type: 'token', text: 'Comece' })
    await screen.findByText('Comece')
    ctrl.close() // sem frame terminal → queda

    expect(await screen.findByText(CV.quedaTitulo)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: CV.retomar })).toBeInTheDocument()
    expect(screen.queryByText(CV.erroGeracao)).toBeNull()
  })

  it('CD6 — ESC DURANTE o stream NÃO fecha o drawer (aberto e bloqueante); resolve no mesmo drawer', async () => {
    const user = userEvent.setup()
    const ctrl = makeStreamController()
    mockConversaFetch({
      stream: ctrl,
      createSession: { status: 201, body: { sessionId: 'sess-1' } },
      recipes: { status: 200, body: baseView({ id: 'r-1', origin: 'ai_chat' }) },
    })
    render(<Harness conversaHint />)

    await enviar(user, 'algo')
    // Em voo (streaming): o input fica travado (só leitura, sem perder o foco).
    await waitFor(() => expect(screen.getByLabelText(CV.inputLabel)).toHaveAttribute('readonly'))

    // ESC com o stream in-flight: o dismiss é bloqueado.
    await user.keyboard('{Escape}')
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    // Resolve dentro do mesmo drawer.
    ctrl.push({ type: 'recipe', outcome: 'success', recipeId: 'r-1', advisory: null })
    ctrl.close()
    expect(await screen.findByText(CV.resultadoSucesso)).toBeInTheDocument()
  })

  it('CD7 — en-US: rótulos do chat seguem o locale (paridade i18n, ADR-0001)', () => {
    render(<Harness locale="en-US" conversaHint />)
    expect(drawer()).toHaveAccessibleName(enUS.criarDrawer.tituloConversa)
    expect(screen.getByLabelText(enUS.conversa.inputLabel)).toBeInTheDocument()
    expect(screen.getByText(enUS.criarDrawer.conversaIntro)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
  })

  it('CD8 — Visitante (anônimo): CTA "precisa entrar" → /sign-in, SEM input de chat, SEM <h1>, SEM banner de queda', async () => {
    // Sem o guard de sessão, anônimo abriria o chat, mandaria mensagem → 401 pré-stream →
    // `dropped` (loop de "queda" enganoso). O guard espelha os outros 2 caminhos do MESMO drawer.
    sessionState = anon()
    const fetchMock = mockConversaFetch({})
    render(<Harness conversaHint />)

    // A CTA "precisa entrar" aparece com link para /sign-in.
    expect(screen.getByText(CV.precisaEntrar)).toBeInTheDocument()
    // #458: propaga returnTo (usePathname sem AppRouter no jsdom devolve null → default '/create').
    expect(screen.getByRole('link', { name: ptBR.nav.signIn })).toHaveAttribute(
      'href',
      '/pt-BR/sign-in?returnTo=%2Fcreate',
    )
    // O chat NÃO está disponível para o Visitante.
    expect(screen.queryByLabelText(CV.inputLabel)).toBeNull()
    // INVARIANTE (#194): a CTA usa <p>, NÃO <h1> — Conversa idle não tem <h1>.
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    // NÃO aparece o banner de queda (o anônimo nunca chega a postar).
    expect(screen.queryByText(CV.quedaTitulo)).toBeNull()
    // Nenhum fetch foi disparado (o guard barra antes de qualquer rede).
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
