import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import type { ReactNode } from 'react'

/**
 * 404 no idioma da URL (#660) e um formato só de título de aba (review geral N6).
 */
vi.mock('next/link', () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={typeof href === 'string' ? href : '#'} {...rest}>
      {children}
    </a>
  ),
}))

import NotFound from '@/app/[locale]/not-found'
import CaminhoDesconhecido, { generateMetadata } from '@/app/[locale]/[...resto]/page'
import { LocaleProvider } from '@/i18n/provider'
import { MESSAGES } from '@/i18n/messages'
import { SUPPORTED_LOCALES } from '@/i18n/locale'

describe.each(SUPPORTED_LOCALES)('404 em %s', (locale) => {
  it('a página diz que não existe e ajusta o título da aba', () => {
    render(
      <LocaleProvider initialLocale={locale}>
        <NotFound />
      </LocaleProvider>,
    )
    expect(screen.getByRole('heading', { level: 1, name: MESSAGES[locale].system.notFound })).toBeInTheDocument()
    expect(document.title).toBe(`${MESSAGES[locale].system.paginaNaoEncontrada} — Refogando`)
  })

  it('o catch-all dá o título no idioma e chama notFound()', async () => {
    await expect(generateMetadata({ params: Promise.resolve({ locale }) })).resolves.toEqual({
      title: MESSAGES[locale].system.paginaNaoEncontrada,
    })
    expect(() => CaminhoDesconhecido()).toThrow(expect.objectContaining({ digest: expect.stringContaining('404') }))
  })

  it('nenhum título de página repete a marca (o layout a acrescenta)', () => {
    const m = MESSAGES[locale]
    for (const titulo of [
      m.privacidade.metaTitulo,
      m.seusDireitos.metaTitulo,
      m.termos.metaTitulo,
      m.plano.metaTitulo,
      m.guia.metaTitulo,
      m.descobrirCozinheiros.titulo,
    ]) {
      expect(titulo).not.toContain(m.app.name)
    }
  })
})
