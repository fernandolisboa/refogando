'use client'
/**
 * Provider + hook de locale (issue #4, #4.AC1/AC2/AC4). Segura o locale atual e expõe `messages` +
 * `setLocale`. O idioma vem do path (ADR-0020): o layout escolhe o chunk em `locale-texts.tsx`, e o provider
 * do idioma (`locale-provider-*.tsx`) passa `initialLocale`, então o render do servidor e o primeiro render
 * do client batem. `setLocale` grava o cookie (D9) e, se os textos do idioma já estão no bundle,
 * re-renderiza a chrome (#4.AC1). NÃO chama nenhum endpoint de Receita (#4.AC4 — isolamento): o único efeito
 * é cookie + estado.
 */
import { createContext, useContext, useState, useCallback, useMemo, type ReactNode } from 'react'
import { type Locale } from '@/i18n/locale'
import { loadedMessages } from '@/i18n/catalog'
import type { Messages } from '@/i18n/messages'
import { applyLocaleSideEffects } from '@/i18n/cookie'

type Ctx = {
  locale: Locale
  /** O último idioma pedido. Difere de `locale` enquanto a página no outro idioma não chega. */
  chosenLocale: Locale
  messages: Messages
  setLocale: (l: Locale) => void
}
const LocaleContext = createContext<Ctx | null>(null)

export function LocaleProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale
  children: ReactNode
}) {
  // Sem ler document.cookie/navigator no render: o servidor já resolveu o locale e o
  // passou como prop, então o primeiro render do client é idêntico ao do servidor.
  const [locale, setLocaleState] = useState<Locale>(initialLocale)
  const [chosenLocale, setChosenLocale] = useState<Locale>(initialLocale)
  const setLocale = useCallback((l: Locale) => {
    setChosenLocale(l)
    // Sem os textos do idioma novo no bundle, a chrome troca quando a navegação (ADR-0020) montar o
    // provider dele.
    if (loadedMessages(l)) setLocaleState(l)
    // Persiste o cookie do Visitante E sincroniza `<html lang>` com a chrome numa troca em
    // runtime — os dois efeitos vivem juntos em `applyLocaleSideEffects` (cookie.ts) para
    // não divergirem. Sem o sync de `lang`, trocar o idioma deixaria `<html lang>` preso no
    // valor do SSR (a11y/SEO). Guard de `document` para não quebrar em SSR.
    if (typeof document !== 'undefined') applyLocaleSideEffects(document, l)
  }, [])
  // Valor memoizado: um re-render do provider sem troca de locale (ex.: `router.refresh()` re-renderiza o
  // layout) não re-renderiza os ~120 consumidores de `useLocale()`.
  const messages = loadedMessages(locale)
  if (!messages) throw new Error(`LocaleProvider sem os textos de ${locale}`)
  const value = useMemo(
    () => ({ locale, chosenLocale, messages, setLocale }),
    [locale, chosenLocale, messages, setLocale],
  )
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

/**
 * O locale do provider, ou `null` fora dele (sem lançar). Só para o `Link` de `@/components/locale-link`, que
 * também roda em seams de teste sem provider: lá ele deixa o `href` como veio.
 */
export function useOptionalLocale(): Locale | null {
  return useContext(LocaleContext)?.locale ?? null
}

export function useLocale(): Ctx {
  const ctx = useContext(LocaleContext)
  if (!ctx) throw new Error('useLocale fora de LocaleProvider')
  return ctx
}
