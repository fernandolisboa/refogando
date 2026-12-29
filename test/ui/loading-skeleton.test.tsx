// @vitest-environment jsdom
/**
 * O `LoadingSkeleton` marca `data-carregando`, que a regra do globals.css usa para esconder o rodapé enquanto o
 * conteúdo não chega (senão ele pinta logo abaixo do esqueleto e salta).
 */
import { readFileSync } from 'node:fs'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LoadingSkeleton } from '@/components/ui/skeleton'

describe('LoadingSkeleton', () => {
  it.each(['rows', 'cards', 'form'] as const)('%s: marca o carregamento', (shape) => {
    const { container } = render(<LoadingSkeleton shape={shape} />)
    expect(container.firstElementChild).toHaveAttribute('data-carregando')
  })

  it('o globals.css esconde o rodapé enquanto há a marca', () => {
    const css = readFileSync('src/app/globals.css', 'utf8')
    expect(css).toContain('body:has(> #conteudo [data-carregando]) > footer')
  })
})
