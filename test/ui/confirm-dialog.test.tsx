import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'

function montar(props: Partial<React.ComponentProps<typeof ConfirmDialog>> = {}) {
  const onOpenChange = vi.fn()
  const onConfirm = vi.fn()
  render(
    <ConfirmDialog
      open
      onOpenChange={onOpenChange}
      title="Apagar a lista?"
      confirmLabel="Apagar"
      cancelLabel="Cancelar"
      onConfirm={onConfirm}
      {...props}
    />,
  )
  return { onOpenChange, onConfirm }
}

describe('ConfirmDialog', () => {
  it('o foco abre no Cancelar; confirmar chama a ação e não fecha sozinho', async () => {
    const user = userEvent.setup()
    const { onOpenChange, onConfirm } = montar()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus())

    await user.click(screen.getByRole('button', { name: 'Apagar' }))
    expect(onConfirm).toHaveBeenCalledOnce()
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('Escape cancela; clique fora não', async () => {
    const user = userEvent.setup()
    const { onOpenChange } = montar()

    await user.click(document.body.querySelector('[data-state="open"]:not([role])')!)
    expect(onOpenChange).not.toHaveBeenCalled()
    await user.keyboard('{Escape}')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('com a ação em voo: botões desligados e Escape não fecha', async () => {
    const user = userEvent.setup()
    const { onOpenChange } = montar({ pending: true, pendingLabel: 'Apagando…' })

    expect(screen.getByRole('button', { name: 'Apagando…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
    await user.keyboard('{Escape}')
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('sem descrição, o título é a pergunta e nada aponta para texto que não existe', () => {
    montar()
    const dialogo = screen.getByRole('alertdialog', { name: 'Apagar a lista?' })
    expect(dialogo).not.toHaveAttribute('aria-describedby')
  })
})
