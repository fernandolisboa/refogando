/**
 * Núcleo PURO de roteamento por locale-no-caminho (issue #228, ADR-0020). Sem `next/*`,
 * sem DB: só a decisão "dado um pathname + headers, qual redirect (se algum)?". O `proxy.ts`
 * é um wrapper fino sobre isto; assim a política inteira de prefixação fica verificável no
 * projeto de teste "ui" (jsdom, sem banco), e o proxy só traduz a decisão pra `NextResponse`.
 *
 * Princípios inegociáveis (ADR-0020) honrados aqui — TRÊS redirects, com status DIFERENTES de
 * propósito (decisão 1, emendada pelo ADR-0062):
 *  - prefix-all: TODO caminho carrega `/pt-BR` ou `/en-US`; a raiz nua `/` só detecta e manda.
 *  - DETECÇÃO na raiz (`/` → locale detectado): **302** (temporário) — NUNCA 301. O destino VARIA por
 *    `Accept-Language`; um 301 cacheável colaria o usuário no 1º idioma resolvido. Leva `Vary: Accept-Language`.
 *    Outro caminho não-prefixado é **308** sem cache no navegador (ADR-0062, emenda à decisão 1).
 *  - NORMALIZAÇÃO DE CASE (`/pt-br/...` → `/pt-BR/...`): **301** (permanente). Aqui o idioma vem
 *    do PATH, não da detecção — o destino NÃO depende do `Accept-Language`; é canonicalização
 *    pura ("não abrir URL duplicada", decisão 1). Um 301 consolida o link equity da variante
 *    lowercase na URL canônica, que é justamente o que o ADR quer (SEO).
 *  - os segmentos de rota seguem em inglês SOB o prefixo (`/recipes`, nunca `/receitas`) — este
 *    módulo nunca traduz a rota, só prefixa.
 */
import {
  SUPPORTED_LOCALES,
  canonicalLocale,
  resolveLocale,
  type Locale,
} from '@/i18n/locale'

/**
 * Redirect de DETECÇÃO da RAIZ (`/` → `/{locale}` detectado): temporário (302), NUNCA permanente. A raiz é a
 * `x-default` do hreflang (página que escolhe o idioma), então continua existindo como URL própria.
 */
export const LOCALE_ROOT_REDIRECT_STATUS = 302 as const
/**
 * Redirect de CAMINHO ANTIGO SEM IDIOMA (`/u/ana` → `/{locale}/u/ana`, ADR-0062): permanente (308). Com 302 o
 * Google ficava com a URL de origem como canônica (`/u/fernandolisboa` no lugar de `/pt-BR/u/fernandolisboa`).
 * O destino ainda vem da detecção (cookie → Accept-Language → padrão); o proxy manda
 * `Cache-Control: private, no-store` para o navegador não guardar o redirect e prender a pessoa no 1º idioma.
 */
export const LOCALE_LEGACY_PATH_REDIRECT_STATUS = 308 as const
/**
 * Redirect de NORMALIZAÇÃO DE CASE (`/pt-br/...` → `/pt-BR/...`): permanente (301). O idioma já
 * está no path (não vem de detecção), então é canonicalização Accept-Language-independente —
 * 301 consolida a variante lowercase na canônica (ADR-0020 decisão 1).
 */
export const LOCALE_CASE_REDIRECT_STATUS = 301 as const

export type LocaleRedirectStatus =
  | typeof LOCALE_ROOT_REDIRECT_STATUS
  | typeof LOCALE_LEGACY_PATH_REDIRECT_STATUS
  | typeof LOCALE_CASE_REDIRECT_STATUS

export type LocaleRedirect = { to: string; status: LocaleRedirectStatus }

export type LocalePrefixSplit = {
  /** Forma canônica do locale do 1º segmento, ou `null` se o 1º segmento não é um locale suportado. */
  locale: Locale | null
  /** `true` só quando o segmento JÁ está na forma canônica exata (ex.: `pt-BR`, não `pt-br`). */
  canonical: boolean
  /** O caminho depois do prefixo de locale, começando com `/` (raiz nua → `/`). */
  rest: string
}

/**
 * Separa o 1º segmento do pathname e tenta lê-lo como locale. Case-insensitive (RFC 5646):
 * `/PT-br/...` casa `pt-BR`, mas `canonical:false` sinaliza que precisa normalizar. O `rest`
 * sempre começa com `/` e a raiz nua do locale (`/pt-BR`) devolve `rest:'/'`.
 */
export function splitLocalePrefix(pathname: string): LocalePrefixSplit {
  // pathname sempre começa com '/'; o 1º segmento é o trecho entre a 1ª e a 2ª barra.
  const withoutLeading = pathname.replace(/^\/+/, '')
  const slash = withoutLeading.indexOf('/')
  const firstSegment = slash === -1 ? withoutLeading : withoutLeading.slice(0, slash)
  const afterFirst = slash === -1 ? '' : withoutLeading.slice(slash) // já começa com '/'

  const canon = firstSegment ? canonicalLocale(firstSegment) : null
  if (!canon) {
    return { locale: null, canonical: false, rest: pathname || '/' }
  }
  const rest = afterFirst === '' ? '/' : afterFirst
  return { locale: canon, canonical: firstSegment === canon, rest }
}

/**
 * Monta `/{locale}{rest}` sem barra final pendurada na raiz: `('pt-BR','/')` → `/pt-BR`.
 * `rest` pode vir como `''` ou `'/'` pra raiz daquele locale.
 */
export function localePrefixedPath(locale: Locale, rest: string): string {
  if (rest === '' || rest === '/') return `/${locale}`
  const withSlash = rest.startsWith('/') ? rest : `/${rest}`
  return `/${locale}${withSlash}`
}

/**
 * Decisão central: dado o pathname + a preferência (cookie) + o Accept-Language, devolve o
 * redirect a aplicar — ou `null` quando o caminho JÁ está corretamente prefixado (sem loop).
 *
 *  - `/{locale-canônico}/...`  → `null` (deixa passar).
 *  - `/{locale-mau-case}/...`  → **301** normalizando SÓ o case do prefixo (mantém o idioma do
 *    path, não o detectado: a intenção do usuário foi explícita na URL; canonicalização
 *    permanente, Accept-Language-independente).
 *  - raiz `/` → **302** para `/{locale}` DETECTADO (cookie → Accept-Language → DEFAULT_LOCALE).
 *  - outro caminho não-prefixado → **308** prefixando com o locale DETECTADO, preservando a rota (ADR-0062).
 */
export function decideLocaleRedirect(input: {
  pathname: string
  cookieLocale?: string | null
  acceptLanguage?: string | null
}): LocaleRedirect | null {
  const split = splitLocalePrefix(input.pathname)

  if (split.locale) {
    // Já prefixado. Canônico → segue; mau-case → normaliza SEM trocar de idioma (301 permanente:
    // o idioma vem do path, não da detecção, então é canonicalização Accept-Language-independente).
    if (split.canonical) return null
    return {
      to: localePrefixedPath(split.locale, split.rest),
      status: LOCALE_CASE_REDIRECT_STATUS,
    }
  }

  // Não-prefixado: detecta e prefixa, preservando a rota original. A raiz é temporária (302, x-default);
  // qualquer outro caminho é permanente (308, ADR-0062) para o Google consolidar na URL com idioma.
  const detected = resolveLocale({
    preferred: input.cookieLocale,
    acceptLanguage: input.acceptLanguage,
  })
  return {
    to: localePrefixedPath(detected, split.rest),
    status: split.rest === '/' ? LOCALE_ROOT_REDIRECT_STATUS : LOCALE_LEGACY_PATH_REDIRECT_STATUS,
  }
}

/**
 * Prefixa com o locale um link INTERNO nu (`/cooks` → `/pt-BR/cooks`, `/` → `/pt-BR`), mantendo query e hash.
 * ADR-0061: link sem locale passava pelo redirect do proxy (`decideLocaleRedirect`), que escolhe o idioma pelo
 * cookie/Accept-Language e não pela página de onde o link saiu. O Google via esses links como "Página com
 * redirecionamento", e a partir de `/en-US` (sem cookie e com Accept-Language em pt) caía em `/pt-BR`.
 *
 * Fica igual: link externo (`https://…`, `//host`, `mailto:`), âncora/relativo (`#x`, `?x`, `x/y`), o que já tem
 * locale (mesmo com case errado: o proxy normaliza com 301 sem trocar o idioma) e o que o proxy não prefixa
 * (`/api`, `/_next`, arquivo com extensão — uma aproximação do `matcher` de `src/proxy.ts`, que pula qualquer
 * caminho com ponto e tudo que começa com `api`; nenhuma página do app cai na diferença).
 */
export function localizeHref(locale: Locale, href: string): string {
  if (!href.startsWith('/') || href.startsWith('//')) return href
  const cut = href.search(/[?#]/)
  const path = cut === -1 ? href : href.slice(0, cut)
  const suffix = cut === -1 ? '' : href.slice(cut)
  if (/^\/(api|_next)(\/|$)/.test(path)) return href
  const lastSegment = path.slice(path.lastIndexOf('/') + 1)
  if (lastSegment.includes('.')) return href
  if (splitLocalePrefix(path).locale) return href
  return localePrefixedPath(locale, path) + suffix
}

/**
 * Atributo com que uma página cuja URL muda de um idioma para o outro (o slug da receita, ADR-0020) declara o
 * caminho, sem prefixo de idioma, que vale nos dois: `/recipes/<uuid>`. O seletor de idioma lê daqui; o
 * servidor troca o uuid pelo slug do idioma de destino.
 */
export const LOCALE_NEUTRAL_PATH_ATTR = 'data-locale-neutral-path'

/** Re-export por conveniência pro proxy e pra validação de params. */
export { SUPPORTED_LOCALES, type Locale }
