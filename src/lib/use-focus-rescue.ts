'use client'
/**
 * Foco do teclado quando o botão usado SAI da tela (R20): sem isto ele cai no `body`.
 *
 * Chame `rescue(...ids)` no próprio handler do clique, antes de mudar o estado, com os destinos em ordem de
 * preferência (vizinho seguinte, anterior, título ou campo da seção). O hook espera o botão sair da tela, mesmo
 * que só depois do servidor responder, e leva o foco ao primeiro destino que existe. Destino ainda travado
 * (`disabled`) é esperado, não pulado. Só age se o foco se perdeu (`body`, ou a caixa do diálogo, para onde o
 * Radix o manda): quem já foi para outro controle fica onde está.
 *
 * O botão que fica na tela e só trava é caso do `FocusSafeButton`.
 */
import { useCallback, useEffect, useRef } from 'react'

type Request = { origin: Element; ids: string[] }

export function useFocusRescue() {
  const request = useRef<Request | null>(null)

  useEffect(() => {
    const pending = request.current
    if (!pending) return
    const active = document.activeElement
    const lost = !active || active === document.body || active.getAttribute('role') === 'dialog'
    if (!pending.origin.isConnected && lost) {
      const target = pending.ids.map((id) => document.getElementById(id)).find((el) => el != null)
      if (target?.matches(':disabled')) return
      target?.focus()
      request.current = null
    } else if (!lost && active !== pending.origin) {
      request.current = null
    }
  })

  return useCallback((...ids: (string | null | undefined | false)[]) => {
    const origin = document.activeElement
    // Sem foco no botão (o Safari não foca no clique) não há o que devolver.
    if (!origin || origin === document.body) return
    request.current = { origin, ids: ids.filter((id): id is string => Boolean(id)) }
  }, [])
}

/** Ids dos vizinhos do item que vai sair, na ordem: o seguinte, depois o anterior. */
export function neighborIds(keys: readonly string[], key: string, toId: (key: string) => string): string[] {
  const i = keys.indexOf(key)
  return [keys[i + 1], keys[i - 1]].filter((k) => k !== undefined).map(toId)
}
