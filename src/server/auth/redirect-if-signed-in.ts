import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getAuth } from '@/lib/auth'
import { localizeHref } from '@/i18n/locale-path'
import { canonicalLocale, DEFAULT_LOCALE } from '@/i18n/locale'

/**
 * Telas de entrar e de criar conta (review geral N9): quem já tem sessão vai direto ao destino. `dest` chega da
 * guarda anti open-redirect (`postAuthPath`). Falha ao ler a sessão mostra o formulário (é o que a pessoa pediu).
 */
export async function redirectIfSignedIn(locale: string, dest: string): Promise<void> {
  let signedIn = false
  try {
    signedIn = (await getAuth().api.getSession({ headers: await headers() })) != null
  } catch (error) {
    // `headers()` sinaliza render dinâmico lançando: esses erros do Next seguem adiante.
    if (error && typeof error === 'object' && 'digest' in error) throw error
  }
  if (signedIn) redirect(localizeHref(canonicalLocale(locale) ?? DEFAULT_LOCALE, dest))
}
