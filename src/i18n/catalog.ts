import type { Locale } from '@/i18n/locale'
import type { Messages } from '@/i18n/messages/pt-BR'

/**
 * Catálogos de textos já carregados NESTE bundle. O navegador só registra o idioma da página
 * (`locale-provider-pt-br.tsx` / `locale-provider-en-us.tsx`, escolhidos pelo layout): importar
 * `@/i18n/messages` num módulo de cliente põe os dois idiomas em toda página.
 */
const carregados: Partial<Record<Locale, Messages>> = {}

export function registerMessages(locale: Locale, messages: Messages) {
  carregados[locale] = messages
}

export function loadedMessages(locale: Locale): Messages | undefined {
  return carregados[locale]
}
