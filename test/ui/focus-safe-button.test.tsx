/**
 * Foco do teclado durante o envio (R20): o botão com foco trava sem virar `disabled`, e a trava contra envio
 * duplo continua valendo para clique, Enter, Espaço e Enter num campo do formulário.
 */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'

/** Envia e fica "enviando" para sempre; `disabled` vem do estado, como nas telas. */
function Form({ onSend }: { onSend: () => void }) {
  const [sending, setSending] = useState(false)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSend()
        setSending(true)
      }}
    >
      <input aria-label="campo" />
      <Button type="submit" disabled={sending}>
        Enviar
      </Button>
      <button type="button">depois</button>
    </form>
  )
}

describe('botão travado com foco (FocusSafeButton)', () => {
  it.each(['{Enter}', ' '])('tecla %j duas vezes envia uma e o foco fica no botão', async (key) => {
    const onSend = vi.fn()
    const user = userEvent.setup()
    render(<Form onSend={onSend} />)
    const button = screen.getByRole('button', { name: 'Enviar' })

    button.focus()
    await user.keyboard(key)
    await user.keyboard(key)
    await user.click(button)

    expect(onSend).toHaveBeenCalledTimes(1)
    expect(button).toHaveFocus()
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).not.toBeDisabled()
  })

  it('Enter num campo também envia uma vez só, com o foco no botão ou fora dele', async () => {
    const onSend = vi.fn()
    const user = userEvent.setup()
    render(<Form onSend={onSend} />)

    await user.type(screen.getByLabelText('campo'), '{Enter}{Enter}')

    expect(onSend).toHaveBeenCalledTimes(1)
    // Sem foco nele, o botão trava como antes.
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  })

  it('ao sair o foco, volta a ser `disabled`', async () => {
    const user = userEvent.setup()
    render(<Form onSend={() => {}} />)
    const button = screen.getByRole('button', { name: 'Enviar' })

    await user.click(button)
    expect(button).not.toBeDisabled()
    await user.tab()

    expect(screen.getByRole('button', { name: 'depois' })).toHaveFocus()
    expect(button).toBeDisabled()
    expect(button).not.toHaveAttribute('data-focus-locked')
  })

  it('perder o foco da janela (o botão segue como elemento ativo) não destrava nem solta o foco', async () => {
    const user = userEvent.setup()
    render(<Form onSend={() => {}} />)
    const button = screen.getByRole('button', { name: 'Enviar' })
    await user.click(button)

    button.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))

    expect(button).not.toBeDisabled()
    expect(button).toHaveAttribute('aria-disabled', 'true')
  })

  it('caixa de marcar travada mantém o foco e não muda de estado', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    function Box() {
      const [pending, setPending] = useState(false)
      return (
        <Checkbox
          aria-label="item"
          disabled={pending}
          onCheckedChange={(v) => {
            onChange(v)
            setPending(true)
          }}
        />
      )
    }
    render(<Box />)
    const box = screen.getByRole('checkbox', { name: 'item' })

    box.focus()
    await user.keyboard(' ')
    await user.keyboard(' ')

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(box).toHaveFocus()
    expect(box).toHaveAttribute('aria-disabled', 'true')
  })
})
