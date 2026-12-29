/**
 * Item de UM resultado da Busca/Feed (#56) — LINHA editorial (protótipo RefoStage): kicker de
 * proveniência + título grande à esquerda, thumbnail (foto ou placeholder) à direita. Componente
 * client-safe e PURO (sem hooks de fetch/locale): o pai injeta os rótulos já localizados.
 *
 * - `displayedTitle` vem PRONTO do domínio (original + tradução confiável) — NÃO pós-processar.
 * - O KICKER deriva de `origin` via `classifySection` (NÃO re-deriva a regra), MAS `isOwn`
 *   (#116) tem PRECEDÊNCIA: own ⇒ "Sua receita" em tinta de marca. Proveniência SEMPRE visível
 *   (texto colorido em vez do selo-pílula nas listas, como no protótipo) — catálogo=erva,
 *   comunidade=neutro, minha=páprica. `autoTranslationSignal` entra no kicker (toque leve), e o
 *   `textAiGenerated` (#618) também: o selo do TEXTO mora junto do título, o da IMAGEM sobre a foto.
 * - Thumbnail (#130): foto quando há `imageUrl`; senão um placeholder (ausente ≠ vazio na FOTO,
 *   mas o protótipo mostra sempre a moldura). Selo "✨ gerada por IA" (#132) sobre a foto gerada.
 */
import Link from '@/components/locale-link'
import { Image as ImageIcon } from 'lucide-react'
import { classifySection, type Origin, type SearchSection } from '@/domain/recipe'
import type { RecipeAuthor } from '@/domain/recipe-search-read'
import { recipeDetailPath } from '@/domain/recipe-detail-route'
import { imageSrcSetProps } from '@/domain/image-variants'
import { cn } from '@/lib/utils'
import { RecipeLink } from '@/components/recipe/recipe-link'

/** Rótulos de selo por seção, já localizados. O item escolhe pelo seu próprio
 * `origin` (via `classifySection`) — necessário porque "Talvez você queira" mistura
 * origens (catalog e comunidade no mesmo bloco). */
export type BadgeLabels = Record<SearchSection, string>

export type RecipeResultItemProps = {
  recipeId: string
  /**
   * Locale CORRENTE (#231, ADR-0020) — o segmento `[locale]` do link canônico `/{locale}/recipes/…`.
   * Obrigatório: o pai (server por segmento `[locale]`, ou client via `useLocale()`) sempre o conhece.
   */
  locale: string
  /**
   * Slug do locale corrente (#231) — quando presente, o card linka `/{locale}/recipes/<slug>`
   * (canônico). AUSENTE ⇒ fallback `/{locale}/recipes/<uuid>` (que 308a pro slug). NUNCA link nu.
   */
  slug?: string
  displayedTitle: string
  origin: Origin
  autoTranslationSignal: boolean
  badgeLabels: BadgeLabels
  /** Rótulo da marca de tradução automática, já localizado. */
  autoTranslationLabel: string
  /**
   * #116/own-label: a Receita é do viewer (`isOwn` do DTO). Quando true, o kicker vira
   * "Sua receita" (PRECEDE catálogo/comunidade). Default `false`.
   */
  isOwn?: boolean
  /** Rótulo do selo "Sua receita", já localizado. Lido só quando `isOwn`. */
  ownLabel?: string
  /**
   * Autoria (#129) — `{ name, handle }` PÚBLICOS do dono. Quando presente, renderiza o crédito
   * "por <name>" linkando `/u/<handle>` (link IRMÃO, fora do link do card). AUSENTE p/ Catálogo.
   */
  author?: RecipeAuthor
  /** Template "por {name}" já localizado (`busca.porAutor`). Lido só quando há `author`. */
  byLabel?: string
  /** Imagem da receita (#130) — `blob_url` PÚBLICO da thumbnail. */
  imageUrl?: string
  /**
   * `srcset` dos derivados WebP (achado I, 0077). Com ele, o navegador baixa um derivado (o de ~400 px
   * na lista, o de ~1280 px na grade) em vez do original; ausente ⇒ só o `imageUrl` original, como antes.
   */
  imageSrcSet?: string
  /** Imagem gerada por IA (#132)? Mostra o selo "✨ gerada por IA" sobre a thumbnail. */
  imageAiGenerated?: boolean
  /** Rótulo do selo "gerada por IA", já localizado. Lido só quando `imageAiGenerated`. */
  aiLabel?: string
  /** Versão curta do selo, para a miniatura do layout de lista. Ausente ⇒ o rótulo inteiro. */
  aiShortLabel?: string
  /**
   * Texto gerado por IA (#618, regra do #597)? Entra no kicker como sufixo, NO LUGAR do de tradução
   * automática. Fica longe do selo da imagem: uma receita da IA com foto do dono ainda mostra o sinal.
   */
  textAiGenerated?: boolean
  /** Rótulo "texto gerado por IA", já localizado (`busca.textoSeloIa`). Lido só quando `textAiGenerated`. */
  textAiLabel?: string
  /**
   * #454: `'grid'` empilha o card (thumbnail EM CIMA, texto embaixo, borda FECHADA) — pro trilho
   * "Receitas semelhantes" (grade 2/4 colunas), onde a linha larga `'list'` padrão (thumbnail à
   * direita + `border-t`/`first:border-t-0` pensados pra PILHA vertical) ficaria com uma borda
   * solta no topo de cada card a partir da 2ª coluna (achado de code-review). Default `'list'`
   * preserva byte-a-byte todo uso existente (busca/feed/perfil/"minhas").
   */
  layout?: 'list' | 'grid'
  /**
   * Nível do título do card (default `h3`, sob o `<h2>` da seção). Lista que fica direto sob o `<h1>` da
   * página (Seguindo) passa `h2`, para não pular nível. Só troca a tag.
   */
  titleAs?: 'h2' | 'h3'
}

export function RecipeResultItem({
  recipeId,
  locale,
  slug,
  displayedTitle,
  origin,
  autoTranslationSignal,
  badgeLabels,
  autoTranslationLabel,
  isOwn = false,
  ownLabel,
  author,
  byLabel,
  imageUrl,
  imageSrcSet,
  imageAiGenerated = false,
  aiLabel,
  aiShortLabel,
  textAiGenerated = false,
  textAiLabel,
  layout = 'list',
  titleAs: Title = 'h3',
}: RecipeResultItemProps) {
  const section = classifySection(origin)
  // Kicker de proveniência: own ⇒ "Sua receita" (páprica); senão o selo da seção
  // (catálogo=erva, comunidade=neutro). Tradução automática OU texto da IA (#618) entra como sufixo:
  // no texto da IA o original fica `automatica_nao_revisada`, que é texto da IA e não tradução (ADR-0002),
  // então o rótulo da IA SUBSTITUI o de tradução em vez de somar mais um pedaço ao kicker.
  const kickerLabel = isOwn ? (ownLabel ?? '') : badgeLabels[section]
  const kickerColor = isOwn
    ? 'text-brand-ink'
    : section === 'catalogo'
      ? 'text-accent-strong'
      : 'text-muted'
  const suffix = textAiGenerated ? textAiLabel : autoTranslationSignal ? autoTranslationLabel : undefined
  const kicker = [kickerLabel, suffix]
    .filter((part): part is string => part != null && part.length > 0)
    .join(' · ')
  // #129/Autoria: "por <name>". {name} interpolado por replace (folhas i18n são string).
  const byline =
    author !== undefined && byLabel !== undefined ? byLabel.replace('{name}', author.name) : null
  // #231 (ADR-0020): link canônico `/{locale}/recipes/<slug>` no locale corrente; sem slug naquele
  // locale, cai no fallback `/{locale}/recipes/<uuid>` (que 308a pro slug) — NUNCA link nu sem locale.
  const detailHref = recipeDetailPath(locale, slug ?? recipeId)

  const thumbnail = (
    <div className={cn('relative flex-none', layout === 'grid' ? 'w-full' : 'w-32 sm:w-36')}>
      {imageUrl != null ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          // Achado I (0077): `srcSet`/`sizes` dos derivados WebP para o slot do layout (lista: thumb ou detail, pelo
          // `sizes`; grade: o thumb, ver `IMAGE_SLOTS`). Sem derivados ⇒ só o `src` original.
          {...imageSrcSetProps(imageSrcSet, layout === 'grid' ? 'resultGrid' : 'resultList')}
          src={imageUrl}
          // Vazio: o título vem logo ao lado; repetido no alt, o leitor o diria duas vezes.
          alt=""
          referrerPolicy="no-referrer"
          // #462: feed infinito (Descoberta/Busca/Seguindo) — thumb abaixo da dobra só baixa ao chegar
          // perto da viewport (economia de banda; espelha review-section/moderation-queue).
          loading="lazy"
          className="aspect-[3/2] w-full rounded-lg border border-border object-cover"
        />
      ) : (
        <div className="flex aspect-[3/2] w-full items-center justify-center rounded-lg border border-border bg-brand/[0.07] text-brand/40">
          <ImageIcon className="size-5" strokeWidth={1.5} aria-hidden />
        </div>
      )}
      {/* Selo "gerada por IA": pílula BRANCA com sombra leve e tinta escura (protótipo Direção C). */}
      {imageAiGenerated && aiLabel && (
        <span
          title={aiLabel}
          className="absolute left-2 top-2 rounded-full bg-bg px-2 py-0.5 text-[0.65rem] font-medium text-fg shadow-sm"
        >
          {layout === 'list' && aiShortLabel ? (
            // Miniatura pequena: o selo curto à vista; o rótulo inteiro para o leitor de tela.
            <>
              <span aria-hidden>{aiShortLabel}</span>
              <span className="sr-only">{aiLabel}</span>
            </>
          ) : (
            aiLabel
          )}
        </span>
      )}
    </div>
  )

  const textBlock = (
    <div className="min-w-0 flex-1">
      {/* O título é o link primário pro detalhe; foco visível herda do :focus-visible global. */}
      <RecipeLink href={detailHref} className="group block rounded-sm">
        {kicker.length > 0 && (
          <div className={cn('mb-1 text-xs font-semibold tracking-wide', kickerColor)}>
            {kicker}
          </div>
        )}
        <Title
          className={cn(
            'font-display font-semibold leading-tight text-fg transition-colors group-hover:text-brand-ink',
            layout === 'grid' ? 'text-base' : 'text-xl sm:text-2xl',
          )}
        >
          {displayedTitle}
        </Title>
      </RecipeLink>
      {/* Autoria (#129): link IRMÃO ao perfil público /u/<handle>. */}
      {byline !== null && author !== undefined && (
        <p className="mt-1 text-sm text-muted">
          <Link href={`/u/${author.handle}`} className="inline-block leading-6 hover:text-fg hover:underline">
            {byline}
          </Link>
        </p>
      )}
    </div>
  )

  // `'grid'` (#454, trilho "Receitas semelhantes"): card FECHADO empilhado (thumbnail em cima,
  // texto embaixo) — o layout `'list'` (linha larga + `border-t`/`first:border-t-0`, pensado pra
  // PILHA vertical de feed/busca) deixaria uma borda solta no topo de cada card a partir da 2ª
  // coluna de um grid (achado de code-review). `'list'` (default) preserva byte-a-byte o markup
  // de sempre — nenhum dos ~8 outros call sites (busca/feed/perfil/"minhas") muda.
  if (layout === 'grid') {
    return (
      <li className="rounded-lg border border-border p-3">
        <div className="flex flex-col gap-3">
          {thumbnail}
          {textBlock}
        </div>
      </li>
    )
  }

  return (
    <li className="flex items-center gap-4 border-t border-border py-4 first:border-t-0">
      {textBlock}
      {/* #5 (Direção C): thumbnail PAISAGEM à direita (foto ou placeholder), com o selo de IA sobreposto.
          Aspecto 3:2 + um pouco mais larga (152px no mock) p/ a linha editorial respirar. */}
      {thumbnail}
    </li>
  )
}
