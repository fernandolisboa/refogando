'use client'
/**
 * Botão de "tentar de novo". Ao tentar, o bloco de erro costuma sair da tela (vira "carregando"), e o foco do
 * teclado cairia no `body`. Este botão leva o foco para o trecho em volta que sobreviveu: o próximo Tab segue
 * dali. Serve para o botão que SAI da tela; o que fica nela e só trava passa `disabled` ao `Button`, que já
 * mantém o foco (ui/focus-safe-button.tsx).
 */
import * as React from 'react'
import { Button } from '@/components/ui/button'

export function RetryButton(props: Omit<React.ComponentProps<typeof Button>, 'ref' | 'asChild'>) {
  const ref = React.useRef<HTMLButtonElement>(null)

  React.useLayoutEffect(() => {
    const button = ref.current
    // O cleanup roda antes de o React tirar o nó: é o último momento em que dá para saber se o foco era dele.
    return () => {
      if (!button || document.activeElement !== button) return
      const around: HTMLElement[] = []
      for (let el = button.parentElement; el && el !== document.body; el = el.parentElement) around.push(el)
      queueMicrotask(() => focusSurvivor(button, around))
    }
  }, [])

  return <Button type="button" {...props} ref={ref} />
}

function focusSurvivor(button: HTMLElement, around: HTMLElement[]) {
  // Ainda na tela (o StrictMode desmonta e remonta o efeito) ou alguém já levou o foco: não mexe.
  if (button.isConnected || (document.activeElement && document.activeElement !== document.body)) return
  const target = around.find((el) => el.isConnected)
  if (!target) return
  if (!target.hasAttribute('tabindex')) {
    target.setAttribute('tabindex', '-1')
    target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true })
  }
  target.focus({ preventScroll: true })
}
