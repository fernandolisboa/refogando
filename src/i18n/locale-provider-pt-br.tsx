'use client'
import type { ReactNode } from 'react'
import { registerMessages } from '@/i18n/catalog'
import { ptBR } from '@/i18n/messages/pt-BR'
import { LocaleProvider } from '@/i18n/provider'

registerMessages('pt-BR', ptBR)

/** `LocaleProvider` com os textos de pt-BR no bundle: só este idioma desce para a página. */
export function LocaleProviderPtBr({ children }: { children: ReactNode }) {
  return <LocaleProvider initialLocale="pt-BR">{children}</LocaleProvider>
}
