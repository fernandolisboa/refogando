/**
 * `src/app/global-error.tsx` (#590): a boundary do root layout. Fora do `LocaleProvider`, então o texto vem
 * do locale do pathname; relata como `global`; "tentar de novo" chama o retry; chunk velho recarrega e não
 * relata. O pré-render (`renderToString`) usa o `DEFAULT_LOCALE` — nada de `window` no render.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import '@testing-library/jest-dom/vitest'
import { GlobalErrorScreen } from '@/components/global-error-screen'
import RootGlobalError from '@/app/global-error'
import { ptBR } from '@/i18n/messages/pt-BR'
import { enUS } from '@/i18n/messages/en-US'
import { reportClientError } from '@/lib/client-error-report'
import { stubReload } from './reload-stub'

vi.mock('@/lib/client-error-report', () => ({ reportClientError: vi.fn(() => true) }))

describe('GlobalErrorScreen', () => {
  beforeEach(() => {
    vi.mocked(reportClientError).mockClear()
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('texto no locale do pathname (en-US), relata como global e o botão chama o retry', async () => {
    window.history.replaceState(null, '', '/en-US/recipes/bolo')
    const retry = vi.fn()
    const error = new Error('boom')
    render(<GlobalErrorScreen error={error} retry={retry} />)
    expect(screen.getByRole('heading', { name: enUS.system.error })).toBeInTheDocument()
    expect(reportClientError).toHaveBeenCalledTimes(1)
    expect(reportClientError).toHaveBeenCalledWith('global', error)
    await userEvent.setup().click(screen.getByRole('button', { name: enUS.system.retry }))
    expect(retry).toHaveBeenCalledTimes(1)
  })

  it('1º segmento que é chave do Object.prototype (/constructor/…) ⇒ pt-BR, sem derrubar a tela', () => {
    for (const path of ['/constructor/recipes/a.b', '/__proto__/x', '/toString']) {
      window.history.replaceState(null, '', path)
      const { unmount } = render(<GlobalErrorScreen error={new Error('boom')} retry={vi.fn()} />)
      expect(screen.getByRole('heading', { name: ptBR.system.error })).toBeInTheDocument()
      unmount()
    }
  })

  it('pathname sem locale ⇒ pt-BR', () => {
    render(<GlobalErrorScreen error={new Error('boom')} retry={vi.fn()} />)
    expect(screen.getByRole('heading', { name: ptBR.system.error })).toBeInTheDocument()
  })

  it('chunk que não carregou: "tentar de novo" recarrega a página, porque o retry relançaria a falha', async () => {
    const { reload, restore } = stubReload()
    try {
      // Reload quieto já gasto há pouco: a tela fica.
      window.sessionStorage.setItem('app-update-reload', String(Date.now()))
      const retry = vi.fn()
      render(<GlobalErrorScreen error={Object.assign(new Error('x'), { name: 'ChunkLoadError' })} retry={retry} />)
      await userEvent.setup().click(screen.getByRole('button', { name: ptBR.system.retry }))
      expect(reload).toHaveBeenCalledTimes(1)
      expect(retry).not.toHaveBeenCalled()
    } finally {
      restore()
    }
  })

  it('ChunkLoadError ⇒ reload quieto, sem relato', () => {
    const { reload, restore } = stubReload()
    try {
      window.sessionStorage.clear()
      render(<GlobalErrorScreen error={Object.assign(new Error('x'), { name: 'ChunkLoadError' })} retry={vi.fn()} />)
      expect(reload).toHaveBeenCalledTimes(1)
      expect(reportClientError).not.toHaveBeenCalled()
    } finally {
      restore()
    }
  })
})

describe('RootGlobalError', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('pré-render usa o DEFAULT_LOCALE e traz <html>/<body> próprios', () => {
    window.history.replaceState(null, '', '/en-US')
    const html = renderToString(<RootGlobalError error={new Error('x')} retry={() => {}} />)
    expect(html).toMatch(/^<html lang="pt-BR"/)
    expect(html).toContain('<body')
    expect(html).toContain(ptBR.system.error)
  })

  // Next 16.3+ passa `retry` (antes era `unstable_retry`): lendo o nome velho, o botão recarregava a página inteira.
  it.each([
    ['retry', (fn: () => void) => ({ retry: fn })],
    ['unstable_retry (Next < 16.3)', (fn: () => void) => ({ unstable_retry: fn })],
  ])('"tentar de novo" chama o %s do Next', async (_name, props) => {
    window.history.replaceState(null, '', '/pt-BR')
    const fn = vi.fn()
    // O componente traz o próprio <html>; dentro de uma <div> o React só avisa do aninhamento (silenciado aqui).
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { unmount } = render(<RootGlobalError error={new Error('x')} {...props(fn)} />)
    await userEvent.setup().click(screen.getByRole('button', { name: ptBR.system.retry }))
    expect(fn).toHaveBeenCalledTimes(1)
    unmount()
  })
})
