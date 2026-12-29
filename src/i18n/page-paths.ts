/**
 * Página cuja URL muda de um idioma para o outro (o slug da receita, ADR-0020): ela declara os próprios
 * caminhos, sem prefixo de idioma, num atributo do HTML. O seletor de idioma vai direto para o caminho do
 * destino, e o "Voltar" sabe que todos são a mesma tela.
 */
import { SUPPORTED_LOCALES, type Locale } from '@/i18n/locale'

export const LOCALE_PATHS_ATTR = 'data-locale-paths'

/** Um caminho por idioma, mais o do id (o endereço que a mesma tela tem sem slug). */
export type LocalePaths = Record<Locale | 'id', string>

/** Idioma sem slug (receita ainda não traduzida) fica com o caminho do id, que renderiza. */
export function recipeLocalePaths(id: string, slugs: Partial<Record<Locale, string>>): LocalePaths {
  const byId = `/recipes/${id}`
  const paths = { id: byId } as LocalePaths
  for (const locale of SUPPORTED_LOCALES) {
    paths[locale] = slugs[locale] ? `/recipes/${slugs[locale]}` : byId
  }
  return paths
}

/** Os caminhos declarados pela página na tela; vazio quando ela não declara. Só no navegador. */
export function readLocalePaths(): Partial<LocalePaths> {
  const value = document.querySelector(`[${LOCALE_PATHS_ATTR}]`)?.getAttribute(LOCALE_PATHS_ATTR)
  return value ? (JSON.parse(value) as LocalePaths) : {}
}

/**
 * Os pathnames (com prefixo) que são a mesma tela: cada caminho no SEU idioma, e o do id em todos. Sem o
 * prefixo não serve: o slug é único só dentro do idioma, e o de um pode ser o de outra receita no outro.
 */
export function samePagePathnames(paths: Partial<LocalePaths>): string[] {
  return SUPPORTED_LOCALES.flatMap((locale) =>
    [paths[locale], paths.id].flatMap((path) => (path ? [`/${locale}${path}`] : [])),
  )
}
