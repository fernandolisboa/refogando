'use client'
/**
 * Estado de uma ação que pede confirmação (`ConfirmDialog`, ADR-0067): o alvo perguntado, o "em curso"
 * e a falha. A ação roda com o diálogo ABERTO e ele só fecha no sucesso; falhou (resposta não ok ou
 * sem rede), a mensagem aparece nele e o botão de confirmar vira "Tentar de novo". Nada fica pendurado
 * na página para repetir um apagar depois, sobre um conteúdo que já pode ter mudado.
 */
import { useRef, useState } from 'react'

export function useConfirmAction<T>() {
  const [target, setTarget] = useState<T | null>(null)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const busy = useRef(false)

  function ask(next: T) {
    setFailed(false)
    setTarget(() => next)
  }

  function onOpenChange(open: boolean) {
    if (open) return
    setTarget(null)
    setFailed(false)
  }

  /** `action` devolve `false` (ou rejeita) quando não deu certo. */
  async function run(action: (target: T) => Promise<boolean>) {
    if (busy.current || target === null) return
    busy.current = true
    setPending(true)
    setFailed(false)
    let ok = false
    try {
      ok = await action(target)
    } catch {
      ok = false
    }
    busy.current = false
    setPending(false)
    if (ok) setTarget(null)
    else setFailed(true)
  }

  return { target, open: target !== null, pending, failed, ask, onOpenChange, run }
}
