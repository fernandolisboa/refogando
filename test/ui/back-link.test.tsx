import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import type { ReactNode } from 'react'

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))

import { BackLink } from '@/components/back-link'

function stubNavigation(paths: string[]) {
  vi.stubGlobal('navigation', {
    currentEntry: { index: paths.length - 1 },
    entries: () => paths.map((p) => ({ url: `http://localhost${p}` })),
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('BackLink', () => {
  it('no HTML é um link para a home', () => {
    render(<BackLink label="Voltar" />)
    expect(screen.getByRole('link', { name: '← Voltar' })).toHaveAttribute('href', '/')
  })

  it('com tela anterior do app, volta no histórico em vez de abrir a home', () => {
    stubNavigation(['/pt-BR/me/pantry', '/pt-BR/recipes/bolo'])
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {})
    render(<BackLink label="Voltar" />)
    // `false` = o clique teve `preventDefault` (o link não navega).
    expect(fireEvent.click(screen.getByRole('link'))).toBe(false)
    expect(go).toHaveBeenCalledWith(-1)
  })

  it('sem a Navigation API, ou com Ctrl/Cmd-clique, o link segue normal', () => {
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {})
    render(<BackLink label="Voltar" />)
    expect(fireEvent.click(screen.getByRole('link'))).toBe(true)

    stubNavigation(['/pt-BR', '/pt-BR/recipes/bolo'])
    expect(fireEvent.click(screen.getByRole('link'), { ctrlKey: true })).toBe(true)
    expect(fireEvent.click(screen.getByRole('link'), { metaKey: true })).toBe(true)
    expect(go).not.toHaveBeenCalled()
  })
})
