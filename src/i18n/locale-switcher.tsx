'use client'
/**
 * Seletor de idioma (issue #4, #4.AC1; revisto p/ locale-no-caminho #228/ADR-0020). <select>
 * NATIVO: acessível por teclado de graça e testável por getByRole('combobox')/selectOptions
 * (seam de teste de UI, #54). Vive no FOOTER (ao lado do ThemeToggle, #162) e no menu do celular.
 *
 * Locale-no-caminho (ADR-0020 Consequências): a URL é a FONTE DA VERDADE do idioma exibido, então
 * trocar de idioma NAVEGA pra URL irmã (`/{novoLocale}{resto}`) — não basta setar o cookie e
 * mutar `<html lang>`. Sem navegar, ficaríamos com `<html lang>` e a chrome em EN mas o path e o
 * corpo renderizado pelo servidor em PT (lang ≠ conteúdo — defeito de a11y/SEO; um leitor de tela
 * anunciaria conteúdo PT como EN). `setLocale` ainda roda (persiste o cookie, que decide o redirect
 * da RAIZ `/` no proxy); o `router.push` é o que faz lang/URL/corpo concordarem. Trocamos o PREFIXO de
 * locale, preservando o resto do path e a query. Onde o resto do path também muda com o idioma (o slug da
 * receita), a página declara o caminho de cada um (`@/i18n/page-paths`) e vamos por ele.
 */
import { useRouter, usePathname } from 'next/navigation'
import { useLocale } from '@/i18n/provider'
import type { Locale } from '@/i18n/locale'
import { splitLocalePrefix, localePrefixedPath } from '@/i18n/locale-path'
import { readLocalePaths } from '@/i18n/page-paths'
import { NativeSelect } from '@/components/ui/native-select'
import { leaveThen } from '@/lib/leave-guard'

/** Cada idioma no próprio idioma, para quem não lê o atual. */
export const LANGUAGES: { value: Locale; name: string }[] = [
  { value: 'pt-BR', name: 'Português' },
  { value: 'en-US', name: 'English' },
]

/** Um `returnTo` já prefixado passa para o idioma novo; senão quem troca e entra volta ao idioma antigo. */
function switchReturnTo(search: string, next: Locale): string {
  const params = new URLSearchParams(search)
  const returnTo = params.get('returnTo')
  if (!returnTo) return search
  const cut = returnTo.search(/[?#]/)
  const path = cut === -1 ? returnTo : returnTo.slice(0, cut)
  const { locale, rest } = splitLocalePrefix(path)
  if (!locale) return search
  params.set('returnTo', localePrefixedPath(next, rest) + returnTo.slice(path.length))
  return `?${params}`
}

/** A troca de idioma, compartilhada pelo seletor e pelo menu da conta (review geral N8). */
export function useSwitchLocale() {
  const { chosenLocale, setLocale } = useLocale()
  const router = useRouter()
  const pathname = usePathname()

  function switchNow(next: Locale) {
    // Contra o último pedido, não o da tela: voltar atrás com a navegação pendente tem que navegar de novo.
    if (next === chosenLocale) return
    // Persiste o cookie + sincroniza a chrome (mesmos efeitos de antes). O cookie ainda importa:
    // decide o redirect da raiz `/` no proxy.
    setLocale(next)
    // Troca o prefixo de locale do path corrente, preservando o resto (`rest`). `usePathname`
    // já vem prefixado (`/pt-BR/...`); um path sem prefixo (não deveria ocorrer sob `[locale]`)
    // cai no `rest` inteiro, então prefixamos do zero — nunca duplica.
    const { locale: current, rest: samePath } = splitLocalePrefix(pathname || '/')
    // Voltando para o idioma da URL (navegação ainda pendente), o caminho atual já é o certo.
    const rest = next === current ? samePath : (readLocalePaths()[next] ?? samePath)
    // Query e hash vão junto: `?reauth=1&returnTo=…` e `?q=…` fazem parte da tela em que a pessoa está.
    router.push(localePrefixedPath(next, rest) + switchReturnTo(window.location.search, next) + window.location.hash)
  }

  // Numa página com texto não salvo, pergunta ANTES de mexer no cookie (ADR-0067): desistir deixa tudo como está.
  return function switchLocale(next: Locale) {
    if (next !== chosenLocale) leaveThen(() => switchNow(next))
  }
}

export function LocaleSwitcher() {
  const { chosenLocale, messages } = useLocale()
  const switchLocale = useSwitchLocale()

  return (
    <NativeSelect
      aria-label={messages.locale.label}
      value={chosenLocale}
      onChange={(e) => switchLocale(e.target.value as Locale)}
      uiSize="sm"
      className="hover:border-brand-strong"
    >
      {LANGUAGES.map((l) => (
        <option key={l.value} value={l.value} lang={l.value}>
          {l.name}
        </option>
      ))}
    </NativeSelect>
  )
}
