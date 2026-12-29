/**
 * Para onde o "Voltar" de uma tela de detalhe leva: a tela do APP que a pessoa viu antes, na mesma aba.
 *
 * Usa a Navigation API (`window.navigation`), cuja lista de entradas só tem as contíguas da MESMA origem:
 * quem chegou de fora (Google, link compartilhado, aba nova) não tem entrada anterior e cai no link para a
 * home. Navegador sem a API (Safari < 26.2, Firefox < 147) também cai no link, o comportamento de antes.
 */
import { splitLocalePrefix } from '@/i18n/locale-path'
import { readLocalePaths, samePagePathnames } from '@/i18n/page-paths'

/** Telas de entrar na conta: voltar para elas não leva a lugar nenhum (quem volta já entrou). */
const AUTH_PATHS: ReadonlySet<string> = new Set([
  '/sign-in',
  '/sign-up',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
])

/** `pathname` da entrada; `null` = entrada sem URL legível. */
function pathname(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    return new URL(url).pathname
  } catch {
    return null
  }
}

/**
 * Uma entrada nascida de um clique em âncora (`#...`) não tem o estado do router do Next, que ignora o
 * `popstate` dela: a URL mudaria e a tela não. Recua até a entrada da mesma página que o router criou.
 */
function withState(urls: readonly (string | null)[], i: number): number {
  while (i > 0 && urls[i]?.includes('#') && urls[i - 1]?.split('#')[0] === urls[i]?.split('#')[0]) i--
  return i
}

/**
 * Quantas entradas voltar a partir de `index`, ou `null` quando não há tela anterior que sirva. Pula as
 * telas de entrar na conta e as entradas da PRÓPRIA página (âncora de passo, `?original=1`, o mesmo detalhe
 * depois do login). `samePage`: outros pathnames da tela atual, com idioma (o slug dela nos outros idiomas).
 */
export function stepsBackInApp(
  urls: readonly (string | null)[],
  index: number,
  samePage: readonly string[] = [],
): number | null {
  const current = pathname(urls[index])
  if (current == null) return null
  const currentRest = splitLocalePrefix(current).rest
  for (let i = index - 1; i >= 0; i--) {
    const full = pathname(urls[i])
    if (full == null) return null
    const { rest } = splitLocalePrefix(full)
    if (rest !== currentRest && !samePage.includes(full) && !AUTH_PATHS.has(rest)) return index - withState(urls, i)
  }
  return null
}

/** Recorte da Navigation API que o app usa (o `lib.dom` do TypeScript 5.9 ainda não a traz). */
type NavigationLike = {
  currentEntry: { index: number } | null
  entries: () => { url: string | null }[]
}

/** `stepsBackInApp` sobre o histórico do navegador; `null` sem a Navigation API. */
export function currentStepsBack(): number | null {
  const navigation = (window as unknown as { navigation?: NavigationLike }).navigation
  if (!navigation?.currentEntry) return null
  return stepsBackInApp(
    navigation.entries().map((e) => e.url),
    navigation.currentEntry.index,
    samePagePathnames(readLocalePaths()),
  )
}
