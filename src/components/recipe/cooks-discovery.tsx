'use client'
/**
 * Descoberta de Cozinheiros (#308) — a experiência cliente de `/cooks`. DOIS modos derivados do termo:
 * **vazio/<3 → recomendações** (popularidade, `/api/cooks`); **≥3 → busca** por nome/@handle
 * (`/api/search/cooks`). Filtro de **Cozinha** (multi, `FacetFieldset`) e **scroll infinito** (keyset)
 * nos dois. Cartões reusam `CookCard`.
 *
 * Modelo B / cache: a PÁGINA (server) semeia a lista GLOBAL (viewer-independente → anon-cacheável). AQUI,
 * no cliente, se LOGADO re-busca a 1ª página personalizada (`/api/cooks` com cookie → exclui você; os
 * já-seguidos ficam, com o botão em "Seguindo"); ANÔNIMO mantém o seed (sem fetch no estado-seed). Busca
 * é cookie-free (viewer-independente).
 *
 * #588 ("Seguindo" na busca): como a busca não lê o cookie, o cartão de um já-seguido nascia "Seguir". Logado
 * + modo busca ⇒ depois da 1ª página E de cada load-more, a ilha pergunta o estado SÓ dos handles daquela
 * página (`POST /api/me/following/status`, com cookie) e marca `following`/`isSelf` nesses itens (o
 * `CookFollowButton` remonta pela `key`; o próprio cartão perde o botão). Mesmo guard de `token` das
 * páginas (assinatura superada ⇒ descarta); itens de outras páginas não são tocados. Falha ⇒ silêncio
 * (o cartão fica "Seguir", como antes). A busca em si SEGUE `credentials:'omit'`.
 *
 * Voltar (ADR-0066): termo, cozinhas, filtros abertos e cartões carregados são guardados por entrada do
 * histórico (`useReturnBox`). Na volta, a lista não é refeita; logado, só o estado de seguir é perguntado de novo (a
 * pessoa pode ter seguido alguém no perfil que abriu).
 *
 * Erro: falha na 1ª página ou no load-more PARA a paginação e oferece "Tentar de novo".
 *
 * Anti-corrida: um `token` por (modo/termo/cozinha/login) — respostas de uma assinatura superada são
 * descartadas. `authed` (useSession) escolhe Seguir-inline vs bounce-pro-sign-in (no `CookCard`); com a leitura da
 * sessão falhada (e na nova tentativa) o cartão fica sem controle e o `AccountCheckNotice` avisa.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useLocale } from '@/i18n/provider'
import { useSession } from '@/lib/auth-client'
import { useAccountUnresolved, useAccountView } from '@/lib/use-account-view'
import { AccountCheckNotice } from '@/components/account-check-notice'
import { useCozinhaVocab } from '@/components/i18n/cozinha-vocab-provider'
import { Input } from '@/components/ui/input'
import { RetryButton } from '@/components/ui/retry-button'
import { cn } from '@/lib/utils'
import { useReturnBox } from '@/lib/use-return-box'
import { FacetFieldset, type FacetOption } from './facet-fieldset'
import { CookCard, type CookCardCook } from './cook-card'
import type { RecommendedCook } from '@/domain/recommended-cooks-read'

/** Espelha `COOK_MIN_TERM_LEN` do servidor: < 3 chars → modo recomendações (não busca). */
const COOK_MIN_SEARCH = 3

type Page = { cooks: CookCardCook[]; nextCursor: string | null }
type FollowStatus = { following: string[]; self: string | null }
/** Teto de handles por chamada ao status (o da rota: 2 × a página da busca). */
const FOLLOW_STATUS_BATCH = 20
/** O que a volta encontra. `signature` = modo, termo, cozinhas, conta e idioma dos cartões. */
type Kept = {
  signature: string
  q: string
  cozinhas: string[]
  items: CookCardCook[]
  cursor: string | null
}

/** Estado de seguir do viewer sobre os handles de UMA página da busca (#588). Lança em não-ok. */
async function fetchFollowStatus(handles: string[]): Promise<FollowStatus> {
  const res = await fetch('/api/me/following/status', {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ handles }),
  })
  if (!res.ok) throw new Error('follow status failed')
  return (await res.json()) as FollowStatus
}

export function CooksDiscovery({
  initialCooks,
  initialNextCursor,
  locale,
}: {
  initialCooks: RecommendedCook[]
  initialNextCursor: string | null
  locale: string
}) {
  const { messages } = useLocale()
  const m = messages.descobrirCozinheiros
  const cardLabels = messages.cozinheirosSugeridos
  const aiLabel = messages.busca.imagemSeloIa
  const cozinhaOptions: FacetOption[] = useCozinhaVocab().map(({ value, label }) => ({ value, label }))
  const pathname = usePathname()
  const returnTo = pathname ?? '/cooks'

  const session = useSession()
  const account = useAccountView()
  const semConta = useAccountUnresolved(account.view)
  const authed = !session.isPending && !session.error && !!session.data
  const viewerKey = authed ? (session.data?.user?.id ?? '') : ''

  const { saved, keep } = useReturnBox<{ list: Kept; filtersOpen: boolean }>(`cooks:${pathname}`)
  const [start] = useState(() => saved.list ?? null)

  const [q, setQ] = useState(start?.q ?? '')
  const [dq, setDq] = useState(start?.q ?? '') // termo debounced
  const [selectedCozinhas, setSelectedCozinhas] = useState<string[]>(start?.cozinhas ?? [])
  const [items, setItems] = useState<CookCardCook[]>(start?.items ?? initialCooks)
  const [cursor, setCursor] = useState<string | null>(start ? start.cursor : initialNextCursor)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<'page' | 'more' | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  // No mobile os filtros nascem recolhidos, como na home.
  const [filtersOpen, setFiltersOpen] = useState(saved.filtersOpen ?? false)
  // Quem repete uma chamada falha perde o botão: o foco vai para os resultados, não para o <body>.
  const resultsRef = useRef<HTMLDivElement | null>(null)
  const focusResults = () => resultsRef.current?.focus({ preventScroll: true })

  // debounce do termo (300ms) → dq
  useEffect(() => {
    const t = setTimeout(() => setDq(q.trim()), 300)
    return () => clearTimeout(t)
  }, [q])

  const mode: 'search' | 'recs' = dq.length >= COOK_MIN_SEARCH ? 'search' : 'recs'
  const cozinhaParam = selectedCozinhas.join(',')
  // No modo recs o TERMO não entra na assinatura — digitar 1–2 chars (ainda recs) não re-busca a lista.
  const sig = mode === 'search' ? `search|${dq}|${cozinhaParam}` : `recs||${cozinhaParam}`
  const SEED_SIG = 'recs||'

  const signature = `${sig}|${viewerKey}|${locale}`

  const tokenRef = useRef(0)
  const firstRun = useRef(true)
  // Enquanto a assinatura for a da lista devolvida, a 1ª página não é refeita.
  const keptRef = useRef<string | null>(start?.signature ?? null)
  // Critérios que PRODUZIRAM os cartões na tela (não os que a pessoa está digitando).
  const loadedRef = useRef(
    start
      ? { signature: start.signature, q: start.q, cozinhas: start.cozinhas }
      : { signature: `${SEED_SIG}||${locale}`, q: '', cozinhas: [] as string[] },
  )

  const fetchPage = useCallback(
    async (cur: string | null): Promise<Page> => {
      const cz = cozinhaParam ? `&cozinha=${encodeURIComponent(cozinhaParam)}` : ''
      const cc = cur ? `&cursor=${encodeURIComponent(cur)}` : ''
      const url =
        mode === 'search'
          ? `/api/search/cooks?q=${encodeURIComponent(dq)}${cz}${cc}`
          : `/api/cooks?locale=${encodeURIComponent(locale)}${cz}${cc}`
      // recs → cookie (personalização do logado); busca → cookie-free (viewer-independente, cacheável).
      const res = await fetch(url, { credentials: mode === 'search' ? 'omit' : 'include' })
      if (!res.ok) throw new Error('fetch failed')
      return (await res.json()) as Page
    },
    [mode, dq, cozinhaParam, locale],
  )

  // Pergunta "eu sigo?" sobre estes cartões e marca a resposta neles.
  const refreshFollowStatus = useCallback((token: number, page: CookCardCook[]) => {
    for (let from = 0; from < page.length; from += FOLLOW_STATUS_BATCH) {
      const handles = page.slice(from, from + FOLLOW_STATUS_BATCH).map((c) => c.handle)
      fetchFollowStatus(handles)
        .then((st) => {
          if (token !== tokenRef.current) return // assinatura superada enquanto o status voava
          const onPage = new Set(handles)
          const following = new Set(st.following)
          setItems((prev) =>
            prev.map((c) =>
              onPage.has(c.handle)
                ? { ...c, following: following.has(c.handle), isSelf: c.handle === st.self }
                : c,
            ),
          )
        })
        .catch(() => {}) // silencioso: fica "Seguir", como antes do #588
    }
  }, [])

  // #588: marca o estado de seguir nos cartões de UMA página da busca (só logado; recs já vem personalizado).
  const markFollowStatus = useCallback(
    (token: number, page: CookCardCook[]) => {
      if (mode === 'search' && authed) refreshFollowStatus(token, page)
    },
    [mode, authed, refreshFollowStatus],
  )

  // (re)carrega a 1ª página quando a assinatura OU o login muda. Pula SÓ o estado-seed inicial (recs
  // global anônimo), que o SSR já trouxe — evita um fetch redundante no caso anon mais comum.
  useEffect(() => {
    // Lista devolvida pelo voltar: nada é refeito, só o estado de seguir.
    if (keptRef.current === signature && reloadKey === 0) {
      if (authed) refreshFollowStatus(tokenRef.current, items)
      return
    }
    keptRef.current = null
    // Pula a 1ª busca SÓ no estado-seed anon COM seed não-vazio (o SSR já o trouxe). Se o seed veio vazio
    // (soluço do DB no SSR), NÃO pula → busca pra o anônimo se recuperar (não fica preso no vazio).
    const isSeedState = sig === SEED_SIG && !authed
    if (firstRun.current) {
      firstRun.current = false
      if (isSeedState && initialCooks.length > 0) return
    }
    const token = ++tokenRef.current
    setCursor(null) // zera o cursor JÁ — impede um load-more obsoleto disparar contra o cursor antigo
    setLoading(true)
    setLoadingMore(false)
    setError(null)
    fetchPage(null)
      .then((res) => {
        if (token !== tokenRef.current) return
        loadedRef.current = { signature, q: mode === 'search' ? dq : '', cozinhas: selectedCozinhas }
        setItems(res.cooks)
        setCursor(res.nextCursor)
        setLoading(false)
        markFollowStatus(token, res.cooks)
      })
      .catch(() => {
        if (token !== tokenRef.current) return
        setItems([])
        setCursor(null)
        setLoading(false)
        setError('page')
      })
    // sig+authed+locale cobrem TODAS as deps de fetchPage e de markFollowStatus (locale entra p/ re-buscar
    // os títulos no idioma novo após troca de locale — a instância persiste na navegação irmã); reexecutar
    // pela identidade do callback duplicaria.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, authed, locale, reloadKey])

  useEffect(() => {
    if (!loading && error !== 'page') keep({ list: { ...loadedRef.current, items, cursor } })
  }, [keep, items, cursor, loading, error])

  useEffect(() => keep({ filtersOpen }), [keep, filtersOpen])

  const loadMore = useCallback(() => {
    if (!cursor || loadingMore || loading) return
    const token = tokenRef.current
    setLoadingMore(true)
    setError(null)
    fetchPage(cursor)
      .then((res) => {
        if (token !== tokenRef.current) return // assinatura superada durante o load-more
        setItems((prev) => [...prev, ...res.cooks])
        setCursor(res.nextCursor)
        setLoadingMore(false)
        markFollowStatus(token, res.cooks)
      })
      .catch(() => {
        if (token !== tokenRef.current) return
        setLoadingMore(false)
        setError('more')
      })
  }, [cursor, loadingMore, loading, fetchPage, markFollowStatus])

  // scroll infinito: observa o sentinela no fim da lista.
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const el = sentinelRef.current
    // Depois de um erro NÃO observa: cada falha com o sentinela na tela dispararia outra chamada.
    if (!el || !cursor || error === 'more') return
    const obs = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) loadMore()
    })
    obs.observe(el)
    return () => obs.disconnect()
  }, [cursor, loadMore, error])

  const toggleCozinha = (value: string) =>
    setSelectedCozinhas((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value],
    )

  const showEmpty = !loading && error !== 'page' && items.length === 0

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
          {m.titulo}
        </h1>
        <p className="text-muted">{m.subtitulo}</p>
      </div>

      <AccountCheckNotice />

      <div className="max-w-reading">
        <label htmlFor="cooks-search" className="sr-only">
          {m.buscarLabel}
        </label>
        <Input
          id="cooks-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={m.buscarPlaceholder}
          autoComplete="off"
        />
      </div>

      {cozinhaOptions.length > 0 && (
        <button
          type="button"
          onClick={() => setFiltersOpen((v) => !v)}
          aria-expanded={filtersOpen}
          aria-controls="cooks-filters"
          className="inline-flex items-center gap-1.5 self-start rounded-full border border-border bg-surface px-3.5 py-1.5 text-sm font-medium text-fg transition-colors hover:border-brand sm:hidden"
        >
          {selectedCozinhas.length > 0
            ? messages.busca.filtrosContagem.replace('{count}', String(selectedCozinhas.length))
            : messages.busca.filtros}
        </button>
      )}

      <div className="flex flex-col gap-6 sm:flex-row sm:gap-8">
        {cozinhaOptions.length > 0 && (
          <aside
            id="cooks-filters"
            className={cn('sm:block sm:w-44 sm:shrink-0', filtersOpen ? 'block' : 'hidden')}
          >
            <FacetFieldset
              legend={m.cozinhaLabel}
              options={cozinhaOptions}
              selected={selectedCozinhas}
              onToggle={toggleCozinha}
            />
          </aside>
        )}
        <div ref={resultsRef} tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
          {error === 'page' ? (
            <div className="flex flex-col items-start gap-3">
              <p role="alert" className="text-fg">
                {messages.system.error}
              </p>
              <RetryButton
                type="button"
                variant="secondary"
                onClick={() => {
                  focusResults()
                  setReloadKey((k) => k + 1)
                }}
              >
                {messages.system.retry}
              </RetryButton>
            </div>
          ) : showEmpty ? (
            <p className="text-muted">{mode === 'search' ? m.vazioBusca : m.vazioLista}</p>
          ) : (
            <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {items.map((cook) => (
                <li key={cook.handle}>
                  <CookCard
                    cook={cook}
                    labels={cardLabels}
                    aiLabel={aiLabel}
                    textAiLabel={messages.busca.textoSeloIa}
                    authed={semConta ? null : authed}
                    returnTo={returnTo}
                  />
                </li>
              ))}
            </ul>
          )}
          {/* Sentinela do scroll infinito. Só o erro e o "carregando" são regiões vivas; os resultados não. */}
          <div ref={sentinelRef} aria-hidden className="h-1" />
          {error === 'more' && (
            <div className="mt-4 flex flex-col items-start gap-3">
              <p role="alert" className="text-fg">
                {messages.system.error}
              </p>
              <RetryButton
                type="button"
                variant="secondary"
                onClick={() => {
                  focusResults()
                  loadMore()
                }}
              >
                {messages.system.retry}
              </RetryButton>
            </div>
          )}
          {(loading || loadingMore) && (
            <p role="status" className="mt-4 text-sm text-muted">
              {m.carregando}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
