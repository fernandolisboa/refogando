/**
 * Detalhe da Receita (#57) — componente PURO da leitura localizada. SEM hooks de
 * fetch/locale: recebe `view: RecipeView` (a rota JÁ resolveu nome/corpo/avisos/stale no
 * locale pedido — ADR-0010, a UI não reimplementa domínio) + `m: Messages` (rótulos já
 * localizados). É o nó testável isolado no jsdom.
 *
 * "Tela limpa" (#316): cada bloco de sinalização (stale/avisos) e cada faceta nula
 * (porções/dificuldade ausentes, restrições/tags vazias) é OMITIDO via `&&`/`!= null` —
 * nada de chrome vazio. `avisos`/`staleNotice`/`facets.restricoes` chegam AUSENTES quando
 * vazios direto da rota.
 *
 * A11y: um único `<h1>` (título); sub-seções com `<h2>`. Selo de proveniência REUSA
 * `ProvenanceBadge` (#56) — `classifySection(origin)` decide a regra visual; os rótulos
 * vêm de `busca.seloCatalogo/seloComunidade` (mesmo conceito, não duplicar em `detalhe`). Ao lado dele, o
 * selo "texto gerado por IA" (#597, `view.textAiGenerated`, rótulo `busca.textoSeloIa`).
 * Cores: só tokens já AA-verificados na #54.
 *
 * Ordem ESTILO INSTAGRAM (#161, topo→baixo): FOTO em destaque → título (+selo discreto
 * "tradução automática" guiado SÓ pela proveniência, via `view.autoTranslationSignal`) com a linha de
 * tempo/porções/dificuldade → descrição → ingredientes → passos → notas → (cozinha/categoria, restrições,
 * tags) → crédito "por <name>" MENOR ao FINAL. A foto e a legenda ficam em foco; o crédito fecha a leitura.
 */
import type { ReactNode } from 'react'
import Link from '@/components/locale-link'
import { classifySection, type SearchSection } from '@/domain/recipe'
import type { RecipeView } from '@/domain/recipe-read'
import { isRestricao } from '@/domain/vocabulary'
import { formatDuracao } from '@/domain/tempo'
import { formatIngredientLine } from '@/domain/ingredient-line'
import type { Messages } from '@/i18n/messages'
import { Badge } from '@/components/ui/badge'
import { ProvenanceBadge } from './provenance-badge'
import { RestrictionWarning } from './restriction-warning'
import { StaleNoticeBanner } from './stale-notice-banner'
import { RecipePortionScaler } from './recipe-portion-scaler'
import { RecipeCookMode } from './recipe-cook-mode'
import { PortionYield } from './recipe-portion-scale-context'
import { imageSrcSetProps, thumbFromSrcSet } from '@/domain/image-variants'
import { recipeStepAnchorId } from '@/domain/recipe-seo'
import { resolveCategoriaLabel } from '@/domain/categoria-label'

/**
 * Classe-base dos chips de faceta (restrições/tags) — espelha o padrão `BASE` de
 * `provenance-badge.tsx`. SEM `rounded-*`: a forma varia por tipo (restrição
 * `rounded-full` vs tag `rounded-sm`) para distinguir os dois conceitos sem cor nova.
 */
const CHIP_BASE =
  'inline-flex items-center border border-border bg-surface px-2 py-0.5 text-xs font-medium text-muted'

/** Um par rótulo/valor da linha compacta sob o título. */
function KeyFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-1.5">
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium text-fg">{children}</dd>
    </div>
  )
}

/**
 * Nome de exibição da FONTE (#169, ADR-0019): o `source.name` (publisher legível) quando há; senão
 * o HOST da URL sem o prefixo `www.` (ex. `panelinha.com.br`). Defensivo: URL inválida (não deveria
 * — a rota só importa http(s)) cai na própria string crua, nunca quebra a tela.
 */
function sourceDisplayName(source: { url: string; name?: string }): string {
  if (source.name != null && source.name !== '') return source.name
  try {
    return new URL(source.url).hostname.replace(/^www\./, '')
  } catch {
    return source.url
  }
}

export function RecipeDetailView({
  view,
  m,
  locale,
  cozinhaLabel = null,
  catalogDisclosure,
  nameHeadingLevel = 'h1',
  stepAnchors = false,
}: {
  view: RecipeView
  m: Messages
  /**
   * Locale corrente da chrome — usado SÓ para formatar número/fração da medida na linha do
   * ingrediente (`formatIngredientLine`): vírgula pt / ponto en, glifos de fração. Os rótulos de
   * texto já chegam resolvidos em `m`; este é o eixo numérico (ADR-0012 Adendo 2). Todos os 4
   * callers têm o locale em escopo (página/preview).
   */
  locale: string
  /**
   * #317 (ADR-0025): rótulo de cozinha JÁ resolvido pelo leitor data-driven (não mais por
   * `m.cozinhaLabel`, que saiu do i18n). A página/preview resolve {slug→rótulo} no boundary
   * (a página com escopo `display` p/ ainda renderizar uma cozinha depreciada; os previews de
   * geração com o escopo `active` do contexto — receita recém-criada é necessariamente ativa)
   * e passa o texto AQUI. `null` ⇒ faceta ausente (a linha some, "ausente ≠ vazio").
   */
  cozinhaLabel?: string | null
  /**
   * #237 (aviso de catálogo AI-assistido, SEO #187): TEXTO já resolvido do aviso editorial — presente
   * SÓ quando a página decidiu mostrá-lo (`shouldShowCatalogDisclosure`: receita de CATÁLOGO E config
   * LIGADA). AUSENTE em qualquer outro caso ("ausente ≠ vazio"). O componente é PURO: ele NÃO re-decide
   * a regra (a decisão vive no domínio + página) — só renderiza a frase quando a recebe.
   *
   * INEGOCIÁVEL: é uma CORTESIA editorial ADITIVA. NÃO substitui nem oculta os selos OBRIGATÓRIOS de
   * proveniência — o `ProvenanceBadge` (selo de origem) e o selo "✨ gerada por IA" (`imageAiGenerated`)
   * são renderizados em caminhos SEPARADOS abaixo, independentes deste prop (ligado OU desligado).
   */
  catalogDisclosure?: string
  /**
   * #423: nível do heading do NOME da Receita. Default `h1` (invariante 1-h1 dos callers single). A
   * REGIÃO DE ESCOLHA "gerar 2" mostra DUAS RecipeDetailView lado a lado ⇒ passa `h2` (o `<h1>` do
   * documento é o título da região), evitando dois `<h1>`. Só troca a TAG; o estilo do nome é o mesmo.
   */
  nameHeadingLevel?: 'h1' | 'h2'
  /**
   * ADR-0060: dá a cada passo o `id` `passo-N` (`recipeStepAnchorId`), alvo do `HowToStep.url` do JSON-LD.
   * SÓ a página de detalhe liga (um único `RecipeDetailView` no documento); a região "gerar 2" mostra
   * duas vistas lado a lado e repetiria os ids.
   */
  stepAnchors?: boolean
}) {
  const NameHeading = nameHeadingLevel
  // #169/ADR-0019: a IMPORTADA da web ganha um selo de proveniência PRÓPRIO ("Importada da web"),
  // distinto de Catálogo/Comunidade — não é conteúdo do pool, é cópia privada creditada à fonte. A
  // variante visual reusa `comunidade` (neutra) na primitiva (sem cor nova); só o RÓTULO muda.
  const section: SearchSection = classifySection(view.origin)
  const isImported = view.origin === 'web_imported'
  const badgeLabel = isImported
    ? m.busca.seloImportada
    : section === 'catalogo'
      ? m.busca.seloCatalogo
      : m.busca.seloComunidade

  // Categoria é `string | null` (tipo largo) mas a coluna é enum PG — estreita com o
  // type-guard (sem `as`); `?? valor` é defensivo p/ valor fora do enum. A cozinha (#317)
  // NÃO é resolvida aqui: chega já localizada via prop `cozinhaLabel` (leitor data-driven).
  const categoria = view.facets.categoria
  const categoriaLabel = resolveCategoriaLabel(m, categoria)

  // Ingredientes vêm ordenados por `ordem`; mantemos robusto com um sort estável (cópia).
  // Já formata cada linha e DESCARTA itens vazios (qtd/unidade/rawText todos nulos →
  // linha vazia, que renderizaria um marcador de lista solto). Mantém `ordem` p/ a key.
  const ingredientLines = [...view.ingredients]
    .sort((a, b) => a.ordem - b.ordem)
    .map((item) => ({ ordem: item.ordem, text: formatIngredientLine(item, m, locale) }))
    .filter((line) => line.text !== '')

  // Recortes do catálogo para os filhos CLIENT (escalador e Modo cozinha). Quando este componente roda
  // no servidor (detalhe da receita), cada prop de um client component vai serializada no payload RSC: o
  // `m` inteiro (~100 KB de JSON) ia junto em toda página de receita só para os ~15 rótulos usados.
  const scalerMessages = {
    detalhe: m.detalhe,
    unidadeLabel: m.unidadeLabel,
    unidadeLabelPlural: m.unidadeLabelPlural,
    unidadeConector: m.unidadeConector,
  }
  const cookModeMessages = { detalhe: m.detalhe }

  // O que se quer saber antes de cozinhar vai sob o título; cozinha e categoria ficam ao fim.
  const hasKeyFacts =
    view.porcoes != null || view.dificuldade != null || view.tempoTotalMin != null
  const hasTaxonomy = cozinhaLabel != null || categoriaLabel != null

  // Prévia da capa (só com derivados): o thumb de ~30 KB aparece como fundo da própria <img> enquanto a
  // foto de 1280 px (~180 KB) baixa. Vai com um `<link rel="preload">` (o React o leva para o `<head>`):
  // um fundo CSS só seria descoberto depois do CSS. O `preload()` do `react-dom` não serve aqui: chamado
  // num Server Component ele só chega ao navegador no payload RSC, depois do JavaScript.
  const heroPreview = view.imageUrl != null ? thumbFromSrcSet(view.imageSrcSet) : undefined
  const restricoes = view.facets.restricoes
  const tags = view.facets.tags

  return (
    <article className="flex flex-col gap-8">
      {/* Foto do prato (#130): hero PÚBLICO quando a rota anexa `imageUrl` (Receita com imagem).
          AUSENTE ⇒ estado limpo (sem moldura). <img> simples (convenção); alt = nome da Receita.
          #132: selo "✨ gerada por IA" sobreposto quando a imagem é ai_generated (honestidade). */}
      {view.imageUrl != null && (
        <div className="relative">
          {heroPreview != null && (
            <link
              rel="preload"
              as="image"
              href={heroPreview}
              fetchPriority="high"
              referrerPolicy="no-referrer"
            />
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            // Achado I (0077): `srcset` com os derivados WebP (a capa baixa o de ~1280 px, não o PNG
            // original); sem derivados ⇒ só o `src` original. Mesmo layout/recorte (é o CSS que manda).
            {...imageSrcSetProps(view.imageSrcSet, 'detailHero')}
            src={view.imageUrl}
            alt={view.name}
            referrerPolicy="no-referrer"
            fetchPriority="high"
            style={
              heroPreview != null
                ? { backgroundImage: `url("${heroPreview.replace(/"/g, '%22')}")` }
                : undefined
            }
            className="aspect-video w-full rounded-lg border border-border bg-cover bg-center object-cover"
          />
          {view.imageAiGenerated && (
            <span className="absolute left-2 top-2 rounded-full border border-border bg-surface/90 px-2 py-0.5 text-xs font-medium text-muted">
              {m.busca.imagemSeloIa}
            </span>
          )}
        </div>
      )}
      {/* Cabeçalho estilo Instagram (#161): selo de proveniência (+ o de texto de IA, #597) + título (já vem PRONTO da rota)
          + selo discreto "tradução automática" quando a leitura repousa numa tradução automática
          NÃO-revisada (`autoTranslationSignal`, derivado da proveniência no read model — a UI NÃO
          re-deriva a regra). Autoria NÃO mora mais aqui: o crédito "por <name>" foi p/ o FINAL. */}
      <header className="flex flex-col gap-3">
        {/* Selo "texto gerado por IA" (#597) ao lado do de proveniência, na mesma primitiva `<Badge>` (pele
            neutra). Guiado SÓ pelo read model (`textAiGenerated`); a UI não re-deriva a regra. */}
        <div className="flex flex-wrap items-center gap-2">
          <ProvenanceBadge variant={section} label={badgeLabel} />
          {view.textAiGenerated && <Badge>{m.busca.textoSeloIa}</Badge>}
        </div>
        <div className="flex flex-col gap-1.5">
          <NameHeading className="font-display text-4xl font-semibold tracking-tight text-fg">
            {view.name}
          </NameHeading>
          {/* Selo "tradução automática" (#161): toque LEVE (text-xs muted), guiado SÓ pela
              proveniência (`autoTranslationSignal`). Reusa o rótulo i18n já existente
              (busca.traducaoAutomatica) — mesmo conceito do kicker da Busca/Feed, não duplicar. Com o
              texto da IA (#618) ele some, como no kicker: ali `automatica_nao_revisada` no original é texto da
              IA, não tradução, e o selo "texto gerado por IA" acima já diz isso. */}
          {view.autoTranslationSignal && !view.textAiGenerated && (
            <span className="text-xs font-medium text-muted">{m.busca.traducaoAutomatica}</span>
          )}
        </div>
        {/* Tempo, porções e dificuldade numa linha compacta: cada par é omitido quando nulo. */}
        {hasKeyFacts && (
          <dl className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {/* Tempo de preparo (#261, ADR-0023): total quando presente; ativo adicional quando presente.
                ativo-sozinho é impossível (CHECK do DB). formatDuracao → "1 h 30 min". */}
            {view.tempoTotalMin != null && (
              <KeyFact label={m.detalhe.tempoTotal}>{formatDuracao(view.tempoTotalMin)}</KeyFact>
            )}
            {view.tempoAtivoMin != null && (
              <KeyFact label={m.detalhe.tempoAtivo}>{formatDuracao(view.tempoAtivoMin)}</KeyFact>
            )}
            {view.porcoes != null && (
              <KeyFact label={m.detalhe.porcoes}>
                <PortionYield original={view.porcoes} />
              </KeyFact>
            )}
            {/* Faixa canônica 1–5 (vocabulary.ts): denominador fixo `/5` desambigua o inteiro cru. */}
            {view.dificuldade != null && (
              <KeyFact label={m.detalhe.dificuldade}>{view.dificuldade}/5</KeyFact>
            )}
          </dl>
        )}
      </header>

      {/* #237 (aviso de catálogo AI-assistido, SEO #187): CORTESIA editorial OPCIONAL — frase discreta
          (text-sm muted, sem cor nova) exibida SÓ quando a página a anexa (catálogo + config ligada). É
          ADITIVA: o selo de proveniência (header acima) e o selo "gerada por IA" (sobre a foto) seguem
          intactos — este bloco NUNCA os substitui. `<aside>` rotulado p/ AT (contexto, não conteúdo da
          receita); fora da árvore de headings de leitura. AUSENTE quando a página não passa o texto. */}
      {catalogDisclosure != null && (
        <aside
          aria-label={m.detalhe.catalogoAvisoRotulo}
          className="max-w-[68ch] text-sm text-muted"
        >
          {catalogDisclosure}
        </aside>
      )}

      {/* Nota de tradução obsoleta — só quando a rota a anexa (stale e ≠ origem). */}
      {view.staleNotice && (
        <StaleNoticeBanner notice={view.staleNotice} recipeId={view.id} />
      )}

      {/* Avisos de contradição de restrição — só quando há ≥ 1 (âmbar; toque leve). */}
      {view.avisos && view.avisos.length > 0 && (
        <div className="flex flex-col gap-3">
          {view.avisos.map((aviso, i) => (
            <RestrictionWarning key={i} aviso={aviso} title={m.detalhe.avisoTitulo} />
          ))}
        </div>
      )}

      {/* Descrição — logo após o título (estilo Instagram: legenda em foco). Só quando presente.
          Medida limitada (~68ch) p/ leitura confortável. */}
      {view.body.descricao && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-xl font-semibold text-fg">{m.detalhe.descricao}</h2>
          <p className="max-w-[68ch] text-pretty text-fg">{view.body.descricao}</p>
        </section>
      )}

      {/* Ingredientes — só quando há ≥ 1 linha não-vazia. #452: com `porcoes` conhecido, o
          escalador (client) assume a lista (mesmo heading/`<ul role="list">`, só troca o
          fator de escala); sem `porcoes` (faceta ausente) não há base pra escalar — mantém a
          lista estática de sempre. #453: o estado de porções/fator mora no `PortionScaleProvider`
          ancestral (montado em `DetailChrome` com `key={view.id}`, pra o `RecipeShareButton`
          irmão ler o MESMO fator) — `RecipePortionScaler` não tem mais `useState` próprio nem
          precisa de `key` aqui (o remonte-por-receita acontece no Provider ancestral). */}
      {ingredientLines.length > 0 &&
        (view.porcoes != null ? (
          <RecipePortionScaler ingredients={view.ingredients} m={scalerMessages} locale={locale} />
        ) : (
          <section className="flex flex-col gap-3">
            <h2 className="font-display text-xl font-semibold text-fg">{m.detalhe.ingredientes}</h2>
            <ul role="list" className="flex max-w-[68ch] flex-col gap-1.5 text-fg">
              {ingredientLines.map((line) => (
                <li key={line.ordem}>{line.text}</li>
              ))}
            </ul>
          </section>
        ))}

      {/* Modo de preparo — só quando há passos. #455: "Modo cozinha" (visão passo-a-passo em
          tela cheia + wakeLock + timers efêmeros do texto) ao lado do heading. */}
      {view.body.passos && view.body.passos.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold text-fg">{m.detalhe.passos}</h2>
            <RecipeCookMode passos={view.body.passos} m={cookModeMessages} />
          </div>
          <ol className="flex max-w-[68ch] list-decimal flex-col gap-2 pl-5 text-fg">
            {view.body.passos.map((passo, i) => (
              <li
                key={i}
                id={stepAnchors ? recipeStepAnchorId(i) : undefined}
                className="scroll-mt-24 text-pretty pl-1"
              >
                {passo}
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Notas — só quando presente. */}
      {view.body.notas && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-xl font-semibold text-fg">{m.detalhe.notas}</h2>
          <p className="max-w-[68ch] text-pretty text-fg">{view.body.notas}</p>
        </section>
      )}

      {/* Cozinha e categoria → <dl>. Cada par é omitido quando nulo (tela limpa); o <dl> inteiro some sem nenhum.
          #161: cozinha/categoria, restrições e tags ficam DEPOIS do conteúdo de leitura (foco na receita). */}
      {hasTaxonomy && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm sm:grid-cols-[repeat(2,auto_1fr)] sm:gap-x-8">
          {cozinhaLabel != null && (
            <>
              <dt className="font-medium text-muted">{m.detalhe.cozinha}</dt>
              <dd className="text-fg">{cozinhaLabel}</dd>
            </>
          )}
          {categoriaLabel != null && (
            <>
              <dt className="font-medium text-muted">{m.detalhe.categoria}</dt>
              <dd className="text-fg">{categoriaLabel}</dd>
            </>
          )}
        </dl>
      )}

      {/* Restrições declaradas → chips NEUTROS (declarada ≠ aviso âmbar). Grupo rotulado
          por <p> (NÃO <h2>: rótulo de grupo de chips não é seção de leitura — manter a
          árvore de headings só com as 4 seções de conteúdo). Forma `rounded-full` distingue
          restrição (semântica de dieta) da tag livre (`rounded-sm`), sem cor nova. */}
      {restricoes && restricoes.length > 0 && (
        <section aria-labelledby="restricoes-label" className="flex flex-col gap-2">
          <p id="restricoes-label" className="text-sm font-medium text-muted">
            {m.detalhe.restricoes}
          </p>
          <ul role="list" className="flex flex-wrap gap-2">
            {restricoes.map((r) => (
              <li key={r} className={`${CHIP_BASE} rounded-full`}>
                {isRestricao(r) ? m.restricaoLabel[r] : r}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Tags → chips neutros `rounded-sm` (distintos das restrições `rounded-full`). */}
      {tags.length > 0 && (
        <section aria-labelledby="tags-label" className="flex flex-col gap-2">
          <p id="tags-label" className="text-sm font-medium text-muted">
            {m.detalhe.tags}
          </p>
          <ul role="list" className="flex flex-wrap gap-2">
            {tags.map((t) => (
              <li key={t} className={`${CHIP_BASE} rounded-sm`}>
                {t}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Crédito ao FINAL (#161, estilo Instagram), MENOR (text-sm muted), fechando a leitura.
          #169/ADR-0019: a IMPORTADA da web credita a FONTE EXTERNA — "fonte: <site/host>" linkando a
          URL de origem (target=_blank + rel external/nofollow, como os links "da web" da Busca), NUNCA
          "por <Usuário>" (o read-model já suprime `author` quando há `source`). Caso contrário, o
          byline humano "por <name>" linkando o perfil público /u/<handle> (Receita com dono humano —
          Catálogo/sistema não tem). Os dois são mutuamente exclusivos. */}
      {view.source ? (
        <p className="text-sm text-muted">
          <a
            href={view.source.url}
            target="_blank"
            rel="noopener noreferrer nofollow external"
            aria-label={m.detalhe.fonteVerNoSite}
            className="hover:text-fg hover:underline"
          >
            {m.detalhe.fonte.replace('{fonte}', sourceDisplayName(view.source))}
          </a>
        </p>
      ) : (
        view.author && (
          <p className="text-sm text-muted">
            <Link
              href={`/u/${view.author.handle}`}
              className="hover:text-fg hover:underline"
            >
              {m.busca.porAutor.replace('{name}', view.author.name)}
            </Link>
          </p>
        )
      )}
      {/* #610 (ADR-0052): crédito da Receita derivada, logo abaixo do byline e no mesmo tom. "Baseada na receita
          <título> de @handle" (título → a base, @ → o perfil) ou "… do catálogo". O read-model só o traz quando a
          base é pública e o dono dela quer o crédito; o controle "Retirar meu nome" fica com o dono da base, na área
          de gestão (a sessão é lida no cliente, e esta árvore é a pública/cacheável). */}
      {view.basedOn && (
        <p className="text-sm text-muted">
          {m.creditoCopias.baseadaEm}{' '}
          <Link href={view.basedOn.href} className="font-medium text-fg hover:underline">
            {view.basedOn.titulo}
          </Link>{' '}
          {view.basedOn.author ? (
            <>
              {m.creditoCopias.de}{' '}
              <Link href={`/u/${view.basedOn.author.handle}`} className="hover:text-fg hover:underline">
                @{view.basedOn.author.handle}
              </Link>
            </>
          ) : (
            m.creditoCopias.doCatalogo
          )}
        </p>
      )}
    </article>
  )
}
