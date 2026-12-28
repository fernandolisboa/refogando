'use client'
/**
 * Tema e idioma como itens do menu da conta (review geral N8): no rodapé eles fogem com o feed infinito. Mesmas
 * ações do `ThemeToggle` e do `LocaleSwitcher`. Os idiomas aparecem cada um no próprio idioma, para quem não lê o
 * atual.
 */
import { Moon, Sun } from 'lucide-react'
import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { useThemeToggle } from '@/components/theme-toggle'
import { useSwitchLocale } from '@/i18n/locale-switcher'
import { useLocale } from '@/i18n/provider'
import type { Locale } from '@/i18n/locale'

const LANGUAGES: { value: Locale; name: string }[] = [
  { value: 'pt-BR', name: 'Português' },
  { value: 'en-US', name: 'English' },
]

export function PreferencesMenuItems() {
  const { locale, messages } = useLocale()
  const switchLocale = useSwitchLocale()
  const theme = useThemeToggle()

  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={theme.toggle}>
        {/* Ícone por CSS, como no `ThemeToggle`: já sai certo antes de o estado hidratar. */}
        <Moon aria-hidden="true" strokeWidth={1.5} className="dark:hidden" />
        <Sun aria-hidden="true" strokeWidth={1.5} className="hidden dark:block" />
        {theme.label}
      </DropdownMenuItem>
      <DropdownMenuLabel aria-hidden="true">{messages.locale.label}</DropdownMenuLabel>
      <DropdownMenuRadioGroup
        aria-label={messages.locale.label}
        value={locale}
        onValueChange={(next) => switchLocale(next as Locale)}
      >
        {LANGUAGES.map((l) => (
          <DropdownMenuRadioItem key={l.value} value={l.value} lang={l.value}>
            {l.name}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  )
}
