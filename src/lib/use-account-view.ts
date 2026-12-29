'use client'
/**
 * O que uma tela pessoal deve mostrar a partir da sessão, sem confundir falha de rede com "saiu": o Better
 * Auth mantém o `data` quando o refetch falha (sem rede no mercado) e só o zera no 401 (e o `useSession` do
 * app já esconde esse erro enquanto há `data`). Mesma regra do `SessionLossGuard`.
 *
 * - `in`: há sessão (mesmo que a última revalidação tenha falhado); a tela fica.
 * - `unknown`: não deu para saber (rede, 5xx, 429); oferecer nova tentativa, nunca "entre na sua conta".
 * - `out`: o servidor disse que não há sessão. Continua valendo se uma leitura seguinte falhar: quem lê sem conta
 *   e perde o sinal não vira "não sei", o que trocaria os convites por um aviso no meio da leitura.
 */
import { useEffect, useState } from 'react'
import { useSession } from '@/lib/auth-client'

export type AccountView = 'pending' | 'in' | 'unknown' | 'out'

/** A última resposta do servidor foi "sem sessão". Do módulo: a tela aberta depois também precisa saber. */
let confirmedVisitor = false

/** A pessoa acabou de entrar: uma leitura que falhe daqui em diante é "não sei", não Visitante. */
export function forgetConfirmedVisitor(): void {
  confirmedVisitor = false
}

export function useAccountView(): { view: AccountView; retry: () => void } {
  const session = useSession()
  const failed = session.error != null && (session.error as { status?: unknown }).status !== 401
  const view: AccountView = session.isPending ? 'pending' : session.data ? 'in' : failed && !confirmedVisitor ? 'unknown' : 'out'
  useEffect(() => {
    if (view === 'out') confirmedVisitor = true
    else if (view === 'in') confirmedVisitor = false
  }, [view])
  return { view, retry: () => void session.refetch() }
}

/**
 * `true` enquanto não se sabe se há conta por causa de uma falha: no `unknown` e durante a nova tentativa, que
 * passa por `pending` e sozinha pareceria a primeira carga (quem monta convites os mostraria de novo).
 */
export function useAccountUnresolved(view: AccountView): boolean {
  const [failed, setFailed] = useState(false)
  // Estado ajustado no render (sem efeito).
  if (view === 'unknown' ? !failed : view !== 'pending' && failed) setFailed(!failed)
  return view === 'unknown' || (view === 'pending' && failed)
}
