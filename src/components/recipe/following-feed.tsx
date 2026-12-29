'use client'
/**
 * Feed SEGUINDO (#277, ADR-0024) — o client que busca e renderiza as Receitas PÚBLICAS dos
 * Cozinheiros que o viewer SEGUE. Funde a disciplina de DOIS precedentes:
 *  - `MyRecipesList` (#61): guard de sessão (Visitante não tem feed) + fetch COM cookie (nativo) +
 *    reset/refetch por locale (AbortController no unmount + na troca de idioma).
 *  - `DiscoveryFeed` (#236): paginação por cursor keyset (IntersectionObserver + botão "Carregar
 *    mais"), append da próxima página; reusa `RecipeResultItem` (nunca duplica o item/lista).
 *
 * Diferença CRÍTICA vs `DiscoveryFeed`: NÃO usa `credentials:'omit'` — o feed é PER-VIEWER (precisa
 * do cookie de sessão); a rota `/api/feed/following` é só-logada (401 anon) e responde `no-store`. A
 * personalização aqui é LEGÍTIMA: é uma superfície SEPARADA, só-logada e NÃO-indexável (Modelo B —
 * nunca personaliza a home anon).
 *
 * UM caminho de reset ATÔMICO em `[locale, authed]`: aborta o in-flight (abortRef compartilhado por
 * página-1 e loadMore), zera `items`/`cursorRef`/`endReached`, refaz a página 1 e semeia o cursor do
 * `nextCursor` dela. Sem isso, ao trocar de idioma o cursor do locale ANTIGO sobreviveria e o
 * IntersectionObserver appendaria a página 2 do idioma errado sobre a lista recém-zerada. O guard
 * `if (loadingMore || cursorRef.current === null) return` impede o loadMore de disparar antes da
 * página 1 semear o cursor.
 *
 * Sem `<h1>`/`<main>` (vivem na page shell `/following`). O empty state é cause-NEUTRO (não-segue-
 * ninguém OU seguidos-sem-pública) e fica FORA da live region (a CTA não é status efêmero).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from '@/components/locale-link'
import { usePathname } from 'next/navigation'
import { useLocale } from '@/i18n/provider'
import { useSession } from '@/lib/auth-client'
import { useAccountView } from '@/lib/use-account-view'
import { LoadError } from '@/components/ui/load-error'
import { LoadingSkeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { RetryButton } from '@/components/ui/retry-button'
import type { SearchResult } from '@/domain/recipe-search-read'
import type { FeedResponse } from '@/domain/recipe-feed-read'
import { useReturnBox } from '@/lib/use-return-box'
import { RecipeResultItem, type BadgeLabels } from './recipe-result-item'

type Status = 'loading' | 'idle' | 'error'

/** O que a volta de uma receita encontra. `signature` amarra ao idioma e à conta. */
type Kept = { signature: string; items: SearchResult[]; nextCursor: string | null }

export function FollowingFeed() {
  const { locale, messages } = useLocale()
  const m = messages.seguindoFeed
  const mf = messages.feed
  const mb = messages.busca
  const session = useSession()
  const pathname = usePathname()
  const returnTo = pathname ?? '/following'
  // Visitante só busca depois que a sessão resolveu E está logado (sem disparar um 401 inútil).
  const account = useAccountView()
  const authed = account.view === 'in'
  const signature = `${locale}|${session.data?.user?.id ?? ''}`

  const { saved, keep } = useReturnBox<{ list: Kept }>(`seguindo:${pathname}`)
  // Lido uma vez, no mount: só vale se for o mesmo idioma e a mesma conta.
  const [start] = useState(() => (saved.list?.signature === signature ? saved.list : null))
  // Enquanto idioma e conta forem os da lista devolvida, a página 1 não é refeita.
  const keptRef = useRef<string | null>(start ? start.signature : null)

  const [items, setItems] = useState<SearchResult[]>(start?.items ?? [])
  const [status, setStatus] = useState<Status>(start ? 'idle' : 'loading')
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadMoreError, setLoadMoreError] = useState(false)
  const [endReached, setEndReached] = useState(start ? start.nextCursor === null : false)
  // #462: contador de RETRY da página 1 — bumpar re-dispara o effect de fetch (mesma superfície de
  // reset atômico do [locale, authed], sem duplicar a lógica de busca). A Busca já tem esse botão.
  const [reloadKey, setReloadKey] = useState(0)

  // Cursor da próxima página numa ref (lida pelo observer/loadMore SEM stale-closure). `null` ⇒ fim
  // OU página 1 ainda não carregada (o guard do loadMore trata os dois iguais: não pagina).
  const cursorRef = useRef<string | null>(start?.nextCursor ?? null)
  // UM abortRef compartilhado: página-1 e loadMore. Trocar locale/desmontar aborta o que estiver
  // em voo (incl. um loadMore stale do idioma antigo).
  const abortRef = useRef<AbortController | null>(null)
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  const badgeLabels: BadgeLabels = { catalogo: mb.seloCatalogo, comunidade: mb.seloComunidade }

  // Reset ATÔMICO + fetch da PÁGINA 1, keyed em [locale, authed]. Espelha MyRecipesList: setState
  // deferido (não-síncrono no corpo do effect) e limpeza da lista do locale anterior ANTES do refetch.
  useEffect(() => {
    if (!authed) return
    // Antes de abortar ou zerar o cursor: a lista devolvida segue paginando de onde parou.
    if (keptRef.current === signature && reloadKey === 0) return
    keptRef.current = null
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    // Zera o cursor SINCRONAMENTE (no corpo do effect, NÃO no setTimeout): ao trocar de locale o
    // observer re-registra NESTE MESMO commit (dep [loadMore]) e `observe()` entrega um callback
    // inicial pro sentinel já intersectando — que poderia disparar `loadMore` ANTES do setTimeout
    // rodar. Sem zerar o cursor aqui, o guard `cursorRef.current === null` do loadMore não barraria
    // esse disparo com o cursor do locale ANTIGO (abortaria a busca da página 1 → spinner travado).
    // Isto é o que torna o reset de fato ATÔMICO contra o observer; o resto (setState) pode ser
    // deferido sem risco (a lista/flags vivem fora da live region).
    cursorRef.current = null

    const url = new URL('/api/feed/following', window.location.origin)
    url.searchParams.set('locale', locale)

    const t = setTimeout(() => {
      // Reset do estado de render (deferido — setState não pode rodar síncrono no corpo do effect):
      // zera a lista/flags do locale anterior ANTES da nova página 1.
      setItems([])
      setStatus('loading')
      setLoadMoreError(false)
      setLoadingMore(false)
      setEndReached(false)
      void (async () => {
        try {
          const res = await fetch(url, { signal: controller.signal }) // COM cookie (per-viewer)
          if (!res.ok) {
            setStatus('error')
            return
          }
          const body: FeedResponse = await res.json()
          setItems(body.feed)
          cursorRef.current = body.nextCursor
          setEndReached(body.nextCursor === null)
          setStatus('idle')
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return
          setStatus('error')
        }
      })()
    }, 0)

    return () => {
      clearTimeout(t)
      controller.abort()
    }
  }, [locale, authed, reloadKey, signature])

  useEffect(() => () => abortRef.current?.abort(), [])

  // Guarda só a lista assentada (nunca o "carregando" nem um erro da página 1).
  useEffect(() => {
    if (status === 'idle' && authed) keep({ list: { signature, items, nextCursor: cursorRef.current } })
  }, [keep, status, authed, signature, items])

  // Próxima página (append). Guard: nada se já carregando OU sem cursor (fim, ou página 1 ainda não
  // semeou). Aborta o in-flight anterior (compartilha o abortRef com a página 1).
  const loadMore = useCallback(() => {
    const cursor = cursorRef.current
    if (loadingMore || cursor === null) return
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    const url = new URL('/api/feed/following', window.location.origin)
    url.searchParams.set('locale', locale)
    url.searchParams.set('cursor', cursor)

    setLoadingMore(true)
    setLoadMoreError(false)
    void (async () => {
      try {
        const res = await fetch(url, { signal: controller.signal }) // COM cookie (per-viewer)
        if (!res.ok) {
          setLoadMoreError(true)
          setLoadingMore(false)
          return
        }
        const body: FeedResponse = await res.json()
        setItems((prev) => [...prev, ...body.feed])
        cursorRef.current = body.nextCursor
        setEndReached(body.nextCursor === null)
        setLoadingMore(false)
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setLoadMoreError(true)
        setLoadingMore(false)
      }
    })()
  }, [loadingMore, locale])

  // Scroll infinito via IntersectionObserver. Guarda para jsdom (sem IO ⇒ só o botão).
  // Depois de um erro NÃO observa: cada falha com o sentinela na tela dispararia outra chamada.
  // `hasSentinel` nas deps: o sentinela só existe depois da página 1, e sem isto o scroll infinito só
  // começava depois do primeiro clique em "Carregar mais".
  const hasSentinel = !endReached && items.length > 0
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || loadMoreError) return
    const el = sentinelRef.current
    if (el === null) return
    const obs = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) loadMore()
    })
    obs.observe(el)
    return () => obs.disconnect()
  }, [loadMore, loadMoreError, hasSentinel])

  // ── Guard de sessão (Visitante não tem feed Seguindo) ───────────────────────
  if (account.view === 'pending') return <LoadingSkeleton label={messages.system.loading} shape="cards" />
  if (account.view === 'unknown') return <LoadError message={messages.system.error} onRetry={account.retry} />
  if (!authed) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-muted">{m.precisaEntrar}</p>
        <Button asChild>
          <Link href={`/sign-in?returnTo=${encodeURIComponent(returnTo)}`}>{messages.nav.signIn}</Link>
        </Button>
      </div>
    )
  }

  const hasMore = !endReached
  // Vazio só quando NÃO há mais páginas (espelha DiscoveryFeed: `endReached && items 0`) — assim o
  // empty state nunca aparece enquanto a paginação ainda poderia trazer linhas (defensivo "nunca tela
  // quebrada"; idêntico ao gate por `status==='idle'` em todos os casos alcançáveis, pois o feed vazio
  // alcançável sempre vem com `nextCursor` null ⇒ endReached).
  const isEmpty = endReached && items.length === 0

  return (
    <div className="flex flex-col gap-8">
      {items.length > 0 && (
        <ul className="flex flex-col">
          {items.map((it) => (
            <RecipeResultItem
              key={it.recipeId}
              titleAs="h2"
              recipeId={it.recipeId}
              locale={locale}
              slug={it.slug}
              displayedTitle={it.displayedTitle}
              origin={it.origin}
              autoTranslationSignal={it.autoTranslationSignal}
              badgeLabels={badgeLabels}
              autoTranslationLabel={mb.traducaoAutomatica}
              isOwn={it.isOwn}
              ownLabel={mb.seloMinha}
              author={it.author}
              byLabel={mb.porAutor}
              imageUrl={it.imageUrl}
              imageSrcSet={it.imageSrcSet}
              imageAiGenerated={it.imageAiGenerated}
              aiLabel={mb.imagemSeloIa}
              aiShortLabel={mb.imagemSeloIaCurto}
              textAiGenerated={it.textAiGenerated}
              textAiLabel={mb.textoSeloIa}
            />
          ))}
        </ul>
      )}

      {/* Empty state cause-NEUTRO (ponte pra descoberta, AC4) — FORA da live region (a CTA não é
          status efêmero). vazioTitulo é <h2> sob o <h1> da page (estrutura de documento p/ leitor). */}
      {isEmpty && (
        <div className="flex flex-col items-start gap-3">
          <h2 className="font-display text-xl font-semibold text-fg">{m.vazioTitulo}</h2>
          <p className="text-muted">{m.vazioCorpo}</p>
          <Button asChild>
            {/* #308: leva à Descoberta de Cozinheiros dedicada (`/cooks`), não mais à home. */}
            <Link href="/cooks">{m.vazioCta}</Link>
          </Button>
        </div>
      )}

      {/* O desenho do que vem; o texto para o leitor de tela fica na região viva, que persiste. */}
      {status === 'loading' && <LoadingSkeleton shape="cards" />}

      {/* Paginação (fora da live region). O botão fica montado enquanto há mais; o sentinel
          auto-carrega ao scrollar. */}
      {hasMore && items.length > 0 && (
        <div className="flex flex-col items-center gap-2">
          <div ref={sentinelRef} aria-hidden="true" />
          <Button
            type="button"
            variant="secondary"
            onClick={loadMore}
            // `aria-disabled` e não `disabled`: travado, o botão continua com o foco (o `loadMore` já
            // ignora o segundo clique).
            aria-disabled={loadingMore}
            aria-busy={loadingMore}
            className="aria-disabled:opacity-50"
          >
            {loadMoreError ? messages.system.retry : mf.carregarMais}
          </Button>
        </div>
      )}

      {/* Live region: só mensagens efêmeras CURTAS (loading/erro/fim). */}
      <div aria-live="polite" className="flex flex-col items-center gap-2 text-sm text-muted">
        {status === 'loading' && <span className="sr-only">{messages.system.loading}</span>}
        {(status === 'error' || loadMoreError) && (
          <p role="alert" className="font-medium text-fg">
            {messages.system.error}
          </p>
        )}
        {/* #462: erro da PÁGINA 1 (lista vazia) — sem isto o feed ficava num beco (a Busca já tinha
            retry). O loadMore mantém o próprio botão "carregar mais" montado, então só a página 1
            precisa desta afordância. Bumpar `reloadKey` re-dispara o effect de fetch. */}
        {status === 'error' && (
          <RetryButton
            type="button"
            variant="secondary"
            onClick={() => setReloadKey((k) => k + 1)}
          >
            {messages.system.retry}
          </RetryButton>
        )}
        {loadingMore && <p>{messages.system.loading}</p>}
        {endReached && items.length > 0 && <p>{mf.fim}</p>}
      </div>
    </div>
  )
}
