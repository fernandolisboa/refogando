import { describe, expect, it } from 'vitest'
import { focusOwnerEditOnNextMount, takeOwnerEditFocus } from '@/components/recipe/owner-edit-focus'

describe('foco no "Editar" depois de um salvar que remonta a página', () => {
  const button = () => document.body.appendChild(document.createElement('button'))

  it('o próximo botão a montar retoma o foco, uma vez só', () => {
    focusOwnerEditOnNextMount()
    const first = button()
    takeOwnerEditFocus(first)
    expect(document.activeElement).toBe(first)

    first.blur()
    takeOwnerEditFocus(button())
    expect(document.activeElement).toBe(document.body)
  })

  it('não rouba o foco de quem já o tem, nem age sem pedido', () => {
    takeOwnerEditFocus(button())
    expect(document.activeElement).toBe(document.body)

    const input = document.body.appendChild(document.createElement('input'))
    input.focus()
    focusOwnerEditOnNextMount()
    takeOwnerEditFocus(button())
    expect(document.activeElement).toBe(input)
  })
})
