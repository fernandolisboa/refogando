/**
 * Página de detalhe da Receita (#57, #230) — Server Component. URL canônica = SLUG per-locale
 * (`/{locale}/recipes/<slug>`, ADR-0020 decisão 4). O segmento dinâmico `[id]` carrega OU um slug
 * OU (links antigos / bookmark do dono) o UUID interno.
 *
 * DOIS caminhos de leitura, deliberadamente separados (ADR-0020 — "leitura indexável anônima e
 * cacheável, separada da leitura do dono"):
 *
 *  1. PÚBLICO/INDEXÁVEL (slug): `loadRecipeRowBySlug` + `loadRecipeRowsForRow` leem do DB DIRETO, ANÔNIMO e CACHEÁVEL —
 *     SEM cookie/sessão, SEM self-fetch com `no-store`, SEM forçar render dinâmico, SEM
 *     personalizar pro crawler. Aplica o gate de leitura pública (= gate de indexação default-open:
 *     comunidade/Catálogo E não-`playful` E não-removida). Achou ⇒ renderiza a view só-leitura e
 *     termina SEM tocar cookies (a rota fica estaticamente renderizável/cacheável). É o caminho
 *     quente do Google e de qualquer anônimo. `RecipeDetailActions` é client component
 *     (`useSession`) ⇒ a afordância "Criar minha versão"/convite resolve no cliente sem cookie.
 *
 *  2. DONO (privado/dinâmico): quando o caminho 1 devolve `null` (Receita privada/playful/removida
 *     OU slug inexistente), OU quando o `[id]` é um UUID legado que NÃO 308-ou (= a Receita não é
 *     leitura pública: sem slug público), caímos no caminho do dono — `?original` legado +
 *     `loadRecipeDetailView` (o MESMO loader do `GET /api/recipes/[id]`, chamado direto com os headers
 *     da request — sem self-fetch HTTP; reimpõe ownership e devolve `null` ⇒ 404 leak-safe a quem não
 *     é dono). Esse caminho é dinâmico por natureza (lê cookie) e PRESERVA o fluxo de
 *     leitura+edição do dono do rework Criar/Editar — mas NÃO contamina o caminho 1.
 *
 * Canonicalização UUID→slug (permanente): mora AQUI, no Server Component. Um `[id]` com forma de
 * UUID legado resolve o slug PÚBLICO (gateado por `resolvePublicSlugForLocale`) do locale e dá um
 * `permanentRedirect` — o redirect PERMANENTE idiomático de Server Component, que o Next 16 emite
 * como **308** (equivalente ao 301 do ADR p/ SEO: permanente, cacheável, consolida link equity). O
 * gate é LEAK-SAFE: só Receitas de leitura pública 308-am; um UUID NÃO-público (privado/playful/
 * removido/sem-slug) NÃO redireciona — cai no caminho do dono (2), que devolve 404 leak-safe a quem
 * não é dono. Assim NÃO se vaza o slug (derivado do título) nem a existência de Receita privada.
 * Manter o gate+redirect AQUI (não no proxy) honra o ADR ("leitura/gate no server component") e
 * mantém o proxy header-only (sem DB no caminho quente de toda navegação).
 *
 * Slug de OUTRO idioma (`/en-US/recipes/<slug pt-BR>`): quando o slug não dá em nada no idioma da URL,
 * `siblingRecipePath` procura a receita pelo slug do outro idioma e, se quem pede pode lê-la, redireciona
 * (307) para o endereço dela neste idioma. Receita que a pessoa não pode ler segue 404.
 *
 * Status HTTP: esta rota fica FORA do grupo `(com-carregamento)` (sem `loading.tsx` acima dela), então
 * nada é enviado antes de o render decidir o desfecho. O 308 sai como 308 com `Location`, e o
 * `notFound()` como 404 de verdade. Não pôr Suspense/`loading.tsx` acima das chamadas de
 * `permanentRedirect`/`notFound` abaixo: o status voltaria a ser 200. Dentro do `DetailChrome` há um
 * `<Activity>`, não um `<Suspense>` (ver o comentário lá).
 */
import { Activity, cache } from 'react'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound, permanentRedirect, redirect } from 'next/navigation'
import { BackLink } from '@/components/back-link'
import { Container } from '@/components/container'
import { RecipeDetailView } from '@/components/recipe/recipe-detail-view'
import { RecipeEngagementControls } from '@/components/recipe/recipe-engagement-controls'
import { RecipeShoppingListButton } from '@/components/recipe/recipe-shopping-list-button'
import { RecipeMealPlanButton } from '@/components/recipe/recipe-meal-plan-button'
import { RecipeShareButton } from '@/components/recipe/recipe-share-button'
import { PortionScaleProvider } from '@/components/recipe/recipe-portion-scale-context'
import {
  RecipeReviewSection,
  type ReviewViewSerialized,
} from '@/components/recipe/recipe-review-section'
import { RecipeManagementArea } from '@/components/recipe/recipe-management-area'
import {
  RecipeOwnerEditButton,
  RecipeOwnershipProvider,
} from '@/components/recipe/recipe-ownership'
import { AccountCheckNotice } from '@/components/account-check-notice'
import { RecipeSimilarRail } from '@/components/recipe/recipe-similar-rail'
import type { RecipeView } from '@/domain/recipe-read'
import { resolveRecipeView } from '@/domain/recipe-read'
import { projectResult, type SearchResult } from '@/domain/recipe-search-read'
import { loadSimilarRecipes } from '@/server/recipe/similar'
import { decideRecipeDetailRoute, recipeDetailPath } from '@/domain/recipe-detail-route'
import { shouldShowCatalogDisclosure } from '@/domain/catalog-disclosure-config'
import { localizeCozinhaVocab, resolveCozinhaLabel } from '@/domain/cozinha-label'
import { loadCatalogDisclosureConfig } from '@/server/app-config'
import { loadVocabulary } from '@/server/vocabulary/load'
import { loadActiveCozinhaSlugs } from '@/server/vocabulary/active-set'
import { buildRecipeMetadata, buildRecipeJsonLd, serializeJsonLd } from '@/domain/recipe-seo'
import type { Locale } from '@/i18n/locale'
import { MESSAGES } from '@/i18n/messages'
import { getDb } from '@/server/deps'
import {
  loadRecipeRowBySlug,
  loadRecipeRowsForRow,
  resolvePublicSlugForLocale,
} from '@/server/recipe/load'
import { loadRecipeDetailView } from '@/server/recipe/detail-view'
import { siblingRecipePath } from '@/server/recipe/sibling-slug'
import { LOCALE_PATHS_ATTR, recipeLocalePaths, type LocalePaths } from '@/i18n/page-paths'
import { loadDerivedCredit } from '@/server/recipe/derived-credit'
import { loadRecipeReviews } from '@/server/recipe/review'
import {
  buildRecipeSeoInputFromRows,
  loadRecipeSlugMap,
  slugMapFromTranslations,
} from '@/server/recipe/seo'
import { getBaseUrlFromEnv } from '@/server/http/base-url'
import { resolvePageLocale, resolveContentLocale } from '@/server/http/page-locale'

/**
 * Cache do roteador no navegador (ADR-0053): por 5 minutos, voltar a uma receita já aberta (por link,
 * não só pelo botão voltar) reusa a página que o navegador já tem, sem ir ao servidor. Vale só para esta
 * rota; as outras seguem buscando a página a cada navegação (`staleTimes.dynamic` padrão, 0).
 * O que muda a página pela mão de quem está vendo (editar, avaliar, salvar no caminho do dono, imagem,
 * crédito, nome/@ e crédito global no perfil) chama `router.refresh()`, que limpa esse cache na hora. A
 * sessão que sai ou troca recarrega a página (`SessionLossGuard`). Fica de fora a mudança feita por OUTRA
 * pessoa (ou pela curadoria em outra tela) nesses 5 minutos, inclusive um 404 visto antes de a receita ser
 * publicada: aparece na próxima busca ou num recarregar. É o cache de UMA aba: nada é servido a outra pessoa, então uma receita despublicada
 * nunca vaza por aqui (o motivo de o ISR do detalhe não ter sido feito, docs/perf/2026-10-14-…).
 */
export const unstable_dynamicStaleTime = 300

/**
 * Dedup por-request (React.cache) das leituras públicas que `generateMetadata` E o render fazem
 * pelo MESMO (slug, locale)/recipeId no mesmo request — o Next não dedup raw DB sozinho. `cache()`
 * memoiza por argumentos no escopo do request: a 2ª chamada (render, depois do metadata) reusa o
 * resultado em vez de bater o banco de novo. Build-safe: nenhuma delas toca `headers()`/`cookies()`,
 * então a memoização NÃO contamina a cacheabilidade do caminho público.
 *
 * A leitura da receita vem em DOIS passos memoizados (linha por slug com o veredito do gate público,
 * depois o resto) para o render disparar o segundo em paralelo com avaliações, semelhantes e crédito,
 * que só precisam da linha (ADR-0053). `loadRecipeRowsForRowCached` recebe a MESMA linha (mesma
 * identidade, vinda do cache do passo 1), então o metadata e o render dividem também o segundo passo. O
 * mapa de slugs do hreflang sai das traduções que o segundo passo já trouxe.
 */
const loadRecipeRowBySlugCached = cache(loadRecipeRowBySlug)
const loadRecipeRowsForRowCached = cache(loadRecipeRowsForRow)
// #319 (ADR-0025 Decisão 5): conjunto ATIVO de cozinhas, memoizado por request — o caminho de
// metadados E o de render compartilham UMA query. Alimenta o
// gate ACTIVE-ONLY de `recipeCuisine`/OG no builder PURO (suggested/deprecated ⇒ ausente no grafo).
const loadActiveCozinhaSlugsCached = cache(loadActiveCozinhaSlugs)
const resolvePublicSlugForLocaleCached = cache(resolvePublicSlugForLocale)
// A leitura do caminho do DONO, dividida entre o metadata (título da aba) e o render. Lê `headers()`: só
// pode ser chamada fora do caminho público. Devolve `null` para quem não pode ler (leak-safe).
const loadOwnerViewCached = cache(async (id: string, contentLocale: string, pageLocale: Locale) =>
  loadRecipeDetailView(getDb(), {
    id,
    requestLocale: contentLocale,
    headers: await headers(),
    pageLocale,
  }),
)

/**
 * Metadados indexáveis do detalhe (#232 OG, #233 canonical/hreflang/x-default/robots, #234 alimenta
 * o JSON-LD via o mesmo input) — `generateMetadata` da MESMA rota do render. No caminho PÚBLICO é CACHEÁVEL
 * por design: NÃO toca `headers()`/`cookies()` (usa `getBaseUrlFromEnv`, env-only) e lê por slug
 * (`loadRecipeRowBySlug` com `publicRead`, anônimo). Assim a página indexável NÃO vira dinâmica.
 *
 * Dois desfechos, espelhando o render:
 *  - SLUG público elegível ⇒ metadados completos (OG/canonical/hreflang/robots index,follow).
 *  - Qualquer outra coisa (UUID legado, slug privado/inexistente = caminho do DONO/dinâmico) ⇒
 *    `noindex` (não vaza nem indexa o caminho do dono). O título da aba só sai quando quem pede pode ler a
 *    receita (a mesma leitura com cookie do render, `loadOwnerViewCached`).
 */
export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ original?: string }>
}): Promise<Metadata> {
  const { locale: pathLocale, id } = await params
  const locale = resolvePageLocale({ urlLocale: pathLocale })
  const baseUrl = getBaseUrlFromEnv() // build-safe (env-only, SEM headers) ⇒ mantém cacheável.

  const route = decideRecipeDetailRoute(id)
  let ownerUuid: string | null = null
  if (route.kind === 'slug') {
    const found = await loadRecipeRowBySlugCached(getDb(), route.slug, locale)
    ownerUuid = found?.row.id ?? null
    if (found?.publicRead) {
      const [rows, activeCozinhas] = await Promise.all([
        loadRecipeRowsForRowCached(getDb(), found.row),
        loadActiveCozinhaSlugsCached(getDb()),
      ])
      const slugMap = slugMapFromTranslations(rows.translations)
      const input = buildRecipeSeoInputFromRows({
        rows,
        locale,
        baseUrl,
        slugMap,
        eligible: true,
        activeCozinhas,
      })
      return buildRecipeMetadata(input)
    }
  } else if ((await resolvePublicSlugForLocaleCached(getDb(), route.uuid, locale)) == null) {
    // UUID que não vai ser 308-ado (receita privada, ou pública sem slug neste idioma): a página renderiza.
    ownerUuid = route.uuid
  }
  // Caminho do dono/privado/UUID legado: NÃO indexar (default-open só vale pro caminho público).
  // metadataBase mesmo assim (links absolutos consistentes), sem canonical/OG de conteúdo privado.
  let title: string | undefined
  if (ownerUuid != null) {
    const { original } = await searchParams
    const contentLocale = resolveContentLocale({ pageLocale: locale, original })
    title = (await loadOwnerViewCached(ownerUuid, contentLocale, locale))?.name || undefined
  }
  return {
    metadataBase: new URL(baseUrl),
    robots: { index: false, follow: false },
    ...(title ? { title } : {}),
  }
}

export default async function RecipeDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>
  searchParams: Promise<{ original?: string; reviewImage?: string }>
}) {
  const { locale: pathLocale, id } = await params

  // Locale da CHROME = SEGMENTO da URL (ADR-0020/#228). Resolvido SEM cookie no caminho público: o
  // path é a fonte da verdade e o proxy garante o prefixo canônico; cookie/Accept-Language só
  // entram como rede de segurança no caminho do dono (que já é dinâmico).
  const locale = resolvePageLocale({ urlLocale: pathLocale })

  // Decisão PURA de forma do param: UUID legado (resolver slug + 308) vs slug (público + fallback dono).
  const route = decideRecipeDetailRoute(id)

  // ── UUID legado: resolve o slug PÚBLICO (gateado) e dá um permanentRedirect (308) pro canônico ──
  // Leak-safe: `resolvePublicSlugForLocale` aplica o gate de leitura pública (= índice). Receita
  // pública com slug ⇒ 308 pro slug (canonicalização permanente, ADR-0020 decisão 4). NÃO-pública
  // (privada/playful/removida) ou sem slug ⇒ slug NULL ⇒ NÃO redireciona: cai no caminho do DONO
  // abaixo (cookie, 404 leak-safe), sem vazar o slug (derivado do título) nem a existência.
  if (route.kind === 'redirect-uuid') {
    const slug = await resolvePublicSlugForLocaleCached(getDb(), route.uuid, locale)
    // permanentRedirect (308) NÃO retorna — lança e encerra o render. SÓ para UUIDs públicos.
    if (slug != null) permanentRedirect(recipeDetailPath(locale, slug))
    // slug == null ⇒ não-público/sem-slug: segue pro caminho do dono (usa o uuid direto). NÃO 404
    // aqui (o dono ainda precisa ler a própria privada por uuid legado/bookmark).
  }

  // ── PÚBLICO por slug: leitura ANÔNIMA e CACHEÁVEL via DB direto (NÃO toca cookie/sessão) ─────
  // SÓ quando o `[id]` é um slug (não um UUID): o UUID público já foi 308-ado acima, então um
  // UUID que chega adiante é NÃO-público e vai direto pro caminho do dono (não paga a query pública).
  // A linha do slug (com o veredito do gate público) serve aos dois caminhos: o público a usa inteira;
  // o do dono, abaixo, só o `id` (no lugar de uma 2ª busca pelo mesmo slug).
  const bySlug =
    route.kind === 'slug' ? await loadRecipeRowBySlugCached(getDb(), route.slug, locale) : null
  if (bySlug?.publicRead) {
    const publicRow = bySlug.row
    // Tudo abaixo depende só da linha da receita (já lida e gateada acima), então roda em PARALELO,
    // inclusive o resto da própria receita (traduções, itens, tags, autor, imagem). O postgres.js no
    // pooler gasta duas idas e voltas por consulta; com a função em iad1 e o banco em sa-east-1 cada
    // uma custava ~120 ms (antes do gru1, ADR-0053). O mapa de slugs sai das traduções carregadas.
    //  - JSON-LD Recipe (#234): emitido SÓ no caminho PÚBLICO/indexável (a Receita elegível chegou
    //    aqui). Mesmo input dos metadados; base build-safe (env, sem headers ⇒ não força dinâmico).
    //  - Avaliações (#363): leitura COOKIE-FREE (mantém o caminho público cacheável). `null` fora do
    //    pool ⇒ a seção some. O MESMO agregado (média CRUA + contagem REAL, já filtrado
    //    `moderated_at IS NULL`) alimenta o `aggregateRating` do JSON-LD (#367) — SEM query nova; o
    //    número do markup casa com o exibido na página.
    //  - #237: aviso de catálogo AI-assistido — CORTESIA editorial. Lê a config (DB direto, SEM cookie:
    //    mantém o caminho público anônimo/cacheável) e resolve o TEXTO só quando deve mostrar (catálogo +
    //    ligado). NÃO toca os selos obrigatórios (proveniência/imagem ai_generated) — é puramente aditivo.
    //  - #454: trilho de semelhantes — vitrine pública não-personalizada, mesma leitura anônima
    //    cacheável (sem cookie, sem IA na hora).
    //  - #610: crédito da derivada (só consulta a base quando a receita é derivada). Sem cookie, como o resto.
    //  - Rótulos de cozinha da chrome (`DetailChrome`), antes lidos em série depois de tudo isto.
    const [
      publicRows,
      activeCozinhas,
      reviewData,
      catalogDisclosure,
      similar,
      { basedOn },
      cozinhaVocab,
    ] = await Promise.all([
      loadRecipeRowsForRowCached(getDb(), publicRow),
      loadActiveCozinhaSlugsCached(getDb()),
      loadRecipeReviews(getDb(), { id: publicRow.id, row: publicRow }),
      resolveCatalogDisclosure(publicRow.origin),
      loadSimilarForDetail(publicRow.id, locale),
      loadDerivedCredit(getDb(), { recipe: publicRow, locale }),
      loadCozinhaVocab(locale),
    ])
    // Caminho PÚBLICO anônimo/cacheável (sem cookie — não personaliza nem força dinâmico).
    // `viewerSaved` fica AUSENTE (anônimo) — o estado do viewer é resolvido no cliente pelos
    // controles quando logado. Mantém a rota cacheável.
    const view = resolveRecipeView({
      recipe: publicRows.recipe,
      translations: publicRows.translations,
      ingredients: publicRows.ingredients,
      tags: publicRows.tags,
      requestLocale: locale,
      ...(publicRows.author ? { author: publicRows.author } : {}),
      ...(basedOn ? { basedOn } : {}),
      ...(publicRows.imageUrl ? { imageUrl: publicRows.imageUrl } : {}),
      ...(publicRows.imageSrcSet ? { imageSrcSet: publicRows.imageSrcSet } : {}),
      ...(publicRows.imageAiGenerated ? { imageAiGenerated: publicRows.imageAiGenerated } : {}),
      ...(publicRows.imageModerated ? { imageModerated: publicRows.imageModerated } : {}),
    })
    const slugMap = slugMapFromTranslations(publicRows.translations)
    const seoInput = buildRecipeSeoInputFromRows({
      rows: publicRows,
      locale,
      baseUrl: getBaseUrlFromEnv(),
      slugMap,
      eligible: true,
      activeCozinhas,
      // Defensivo: `null` (fora do pool) ⇒ sem rating ⇒ sem aggregateRating. count 0 idem (a borda gateia).
      ...(reviewData
        ? { rating: { average: reviewData.average, count: reviewData.count } }
        : {}),
      cozinhaVocab,
    })
    // ADR-0060: sem foto visível ⇒ `null` ⇒ a página não emite o JSON-LD Recipe.
    const recipeLd = buildRecipeJsonLd(seoInput)
    const jsonLd = recipeLd ? serializeJsonLd(recipeLd) : undefined
    const reviews = serializeReviews(reviewData)
    return (
      <DetailChrome
        view={view}
        locale={locale}
        localePaths={recipeLocalePaths(view.id, slugMap)}
        reviewImage={false}
        jsonLd={jsonLd}
        catalogDisclosure={catalogDisclosure}
        reviews={reviews}
        similar={similar}
        cozinhaVocab={cozinhaVocab}
      />
    )
  }

  // ── DONO/privado: caminho DINÂMICO (cookie). Chega aqui quando:
  //    (a) o `[id]` é um SLUG cuja leitura pública deu null (privada/playful/removida/inexistente), OU
  //    (b) o `[id]` é um UUID legado que NÃO 308-ou acima (= não é leitura pública: sem slug público).
  //    Reusa o loader do /api/recipes/[id] (`loadRecipeDetailView`), que reimpõe ownership e devolve
  //    `null` (404 leak-safe) a quem não é dono — preserva o fluxo leitura+edição do dono. NUNCA
  //    redireciona nem revela slug aqui.
  const sp = await searchParams
  // `headers()` (lido em `loadOwnerViewCached`, para resolver a sessão do dono) marca ESTE branch como
  // DINÂMICO (correto — leitura do dono), sem afetar o branch público acima (que retornou sem
  // tocar `headers()`/`cookies()`, ficando estaticamente renderizável/cacheável).
  // Resolve o UUID interno (chave do loader): se o `[id]` JÁ é um UUID legado, usa-o direto;
  // se é um SLUG (link interno do dono), é o `id` da linha que o slug achou lá em cima — INCLUSIVE
  // privada do dono, porque só o veredito público reprovou. SÓ o id segue: o loader reimpõe a posse.
  // Sem casamento, ou sem acesso ⇒ o slug pode ser do OUTRO idioma; senão, 404 leak-safe.
  const ownerUuid = route.kind === 'redirect-uuid' ? route.uuid : (bySlug?.row.id ?? null)

  const contentLocale = resolveContentLocale({ pageLocale: locale, original: sp.original })
  // Os headers da request levam o cookie de sessão: sem eles o loader vê leitor anônimo e o dono
  // nunca lê a própria privada. A view é JSON-pura (sem `Date`), então passá-la direto aos client
  // components equivale ao `res.json()` do antigo self-fetch.
  const view = ownerUuid == null ? null : await loadOwnerViewCached(ownerUuid, contentLocale, locale)
  if (view == null) {
    // Um slug que não existe neste idioma e um slug privado de outra pessoa respondem igual.
    if (route.kind === 'slug') {
      const sibling = await siblingRecipePath(getDb(), {
        slug: route.slug,
        locale,
        headers: await headers(),
      })
      // Temporário (307): o slug pode vir a ser de outra receita neste idioma.
      if (sibling != null) redirect(sibling)
    }
    notFound()
  }
  // As leituras abaixo são independentes entre si (só pedem o id e o `view.origin`): em paralelo.
  //  - #237: mesma cortesia editorial no caminho do dono (catálogo + ligado). A view do dono vem do
  //    loader do /api/recipes/[id] (sem a config), então resolvemos o aviso aqui também. Este branch
  //    já é dinâmico (cookie); a leitura extra da config não muda isso. Aditivo, não toca selos.
  //  - Avaliações (#363) no caminho do dono: para uma privada, `loadRecipeReviews` devolve `null`
  //    (fora do pool) ⇒ seção some; para a própria pública/catálogo, traz o agregado. Sinal
  //    INDEPENDENTE de pool (não passa por resolveRecipeView), reusado pelo gate de engajamento.
  //  - #454: mesmo trilho no caminho do dono — não-personalizado (sem viewerId), a mesma vitrine
  //    pública que qualquer um veria; a leitura extra não muda a natureza dinâmica deste branch.
  const [catalogDisclosure, reviewData, similar, cozinhaVocab, slugMap] = await Promise.all([
    resolveCatalogDisclosure(view.origin),
    loadRecipeReviews(getDb(), { id: view.id }),
    loadSimilarForDetail(view.id, locale),
    loadCozinhaVocab(locale),
    loadRecipeSlugMap(getDb(), view.id),
  ])
  const reviews = serializeReviews(reviewData)
  return (
    <DetailChrome
      view={view}
      locale={locale}
      localePaths={recipeLocalePaths(view.id, slugMap)}
      reviewImage={sp.reviewImage === '1'}
      catalogDisclosure={catalogDisclosure}
      reviews={reviews}
      similar={similar}
      cozinhaVocab={cozinhaVocab}
    />
  )
}

/**
 * #317 (ADR-0025): vocabulário de cozinha no escopo `display` (active + deprecated), localizado — uma
 * cozinha já GRAVADA que depois foi depreciada ainda renderiza o rótulo no acervo (só não é mais
 * oferecida em criações novas). Lido junto das outras leituras da página, não em série depois delas.
 */
async function loadCozinhaVocab(locale: Locale) {
  return localizeCozinhaVocab(await loadVocabulary(getDb(), 'cozinha', 'display'), locale)
}

/** Reviews prontos p/ RSC → client (Dates viram ISO). `null` = fora do pool ⇒ seção oculta. */
type SerializedReviews = {
  average: number | null
  count: number
  reviews: ReviewViewSerialized[]
} | null

function serializeReviews(r: Awaited<ReturnType<typeof loadRecipeReviews>>): SerializedReviews {
  if (r == null) return null
  return {
    average: r.average,
    count: r.count,
    reviews: r.reviews.map((x) => ({ ...x, createdAt: x.createdAt.toISOString() })),
  }
}

/**
 * #237: resolve o TEXTO do aviso de catálogo AI-assistido para uma `origin` — `undefined` salvo quando
 * a receita é de CATÁLOGO E o aviso está LIGADO na config admin (`shouldShowCatalogDisclosure`). Lê a
 * config do singleton `app_config` (DB direto, SEM cookie). Single-source da decisão (domínio) + texto
 * (config). CORTESIA editorial: o retorno governa SÓ a frase opcional — nunca os selos obrigatórios.
 */
async function resolveCatalogDisclosure(origin: string): Promise<string | undefined> {
  const config = await loadCatalogDisclosureConfig(getDb())
  return shouldShowCatalogDisclosure({ origin, enabled: config.enabled }) ? config.text : undefined
}

/**
 * #454: trilho "Receitas semelhantes" — carrega os vizinhos por cosseno (já gateados pelo pool em
 * `loadSimilarRecipes`) e projeta pro shape de exibição (`projectResult`, o MESMO pipeline da
 * Busca/feed). SEM `viewerId`: é uma vitrine PÚBLICA não-personalizada, idêntica nos dois caminhos
 * do detalhe (não expõe "Sua receita" nem prioriza a própria — mesma leitura pra qualquer um).
 * `projectResult` devolve `null` quando a linha não tem tradução no locale/original (defensivo,
 * não deveria ocorrer aqui pois o loader só devolve receitas com embedding+display já resolvidos);
 * o `filter` descarta esses casos de borda sem quebrar a página.
 */
async function loadSimilarForDetail(recipeId: string, locale: string): Promise<SearchResult[]> {
  const hits = await loadSimilarRecipes(getDb(), { recipeId, locale })
  return hits
    .map((hit) => projectResult(hit, locale))
    .filter((r): r is SearchResult => r !== null)
}

/**
 * Chrome compartilhada do detalhe — a MESMA tela só-leitura para o caminho público e o do dono. Os
 * controles de gestão (status/imagem) já são gateados por `view.canManage` (presente SÓ pro dono,
 * AUSENTE no caminho público): o HTML público sai sem eles (o dono
 * os recebe no client, via `RecipeOwnershipProvider`). `RecipeEngagementControls`
 * gateia por `reviews != null` (sinal de pool) OU `view.canManage` (dono monta pra Salvar a própria,
 * inclusive privada); `RecipeDetailActions` (client) resolve a afordância dono/não-dono/visitante
 * pela sessão do cliente.
 */
function DetailChrome({
  view,
  locale,
  localePaths,
  reviewImage,
  jsonLd,
  catalogDisclosure,
  reviews,
  similar,
  cozinhaVocab,
}: {
  view: RecipeView
  locale: Locale
  /** O caminho desta receita em cada idioma, para o seletor e o "Voltar". */
  localePaths: LocalePaths
  reviewImage: boolean
  /**
   * JSON-LD `schema.org/Recipe` JÁ serializado (#234) — presente SÓ no caminho PÚBLICO/indexável
   * (ausente no caminho do dono/dinâmico: receita privada não vai pro grafo). Renderizado como
   * `<script type="application/ld+json">` no corpo (forma idiomática do Next 16 — entrega o JSON-LD
   * no HTML pro crawler). String segura (o `<` já foi escapado em `serializeJsonLd`).
   */
  jsonLd?: string
  /** #237: texto do aviso de catálogo AI-assistido — presente só quando deve mostrar (catálogo + ligado). */
  catalogDisclosure?: string
  /** #363: agregado + lista de Avaliações (serializado). `null`/ausente ⇒ fora do pool ⇒ seção oculta. */
  reviews?: SerializedReviews
  /** #454: vizinhos por cosseno JÁ gateados pelo pool + projetados. `[]` ⇒ o trilho se omite. */
  similar: SearchResult[]
  /** #317: vocabulário de cozinha (`display`) já localizado, de `loadCozinhaVocab`. */
  cozinhaVocab: Awaited<ReturnType<typeof loadCozinhaVocab>>
}) {
  const messages = MESSAGES[locale]
  // #317 (ADR-0025): rótulo de cozinha resolvido no boundary pelo leitor data-driven. null ⇒ a linha some.
  // #319 (ADR-0025 Decisão 5): `unknownAsAbsent` — um termo `suggested` (fora do escopo `display`)
  // renderiza AUSENTE pra TODO mundo nesta página pública (contenção). A `deprecated` segue visível
  // (está em `display`, resolve p/ rótulo). NÃO vaza o slug cru de uma cozinha pendente a terceiros.
  const cozinhaLabel = resolveCozinhaLabel(cozinhaVocab, view.facets.cozinha, {
    unknownAsAbsent: true,
  })
  // `Activity` sempre visível, só como fronteira de hidratação: se a hidratação desta árvore divergir do
  // HTML, o React refaz só ela no client, e não o documento inteiro (o que recriaria o `<html>` com o tema
  // padrão). Não é um `<Suspense>`: o React manda o conteúdo de um Suspense grande (> ~12 KB) escondido
  // no fim do HTML e o revela por script, então o rodapé era pintado antes da receita (CLS 0,16) e a foto
  // esperava a revelação. O `Activity` sai no lugar, com o status já decidido pela página.
  // Nada aqui dentro pode chamar `useSearchParams()` sem um Suspense próprio.
  return (
    <Activity>
    <RecipeOwnershipProvider key={`${view.id}:${locale}`} view={view} locale={locale}>
    <Container
      as="main"
      size="reading"
      className="flex flex-col gap-8 py-8 sm:py-12"
      // O slug muda com o idioma: o seletor e o "Voltar" leem daqui.
      {...{ [LOCALE_PATHS_ATTR]: JSON.stringify(localePaths) }}
    >
      {/* JSON-LD Recipe (#234): só no caminho público. `dangerouslySetInnerHTML` é a forma idiomática
          de embutir JSON-LD; a string já vem com `<`→`<` (anti-XSS de `</script>`). */}
      {jsonLd != null && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      )}
      {/* #453: `PortionScaleProvider` ANCESTRAL comum ao botão compartilhar E ao escalador de
          porções (dentro de `RecipeDetailView`) — os dois precisam do MESMO fator corrente pro
          texto compartilhado refletir a porção AJUSTADA na tela, não a original (achado de
          code-review: sem isto, "escalei pra 8 porções, compartilho com o grupo" mandaria as
          quantidades de 4 porções). `key={view.id}` REMONTA por receita (mesmo motivo do #452:
          numa nav detalhe→detalhe in-place o fator não deve vazar da receita anterior). Envolve
          `RecipeDetailView`, que segue Server Component — só o Provider em si é client; a árvore
          de leitura passada como `children` continua renderizando no servidor (padrão idiomático
          do Next: Server Component como filho de Client Component). */}
      <PortionScaleProvider key={view.id} originalPorcoes={view.porcoes ?? 1}>
        {/* Topo: "Voltar" (muted; volta à tela de origem, "/" para quem chegou de fora) à ESQUERDA e, à
            DIREITA, o "Editar" do dono, o botão compartilhar (#453) e o bookmark de SALVAR, acima da foto.
            `justify-between` dá ao link a largura do conteúdo. `h-9` no link o alinha com os ícones.
            Compartilhar (#453) monta SEMPRE — funciona pro Visitante anônimo também
            (CONTEXT.md:168), NUNCA gateado por pool/sessão (ao contrário do bookmark). O bookmark
            (#62/#362) monta quando a Receita está no POOL (`reviews != null` — o MESMO sinal de
            pool INDEPENDENTE que a seção de Avaliações usa) OU quando o DONO gerencia a própria
            (`canManage`) — inclusive a PRIVADA, que fica FORA do pool (`reviews == null`) mas
            PRECISA do Salvar (AC6). No caminho público `viewerSaved` chega ausente (anônimo,
            resolvido no cliente). */}
        <div className="flex items-start justify-between gap-4">
          <BackLink label={messages.detalhe.voltar} className="h-9" />
          <div className="flex items-start gap-1">
            <RecipeOwnerEditButton />
            <RecipeShareButton view={view} />
            {(reviews != null || view.canManage) && (
              <>
                {/* ADR-0035: planejar no Cardápio — mesmo gate do carrinho (pool OU dono). */}
                <RecipeMealPlanButton
                  key={`${view.id}-cardapio`}
                  recipeId={view.id}
                  porcoesReceita={view.porcoes}
                />
                <RecipeShoppingListButton
                  key={`${view.id}-lista`}
                  recipeId={view.id}
                  porcoesReceita={view.porcoes}
                />
                <RecipeEngagementControls
                  key={view.id}
                  recipeId={view.id}
                  initialViewerSaved={view.viewerSaved}
                />
              </>
            )}
          </div>
        </div>
        {/* A leitura da sessão falhou: as ações acima e as do fim da página somem, e este é o aviso único. */}
        <AccountCheckNotice />
        <RecipeDetailView
          view={view}
          m={messages}
          locale={locale}
          cozinhaLabel={cozinhaLabel}
          catalogDisclosure={catalogDisclosure}
          stepAnchors
        />
      </PortionScaleProvider>
      {/* Avaliações (#363, ADR-0027): gate no sinal INDEPENDENTE `reviews != null` (loadRecipeReviews
          devolveu o pool). `key={view.id}`: remonta por receita (estado do widget não vaza numa nav
          detalhe→detalhe in-place). */}
      {reviews != null && (
        <RecipeReviewSection
          key={view.id}
          recipeId={view.id}
          initialReviews={reviews.reviews}
          initialAverage={reviews.average}
          initialCount={reviews.count}
          canManage={view.canManage ?? false}
        />
      )}
      {/* Gestão + afordâncias (#195/#130/#222/#61). A posse vem do `RecipeOwnershipProvider` acima: no
          caminho do DONO/dinâmico (`view.canManage`) já vem do servidor; no PÚBLICO/cacheável é resolvida
          NO CLIENTE — o DONO vendo a PRÓPRIA receita pública pela URL canônica vê Editar/status/imagem em
          vez de "Criar minha versão", sem quebrar a cacheabilidade. */}
      <RecipeManagementArea view={view} locale={locale} reviewImage={reviewImage} />
      {/* #454: trilho "Receitas semelhantes" ao FIM do detalhe (server-rendered, cacheável — não
          toca cookie/sessão nem chama IA). Omite-se sozinho (retorna `null`) quando `similar` vem
          vazio (sem embedding próprio / nenhum vizinho elegível). */}
      <RecipeSimilarRail results={similar} locale={locale} m={messages} />
    </Container>
    </RecipeOwnershipProvider>
    </Activity>
  )
}
