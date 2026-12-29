import { StrictMode, useState } from 'react'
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

  it('não rouba o foco de quem já saiu do botão', async () => {
    const user = userEvent.setup()
    function Later() {
      const [shown, setShown] = useState(true)
      return (
        <div>
          {shown && <RetryButton>Tentar de novo</RetryButton>}
          <Button type="button" onClick={() => setShown(false)}>
            tirar
          </Button>
        </div>
      )
    }
    render(<Later />)
    await user.click(screen.getByRole('button', { name: 'tirar' }))
    expect(screen.getByRole('button', { name: 'tirar' })).toHaveFocus()
  })
})
