import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/**
 * No app só os textos do idioma da página estão no bundle: ao trocar, a chrome espera a navegação, e o
 * select mostra a escolha enquanto isso.
 */
const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }), usePathname: () => '/pt-BR/recipes' }))
vi.mock('@/i18n/catalog', async () => {
  const { ptBR } = await import('@/i18n/messages/pt-BR')
  return { registerMessages: () => {}, loadedMessages: (l: string) => (l === 'pt-BR' ? ptBR : undefined) }
})

import { LocaleSwitcher } from '@/i18n/locale-switcher'
import { LOCALE_PATHS_ATTR, recipeLocalePaths } from '@/i18n/page-paths'
import { LocaleProvider } from '@/i18n/provider'
import { ptBR } from '@/i18n/messages/pt-BR'

afterEach(cleanup)

describe('troca de idioma sem os textos do outro no bundle', () => {
  it('voltar atrás antes de a página chegar navega de volta', async () => {
    push.mockClear()
    const user = userEvent.setup()
    render(
      <LocaleProvider initialLocale="pt-BR">
        <LocaleSwitcher />
      </LocaleProvider>,
    )

    await user.selectOptions(screen.getByRole('combobox'), 'en-US')
    await user.selectOptions(screen.getByRole('combobox'), 'pt-BR')

    expect(push).toHaveBeenLastCalledWith('/pt-BR/recipes')
    expect(screen.getByRole('combobox')).toHaveValue('pt-BR')
    expect(document.documentElement.lang).toBe('pt-BR')
  })

  it('voltar atrás numa receita usa o endereço atual, não o declarado pela página', async () => {
    push.mockClear()
    const user = userEvent.setup()
    render(
      <LocaleProvider initialLocale="pt-BR">
        <main {...{ [LOCALE_PATHS_ATTR]: JSON.stringify(recipeLocalePaths('abc', {})) }} />
        <LocaleSwitcher />
      </LocaleProvider>,
    )

    await user.selectOptions(screen.getByRole('combobox'), 'en-US')
    expect(push).toHaveBeenLastCalledWith('/en-US/recipes/abc')
    await user.selectOptions(screen.getByRole('combobox'), 'pt-BR')

    expect(push).toHaveBeenLastCalledWith('/pt-BR/recipes')
  })

  it('navega, mostra a escolha e mantém os textos atuais até a página nova chegar', async () => {
    render(
      <LocaleProvider initialLocale="pt-BR">
        <LocaleSwitcher />
      </LocaleProvider>,
    )

    await userEvent.setup().selectOptions(screen.getByRole('combobox'), 'en-US')

    expect(push).toHaveBeenCalledWith('/en-US/recipes')
    expect(screen.getByRole('combobox', { name: ptBR.locale.label })).toHaveValue('en-US')
    expect(document.documentElement.lang).toBe('en-US')
  })
})
