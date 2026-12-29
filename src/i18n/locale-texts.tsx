'use client'
/**
 * Os textos do idioma da página, num chunk por idioma. O `import()` é o que separa: dois componentes de
 * cliente importados direto pelo layout (Server Component) descem os dois, mesmo renderizando um só.
 *
 * Sem `loading`, o `next/dynamic` não cria limite de Suspense: o servidor manda o HTML inteiro, o
 * navegador só hidrata quando o chunk chega, e a troca de idioma mantém a tela até lá.
 */
import dynamic from 'next/dynamic'
import type { ReactNode } from 'react'
import type { Locale } from '@/i18n/locale'

const POR_IDIOMA = {
  'pt-BR': dynamic(() => import('@/i18n/locale-provider-pt-br').then((m) => m.LocaleProviderPtBr)),
  'en-US': dynamic(() => import('@/i18n/locale-provider-en-us').then((m) => m.LocaleProviderEnUs)),
} satisfies Record<Locale, unknown>

export function LocaleTexts({ locale, children }: { locale: Locale; children: ReactNode }) {
  const Textos = POR_IDIOMA[locale]
  return <Textos>{children}</Textos>
}
