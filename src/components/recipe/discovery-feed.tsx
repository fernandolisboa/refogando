'use client'
/**
 * Feed da Descoberta-home (#236, ADR-0020) — a lista PLANA e cronológica do pool em estado de REPOUSO
 * de `/{locale}`. Sucessor do `RecipeFeedExperience` (#103): a MESMA mecânica de scroll infinito +
 * paginação por cursor keyset (`/api/feed`), mas SEEDADA com a 1ª página que o Server Component já
 * renderizou no HTML (o crawler vê o pool sem JS; o cliente assume daí pra paginar). Reusa
 * `RecipeResultItem` (nunca duplica o item/lista). É um FILHO de `SearchExperience`: vive dentro da
 * superfície da Busca e aparece SÓ no repouso (sem critério). Ao buscar/filtrar, o pai o troca pelos
 * resultados de busca (refino inline).
 *
 * ADR-0010: consome o ROUTE HANDLER `GET /api/feed` via `fetch` (NÃO Server Actions) p/ as páginas
 * SEGUINTES. A 1ª página NÃO é re-buscada — vem como prop `initialItems` (do SSR anônimo/cacheável).
 * Bilíngue: a chrome (`useLocale`) governa os rótulos; o feed seeded já veio no locale do path.
 *
 * Scroll infinito: `IntersectionObserver` num sentinel chama `loadMore`; fallback ACESSÍVEL (e o que o
 * jsdom exercita) é um botão "Carregar mais". A11y: a `<ul>` fica FORA da live region (append não floda
 * o leitor de tela); a live region cobre só mensagens curtas (loading/fim/erro). O título da home vive
 * no PAI (`SearchExperience`), então aqui NÃO há `<h1>`/`<main>` — é um bloco componível.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocale } from '@/i18n/provider'
import { Button } from '@/components/ui/button'
import type { SearchResult } from '@/domain/recipe-search-read'
import type { FeedResponse } from '@/domain/recipe-feed-read'
import { RecipeResultItem, type BadgeLabels } from './recipe-result-item'

/** O que já foi carregado, para o pai devolver depois de um voltar ou de limpar a busca. */
export type FeedKeep = { items: SearchResult[]; nextCursor: string | null }

export function DiscoveryFeed({
  initialItems,
  initialNextCursor,
  kept = null,
  onKeep,
}: {
  /** 1ª página JÁ renderizada no SSR (pool público anônimo). O cliente NÃO a re-busca. */
  initialItems: SearchResult[]
  /** Cursor da 2ª página (null = a 1ª já é o fim). Vem do mesmo `buildFeedResponse` do SSR. */
  initialNextCursor: string | null
  /** O que o pai guardou de antes: se vier, o feed nasce dele em vez da 1ª página. */
  kept?: FeedKeep | null
  /** Avisa o pai do que está carregado. */
  onKeep?: (feed: FeedKeep) => void
}) {
  const { locale, messages } = useLocale()
  const m = messages.busca
  const mf = messages.feed

  const [start] = useState<FeedKeep>(() => kept ?? { items: initialItems, nextCursor: initialNextCursor })
  const [items, setItems] = useState<SearchResult[]>(start.items)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadMoreError, setLoadMoreError] = useState(false)
  const [endReached, setEndReached] = useState(start.nextCursor === null)

  // Fim do feed: leva a pessoa à caixa de busca do header (`HomeSearchBar`, id `search-q`). O `focus()`
  // rola até ela; sem a caixa montada (teste que monta só o feed), não faz nada.
  const focarBusca = useCallback(() => {
    const input = document.getElementById('search-q')
    if (input instanceof HTMLInputElement) input.focus()
  }, [])

  // Próximo cursor numa ref: o observer/loadMore o leem SEM stale-closure. Seedado com o do SSR.
  const cursorRef = useRef<string | null>(start.nextCursor)
  const abortRef = useRef<AbortController | null>(null)
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  const badgeLabels: BadgeLabels = { catalogo: m.seloCatalogo, comunidade: m.seloComunidade }
  const ownLabel = m.seloMinha

  // Carrega a PRÓXIMA página (append). A 1ª já veio seeded — só páginas seguintes batem o /api/feed.
  // ANÔNIMO de propósito (`credentials: 'omit'` ⇒ NÃO manda o cookie de sessão): a página 1 é o pool
  // público SSR (viewerId undefined); SEM `omit`, o fetch mandaria o cookie por padrão e o /api/feed
  // (auth-OPCIONAL, sem 401) resolveria o `viewerId` do LOGADO — daí as páginas 2+ passariam a incluir
  // as PRÓPRIAS PRIVADAS do usuário no meio do stream, contradizendo o contrato "anônimo, igual à
  // página 1 indexável" e quebrando a coerência de keyset na fronteira de página. Com `omit`, toda a
  // paginação bate com o SSR anônimo (pool público puro). A personalização do logado vive na superfície
  // PESSOAL ("Minhas criações"), nunca na Descoberta-home.
  const loadMore = useCallback(() => {
    const cursor = cursorRef.current
    if (loadingMore || cursor === null) return
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    const url = new URL('/api/feed', window.location.origin)
    url.searchParams.set('locale', locale)
    url.searchParams.set('cursor', cursor)

    setLoadingMore(true)
    setLoadMoreError(false)
    void (async () => {
      try {
        const res = await fetch(url, { signal: controller.signal, credentials: 'omit' })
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

  useEffect(() => () => abortRef.current?.abort(), [])

  useEffect(() => {
    onKeep?.({ items, nextCursor: cursorRef.current })
  }, [items, onKeep])

  // Scroll infinito via IntersectionObserver. Guarda para jsdom (sem IO ⇒ só o botão).
  // Depois de um erro NÃO observa: o sentinela segue na tela e cada falha dispararia outra chamada.
  // Quem tenta de novo é a pessoa, pelo botão.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || loadMoreError) return
    const el = sentinelRef.current
    if (el === null) return
    const obs = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) loadMore()
    })
    obs.observe(el)
    return () => obs.disconnect()
  }, [loadMore, loadMoreError])

  const hasMore = !endReached
  const isEmpty = endReached && items.length === 0

  return (
    <div className="flex flex-col gap-8">
      {/* #5 (Direção C): manchete serifada VISÍVEL do feed de repouso. É o ÚNICO heading visível da home
          INDEXÁVEL (o `<h1>` do pai é sr-only) — dá estrutura crawlável; `<h2>` sob o `<h1>` da Busca. */}
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-xl font-semibold tracking-tight text-fg">{mf.titulo}</h2>
        <p className="text-muted">{mf.subtitulo}</p>
      </div>

      {items.length > 0 && (
        <ul className="flex flex-col">
          {items.map((it) => (
            <RecipeResultItem
              key={it.recipeId}
              recipeId={it.recipeId}
              locale={locale}
              slug={it.slug}
              displayedTitle={it.displayedTitle}
              origin={it.origin}
              autoTranslationSignal={it.autoTranslationSignal}
              badgeLabels={badgeLabels}
              autoTranslationLabel={m.traducaoAutomatica}
              isOwn={it.isOwn}
              ownLabel={ownLabel}
              author={it.author}
              byLabel={m.porAutor}
              imageUrl={it.imageUrl}
              imageSrcSet={it.imageSrcSet}
              imageAiGenerated={it.imageAiGenerated}
              aiLabel={m.imagemSeloIa}
              aiShortLabel={m.imagemSeloIaCurto}
              textAiGenerated={it.textAiGenerated}
              textAiLabel={m.textoSeloIa}
            />
          ))}
        </ul>
      )}

      {/* Paginação (fora da live region). O botão fica montado enquanto há mais; o sentinel
          auto-carrega ao scrollar. */}
      {hasMore && (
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

      {/* Live region: só mensagens efêmeras CURTAS. O fim do feed é em itálico serifado (Direção C). */}
      <div aria-live="polite" className="flex flex-col items-center gap-2 text-sm text-muted">
        {loadingMore && <p>{messages.system.loading}</p>}
        {loadMoreError && <p className="text-fg">{messages.system.error}</p>}
        {isEmpty && <p>{mf.vazio}</p>}
        {endReached && items.length > 0 && (
          <p className="text-center">
            <span className="font-display italic">{mf.fim}</span> {mf.fimPergunta}{' '}
            <button
              type="button"
              onClick={focarBusca}
              className="font-medium text-brand-ink underline-offset-4 hover:underline"
            >
              {mf.fimBuscar}
            </button>
          </p>
        )}
      </div>
    </div>
  )
}
