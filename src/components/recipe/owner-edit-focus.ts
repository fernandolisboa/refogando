/**
 * Salvar mudando a visibilidade navega e REMONTA o detalhe: o botão que tinha o foco deixa de existir e o
 * foco cai no `body`. O form avisa aqui, e o próximo "Editar" a montar o retoma.
 */
let until = 0

export function focusOwnerEditOnNextMount(): void {
  until = Date.now() + 10_000
}

/** Foca `button` se há um pedido recente e ninguém mais tem o foco. */
export function takeOwnerEditFocus(button: HTMLElement | null): void {
  if (!button || Date.now() > until || document.activeElement !== document.body) return
  until = 0
  button.focus()
}
