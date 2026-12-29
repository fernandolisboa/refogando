'use client'
/**
 * `<button>` que não tira o foco do teclado de quem está nele. O navegador solta o foco de um botão que
 * vira `disabled`, e o contorno some logo depois de enviar. Aqui, ENQUANTO o botão tem o foco, `disabled`
 * vira `aria-disabled` + `data-focus-locked` e o clique é barrado; ao sair o foco, volta a ser `disabled`.
 *
 * A trava contra envio duplo é a mesma do `disabled` nativo: Enter, Espaço e o envio do formulário por
 * Enter num campo passam todos pelo `click` do botão, que o `preventDefault` cancela.
 *
 * O visual é o mesmo: `globals.css` estende a variante `disabled:` do Tailwind a `data-focus-locked`.
 * Não cobre botão dentro de `<fieldset disabled>` (o fieldset manda) nem botão que sai da tela (`lib/use-focus-rescue`).
 */
import * as React from 'react'

function block(event: React.MouseEvent) {
  event.preventDefault()
  event.stopPropagation()
}

export function FocusSafeButton({
  disabled,
  onClick,
  onFocus,
  onBlur,
  ...props
}: React.ComponentProps<'button'>) {
  const [focused, setFocused] = React.useState(false)
  const locked = Boolean(disabled) && focused

  return (
    <button
      {...props}
      disabled={disabled && !focused}
      aria-disabled={locked || props['aria-disabled']}
      data-focus-locked={locked ? '' : undefined}
      onClick={locked ? block : onClick}
      onFocus={(event) => {
        setFocused(true)
        onFocus?.(event)
      }}
      onBlur={(event) => {
        // Trocar de aba ou de janela também dispara `blur`, mas o foco continua no botão.
        if (document.activeElement !== event.currentTarget) setFocused(false)
        onBlur?.(event)
      }}
    />
  )
}
