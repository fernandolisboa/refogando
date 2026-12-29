import { StrictMode, useRef, useState } from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { RetryButton } from '@/components/ui/retry-button'
import { Button } from '@/components/ui/button'

function Screen() {
  const [failed, setFailed] = useState(true)
  return (
    <section aria-label="trecho">
      {failed ? (
        <div role="alert">
          <RetryButton onClick={() => setFailed(false)}>Tentar de novo</RetryButton>
        </div>
      ) : (
        <p>carregado</p>
      )}
      <Button type="button">depois</Button>
    </section>
  )
}

describe('RetryButton', () => {
  it('quando o erro sai da tela, o foco fica no trecho em volta e o Tab segue dali', async () => {
    const user = userEvent.setup()
    render(
      <StrictMode>
        <Screen />
      </StrictMode>,
    )
    await user.tab()
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toHaveFocus()
    await user.keyboard('{Enter}')
    const region = screen.getByRole('region', { name: 'trecho' })
    await waitFor(() => expect(region).toHaveFocus())
    await user.tab()
    expect(screen.getByRole('button', { name: 'depois' })).toHaveFocus()
    // O `tabindex` era só para receber o foco.
    expect(region).not.toHaveAttribute('tabindex')
  })

  it('não rouba o foco quando o próprio clique o leva a outro lugar', async () => {
    const user = userEvent.setup()
    function Heading() {
      const [shown, setShown] = useState(true)
      const ref = useRef<HTMLHeadingElement>(null)
      return (
        <div>
          <h2 ref={ref} tabIndex={-1}>
            título
          </h2>
          {shown && (
            <RetryButton
              onClick={() => {
                ref.current?.focus()
                setShown(false)
              }}
            >
              Tentar de novo
            </RetryButton>
          )}
        </div>
      )
    }
    render(<Heading />)
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(screen.getByRole('heading', { name: 'título' })).toHaveFocus()
  })
})
