import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import Loading from '@/app/[locale]/(com-carregamento)/loading'
import { LocaleProvider } from '@/i18n/provider'

describe('esqueleto de rota', () => {
  it('marca o <main> com o atributo que esconde o rodapé no globals.css (review geral R7)', () => {
    render(
      <LocaleProvider initialLocale="pt-BR">
        <Loading />
      </LocaleProvider>,
    )
    expect(screen.getByRole('main')).toHaveAttribute('data-carregando-rota')
    expect(readFileSync('src/app/globals.css', 'utf8')).toContain(
      'body:has(> #conteudo > [data-carregando-rota]) > footer',
    )
  })
})
