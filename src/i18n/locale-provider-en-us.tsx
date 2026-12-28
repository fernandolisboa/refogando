'use client'
import type { ReactNode } from 'react'
import { registerMessages } from '@/i18n/catalog'
import { enUS } from '@/i18n/messages/en-US'
import { LocaleProvider } from '@/i18n/provider'

registerMessages('en-US', enUS)

/** `LocaleProvider` com os textos de en-US no bundle: só este idioma desce para a página. */
export function LocaleProviderEnUs({ children }: { children: ReactNode }) {
  return <LocaleProvider initialLocale="en-US">{children}</LocaleProvider>
}
